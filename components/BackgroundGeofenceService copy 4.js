import Geolocation from '@react-native-community/geolocation';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { checkOut } from '../services/api';

class BackgroundGeofenceService {
  constructor() {
    this.isRunning = false;
    this.watchId = null;
    this.pollIntervalId = null;
    this.lastLocation = null;
    this.autoMode = true;
    this.onStatusChange = null;
    this.userData = null;
    this.geofence = null;
    this.insideConfirmCount = 0;
    this.outsideConfirmCount = 0;
    this.confirmationThreshold = 2;
    this.restartAttempts = 0;
    this.maxRestartAttempts = 6;
    this.latestStatus = null;
  }

  loadUserData = async () => {
    try {
      const userDataString = await AsyncStorage.getItem('userData');
      if (!userDataString) return false;
      this.userData = JSON.parse(userDataString);

      const geofenceData = await AsyncStorage.getItem('geofence_data');
      if (geofenceData) {
        this.geofence = JSON.parse(geofenceData);
      } else if (this.userData?.site) {
        this.geofence = {
          center: {
            latitude: Number(this.userData.site.latitude),
            longitude: Number(this.userData.site.longitude),
          },
          radius: Number(this.userData.site.geofencingDistance) || 20,
        };
      }
      return true;
    } catch (err) {
      console.warn('BackgroundGeofenceService.loadUserData error', err);
      return false;
    }
  };

  initializeAfterLogin = async () => {
    try {
      this.autoMode = true;
      const ok = await this.loadUserData();
      return ok;
    } catch (err) {
      console.warn('initializeAfterLogin error', err);
      return false;
    }
  };

  // ------------------------------------------------------------------
  // UPDATED: Aggressive Location Check
  // ------------------------------------------------------------------
  performLocationCheck = async () => {
    return new Promise((resolve) => {
      Geolocation.getCurrentPosition(
        (pos) => {
          this._onPosition(pos);
          resolve();
        },
        (err) => {
          console.warn('BackgroundGeofenceService.performLocationCheck failed:', err?.message);
          resolve();
        },
        { 
          enableHighAccuracy: true, 
          timeout: 10000, 
          // CRITICAL: This forces the phone to get a NEW reading, not a cached one
          maximumAge: 0 
        }
      );
    });
  };

  startWatching = async () => {
    if (this.isRunning) return;
    const ok = await this.loadUserData();
    if (!ok) return;

    this.isRunning = true;
    this.restartAttempts = 0;
    this.startWatchPosition();
  };

  startWatchPosition = () => {
    if (this.watchId !== null) {
      try { Geolocation.clearWatch(this.watchId); } catch (e) {}
    }

    this.watchId = Geolocation.watchPosition(
      (pos) => {
        this.restartAttempts = 0;
        this._onPosition(pos);
      },
      (err) => this._handleWatchError(err),
      {
        enableHighAccuracy: true,
        // CRITICAL: Update even if user moves 0 meters (catches GPS drift)
        distanceFilter: 0, 
        interval: 3000,
        fastestInterval: 1500,
        timeout: 10000,
        maximumAge: 0,
      }
    );
  };

  _handleWatchError = (err) => {
    try { if (this.watchId !== null) Geolocation.clearWatch(this.watchId); } catch (e) {}
    this.watchId = null;
    this.restartAttempts = Math.min(this.restartAttempts + 1, this.maxRestartAttempts);
    setTimeout(() => {
      if (this.isRunning) this.startWatchPosition();
    }, 1000 * this.restartAttempts);
  };

  stopWatching = () => {
    if (this.watchId !== null) {
      try { Geolocation.clearWatch(this.watchId); } catch (e) {}
      this.watchId = null;
    }
    this.isRunning = false;
  };

  getDistance = (coords1, coords2) => {
    if (!coords1 || !coords2) return Infinity;
    const toRad = (x) => (x * Math.PI) / 180;
    const R = 6371000;
    const dLat = toRad(coords2.latitude - coords1.latitude);
    const dLon = toRad(coords2.longitude - coords1.longitude);
    const lat1 = toRad(coords1.latitude);
    const lat2 = toRad(coords2.latitude);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  };

  _onPosition = async (pos) => {
    if (!pos || !pos.coords) return;

    const coords = {
      latitude: Number(pos.coords.latitude),
      longitude: Number(pos.coords.longitude),
      accuracy: pos.coords.accuracy ?? 9999,
      timestamp: pos.timestamp || Date.now(),
    };

    // LOGGING TO HELP DEBUG
    console.log(`[GPS RAW] Lat: ${coords.latitude} Lng: ${coords.longitude} Acc: ${coords.accuracy}`);

    this.lastLocation = coords;
    
    try {
       AsyncStorage.setItem('lastKnownLocation', JSON.stringify(coords)).catch(() => {});
    } catch(e) {}

    await this.handleAutoCheck(coords).catch((e) => {
      console.warn('AutoCheck error', e);
    });
  };

  handleAutoCheck = async (coords) => {
    if (!this.autoMode || !this.geofence) return;

    const distance = this.getDistance(coords, this.geofence.center);
    const radius = this.geofence.radius || 20;
    const isInside = distance <= radius;

    this.latestStatus = {
      distance: distance,
      isInside: isInside,
      siteName: this.userData?.site?.siteName || 'Site'
    };

    if (isInside) {
      this.insideConfirmCount += 1;
      this.outsideConfirmCount = 0;
    } else {
      this.outsideConfirmCount += 1;
      this.insideConfirmCount = 0;
    }

    const isConfirmedOutside = this.outsideConfirmCount >= this.confirmationThreshold;

    console.log(`[Geo] Dist: ${distance.toFixed(4)}m | Inside: ${isInside}`);

    if (isConfirmedOutside) {
      this.outsideConfirmCount = 0; 
      const status = await this.getCurrentStatus();
      if (status === 'checkedIn') {
        console.log('User outside geofence. Attempting checkout...');
        await this.autoCheckOutWithRetry(coords, 3);
      }
    }
  };

  getCurrentStatus = async () => {
    try {
      const s = await AsyncStorage.getItem('check_status');
      return s ? JSON.parse(s) : 'checkedOut';
    } catch (err) { return 'checkedOut'; }
  };

  setStatusChangeCallback = (cb) => { this.onStatusChange = cb; };
  notifyStatusChange = (status) => { if (this.onStatusChange) this.onStatusChange(status); };

  getLatestStatus = () => {
    return this.latestStatus;
  };

  autoCheckOutWithRetry = async (coords, attempts = 3) => {
    for (let i = 0; i < attempts; i++) {
      try {
        await this.autoCheckOut(coords);
        return true;
      } catch (err) {
        await new Promise(r => setTimeout(r, 2000));
      }
    }
    return false;
  };

  autoCheckOut = async (coords) => {
    if (!this.userData) await this.loadUserData();
    const payload = {
      latitude: coords.latitude,
      longitude: coords.longitude,
      shift_id: this.userData.shiftId,
      site_id: this.userData.siteId,
    };
    
    const resp = await checkOut(payload);
    if (resp && (resp.success || resp.status === 'Success' || String(resp.message).includes('already'))) {
      await AsyncStorage.setItem('check_status', JSON.stringify('checkedOut'));
      await AsyncStorage.removeItem('uiTimerStartMs');
      this.notifyStatusChange('checkedOut');
    }
  };
}

const geofenceService = new BackgroundGeofenceService();
export default geofenceService;