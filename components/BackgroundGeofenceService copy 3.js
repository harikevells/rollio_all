import Geolocation from '@react-native-community/geolocation';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { checkIn, checkOut } from './api';

/**
 * BackgroundGeofenceService - singleton
 * - Loads user & geofence from AsyncStorage
 * - Runs periodic checks and watchPosition
 * - Uses confirmation counters to avoid jitter
 * - Calls checkIn/checkOut APIs automatically when conditions met
 */

class BackgroundGeofenceService {
  constructor() {
    this.isRunning = false;
    this.watchId = null;
    this.intervalId = null;
    this.lastLocation = null;
    this.autoMode = true;
    this.checkInterval = 5000; // ms
    this.onStatusChange = null;
    this.userData = null;
    this.geofence = null;
    this.isChecking = false;

    this.insideConfirmCount = 0;
    this.outsideConfirmCount = 0;
    this.confirmationThreshold = 2;
    this.startupGraceMs = 2 * 60 * 1000;
    this.serviceStartTime = null;
    this.lastAutoCheckTs = null;
  }

  loadUserData = async () => {
    try {
      const userDataString = await AsyncStorage.getItem('userData');
      if (userDataString) {
        this.userData = JSON.parse(userDataString);
        const gfStr = await AsyncStorage.getItem('geofence_data');
        if (gfStr) this.geofence = JSON.parse(gfStr);
        return true;
      }
      return false;
    } catch (err) {
      console.warn('loadUserData error', err);
      return false;
    }
  };

  refreshUserData = async () => this.loadUserData();

  initializeAfterLogin = async () => {
    try {
      await this.loadUserData();
      if (this.autoMode) await this.startBackgroundService();
      return true;
    } catch (err) {
      console.warn('initializeAfterLogin error', err);
      return false;
    }
  };

  startBackgroundService = async () => {
    if (this.isRunning) return;
    try {
      const ok = await this.loadUserData();
      if (!ok) {
        console.warn('Cannot start: userData missing');
        return;
      }

      this.isRunning = true;
      this.serviceStartTime = Date.now();
      this.insideConfirmCount = 0;
      this.outsideConfirmCount = 0;

  this.intervalId = setInterval(() => {
        // This will call performLocationCheck every 5 seconds
        this.performLocationCheck();
      }, this.checkInterval);

      this.watchId = Geolocation.watchPosition(
        (position) => {
          try {
            const { latitude, longitude, accuracy } = position.coords;
            this.lastLocation = { latitude, longitude, accuracy, timestamp: Date.now() };
            if (accuracy && accuracy <= 50) this.handleAutoCheck(this.lastLocation);
          } catch (err) {
            console.warn('watch callback error', err);
          }
        },
        (error) => {
          console.warn('watchPosition error', error);
        },
       { 
            enableHighAccuracy: false, 
            distanceFilter: 1, // Change distance filter to a smaller value (e.g., 1m)
            interval: 5000,      // Attempt a fix every 5 seconds
            fastestInterval: 5000 // Accept fixes as fast as 5 seconds
        }
      );
    } catch (err) {
      console.error('Failed to start background service', err);
      this.stopBackgroundService();
    }
  };

  stopBackgroundService = () => {
    if (this.intervalId) { clearInterval(this.intervalId); this.intervalId = null; }
    if (this.watchId) { Geolocation.clearWatch(this.watchId); this.watchId = null; }
    this.isRunning = false;
    this.isChecking = false;
    this.insideConfirmCount = 0;
    this.outsideConfirmCount = 0;
    this.serviceStartTime = null;
  };

  performLocationCheck = async () => {
    if (!this.autoMode || !this.isRunning || this.isChecking) return;
    this.isChecking = true;
    try {
      const pos = await new Promise((resolve, reject) => {
        Geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 });
      });
      const coords = { latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: pos.coords.accuracy, timestamp: Date.now() };
      this.lastLocation = coords;
      if (coords.accuracy && coords.accuracy <= 50) await this.handleAutoCheck(coords);
      else if (this.lastLocation && this.isLocationRecent()) await this.handleAutoCheck(this.lastLocation);
    } catch (err) {
      if (this.lastLocation && this.isLocationRecent()) await this.handleAutoCheck(this.lastLocation);
    } finally {
      this.isChecking = false;
    }
  };

  isLocationRecent = () => {
    if (!this.lastLocation?.timestamp) return false;
    return (Date.now() - this.lastLocation.timestamp) < 2 * 60 * 1000;
  };

  handleAutoCheck = async (coords) => {
    if (!this.autoMode) return;
    try {
      if (!this.geofence) {
        const gf = await AsyncStorage.getItem('geofence_data');
        if (!gf) return;
        this.geofence = JSON.parse(gf);
      }

      const currentStatus = await this.getCurrentStatus();
      const distance = this.getDistance(coords, this.geofence.center);
      const inside = distance <= this.geofence.radius;

      const now = Date.now();
      const inStartupGrace = this.serviceStartTime && (now - this.serviceStartTime) < this.startupGraceMs;

      if (inside) { this.insideConfirmCount++; this.outsideConfirmCount = 0; }
      else { this.outsideConfirmCount++; this.insideConfirmCount = 0; }

      const isConfirmedInside = this.insideConfirmCount >= this.confirmationThreshold;
      const isConfirmedOutside = this.outsideConfirmCount >= this.confirmationThreshold;

      if (isConfirmedInside && currentStatus !== 'checkedIn') {
        await this.autoCheckIn(coords);
        this.insideConfirmCount = 0; this.outsideConfirmCount = 0;
      } else if (isConfirmedOutside && currentStatus === 'checkedIn') {
        if (!inStartupGrace) {
          await this.autoCheckOut(coords);
          this.insideConfirmCount = 0; this.outsideConfirmCount = 0;
        }
      }
    } catch (err) {
      console.warn('handleAutoCheck error', err);
    }
  };

  getCurrentStatus = async () => {
    try {
      const s = await AsyncStorage.getItem('check_status');
      return s ? JSON.parse(s) : 'checkedOut';
    } catch (err) {
      return 'checkedOut';
    }
  };

  autoCheckIn = async (coords) => {
    try {
      const currentStatus = await this.getCurrentStatus();
      if (currentStatus === 'checkedIn') { this.notifyStatusChange('checkedIn'); return; }
      if (!this.userData) await this.loadUserData();
      if (!this.userData?.shiftId || !this.userData?.siteId) return;
      const now = Date.now();
      if (this.lastAutoCheckTs && now - this.lastAutoCheckTs < 30 * 1000) return;
      this.lastAutoCheckTs = now;

      const response = await checkIn({
        latitude: coords.latitude,
        longitude: coords.longitude,
        shift_id: this.userData.shiftId,
        site_id: this.userData.siteId || this.userData.site?.site_id
      });

      if (response) {
        await AsyncStorage.setItem('check_status', JSON.stringify('checkedIn'));
        await AsyncStorage.setItem('timerStart', JSON.stringify(Date.now()));
        this.lastLocation = { ...coords, timestamp: Date.now() };
        this.notifyStatusChange('checkedIn');
      }
    } catch (err) {
      console.warn('autoCheckIn failed', err);
    }
  };

  autoCheckOut = async (coords) => {
    try {
      const currentStatus = await this.getCurrentStatus();
      if (currentStatus === 'checkedOut') { this.notifyStatusChange('checkedOut'); return; }
      if (!this.userData) await this.loadUserData();
      if (!this.userData?.shiftId || !this.userData?.siteId) return;
      const now = Date.now();
      if (this.lastAutoCheckTs && now - this.lastAutoCheckTs < 30 * 1000) return;
      this.lastAutoCheckTs = now;

      const response = await checkOut({
        latitude: coords.latitude,
        longitude: coords.longitude,
        shift_id: this.userData.shiftId,
        site_id: this.userData.siteId || this.userData.site?.site_id
      });

      if (response) {
        await AsyncStorage.setItem('check_status', JSON.stringify('checkedOut'));
        await AsyncStorage.removeItem('timerStart');
        this.lastLocation = { ...coords, timestamp: Date.now() };
        this.notifyStatusChange('checkedOut');
      }
    } catch (err) {
      console.warn('autoCheckOut failed', err);
    }
  };

  getDistance = (coords1, coords2) => {
    const toRad = (x) => (x * Math.PI) / 180;
    const R = 6371000;
    const dLat = toRad(coords2.latitude - coords1.latitude);
    const dLon = toRad(coords2.longitude - coords1.longitude);
    const lat1 = toRad(coords1.latitude);
    const lat2 = toRad(coords2.latitude);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  notifyStatusChange = (status) => {
    if (this.onStatusChange && typeof this.onStatusChange === 'function') {
      try { this.onStatusChange(status); } catch (err) { console.warn('onStatusChange error', err); }
    }
  };

  setStatusChangeCallback = (callback) => {
    this.onStatusChange = callback;
  };

  setAutoMode = async (enabled) => {
    this.autoMode = !!enabled;
    if (this.autoMode && !this.isRunning) await this.startBackgroundService();
    else if (!this.autoMode && this.isRunning) this.stopBackgroundService();
  };

  getServiceStatus = () => ({
    isRunning: this.isRunning,
    autoMode: this.autoMode,
    lastLocation: this.lastLocation,
    userDataLoaded: !!this.userData,
    geofenceLoaded: !!this.geofence
  });

  updateGeofence = async (newGeofence) => {
    try {
      this.geofence = newGeofence;
      await AsyncStorage.setItem('geofence_data', JSON.stringify(newGeofence));
    } catch (err) { console.warn('updateGeofence failed', err); }
  };

  resetServiceState = () => {
    this.stopBackgroundService();
    this.autoMode = false;
    this.userData = null;
    this.geofence = null;
    this.lastLocation = null;
    this.isChecking = false;
    this.insideConfirmCount = 0;
    this.outsideConfirmCount = 0;
    this.lastAutoCheckTs = null;
  };
}

const geofenceService = new BackgroundGeofenceService();
export default geofenceService;