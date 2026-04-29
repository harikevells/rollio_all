// BackgroundGeofenceService.js
import Geolocation from '@react-native-community/geolocation';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { checkIn, checkOut } from '../services/api';

/**
 * BackgroundGeofenceService
 * Singleton service to handle background geofence-aware auto check-in / check-out.
 *
 * Key behaviors implemented:
 * - Loads user data + geofence from AsyncStorage
 * - Background watchPosition + periodic performLocationCheck (debounced)
 * - lastLocation includes timestamp so "recent" checks work
 * - Confirmation counters to avoid GPS jitter flips (insider/outside require N consecutive checks)
 * - Startup grace window to prevent immediate auto-checkout on app relaunch/login
 * - Basic retry and safety checks for missing user data or geofence
 */

class BackgroundGeofenceService {
  constructor() {
    // runtime state
    this.isRunning = false;
    this.watchId = null;
    this.intervalId = null;
    this.lastLocation = null; // { latitude, longitude, accuracy, timestamp }
    this.autoMode = true; // default
    this.checkInterval = 10000; // 10s periodic check
    this.onStatusChange = null;
    this.userData = null; // loaded user data (shiftId, siteId, etc.)
    this.geofence = null; // { center: {latitude, longitude}, radius }
    this.isChecking = false; // prevent concurrent checks

    // confirmation & startup protections
    this.insideConfirmCount = 0;
    this.outsideConfirmCount = 0;
    this.confirmationThreshold = 2; // require 2 consecutive consistent readings
    this.startupGraceMs = 2 * 60 * 1000; // 2 minutes grace after service start
    this.serviceStartTime = null;

    // last API attempt timestamps (to help prevent repeated calls)
    this.lastAutoCheckTs = null;
  }

  // -------------------------
  // Storage / Initialization
  // -------------------------
  loadUserData = async () => {
    try {
      const userDataString = await AsyncStorage.getItem('userData');
      if (userDataString) {
        this.userData = JSON.parse(userDataString);
        console.log('✅ User data loaded for auto-check:', {
          shiftId: this.userData?.shiftId,
          siteId: this.userData?.siteId,
        });

        // Try load geofence from dedicated storage, too
        const geofenceData = await AsyncStorage.getItem('geofence_data');
        if (geofenceData) {
          this.geofence = JSON.parse(geofenceData);
          console.log('✅ Geofence data loaded from storage:', this.geofence);
        }
        return true;
      } else {
        console.warn('❌ No user data found in storage');
        return false;
      }
    } catch (error) {
      console.warn('❌ Error loading user data:', error);
      return false;
    }
  };

  refreshUserData = async () => {
    return this.loadUserData();
  };

  // Called by HomeScreen after login to initialize and start service immediately
  initializeAfterLogin = async () => {
    try {
      console.log('🔄 Initializing background service after login...');
      // reset small internal state
      this.isRunning = false;
      this.autoMode = true;
      // load user + geofence
      const ok = await this.loadUserData();
      if (!ok) {
        console.warn('❌ Cannot initialize service: missing userData');
        return false;
      }
      console.log('🔧 Auto mode after login:', this.autoMode);
      if (this.autoMode) {
        await this.startBackgroundService();
        return true;
      }
      return false;
    } catch (error) {
      console.error('❌ initializeAfterLogin error:', error);
      return false;
    }
  };

  // -------------------------
  // Start / Stop Service
  // -------------------------
  startBackgroundService = async () => {
    if (this.isRunning) {
      console.log('ℹ️ Background service already running');
      return;
    }

    try {
      console.log('🚀 Starting background geofence service...');
      // ensure user data loaded
      const userLoaded = await this.loadUserData();
      if (!userLoaded) {
        console.warn('❌ Cannot start service: user data missing');
        return;
      }

      this.isRunning = true;
      this.serviceStartTime = Date.now();
      this.insideConfirmCount = 0;
      this.outsideConfirmCount = 0;

      // Start periodic checking
      this.intervalId = setInterval(() => {
        this.performLocationCheck();
      }, this.checkInterval);

      // Start watching position for quicker reaction
      this.watchId = Geolocation.watchPosition(
        (position) => {
          try {
            const { latitude, longitude, accuracy } = position.coords;
            // include timestamp for recency checks
            this.lastLocation = {
              latitude,
              longitude,
              accuracy,
              timestamp: Date.now(),
            };

            console.log('📍 Background location updated (watch):', {
              latitude,
              longitude,
              accuracy: accuracy ? `${accuracy.toFixed(1)}m` : 'Unknown',
            });

            // prefer immediate handle when accuracy is decent
            if (accuracy && accuracy <= 50) {
              // handleAutoCheck will manage debounce/confirmation
              this.handleAutoCheck(this.lastLocation);
            }
          } catch (err) {
            console.warn('⚠️ Error in watchPosition callback:', err);
          }
        },
        (error) => {
          console.warn('⚠️ Background watchPosition error:', error);
        },
        {
          enableHighAccuracy: false,
          distanceFilter: 10, // meters
          interval: 15000, // ms
          fastestInterval: 10000,
        }
      );

      console.log('✅ Background service started:', {
        autoMode: this.autoMode,
        isRunning: this.isRunning,
        watchId: this.watchId,
      });
    } catch (error) {
      console.error('❌ Failed to start background service:', error);
      this.stopBackgroundService();
    }
  };

  stopBackgroundService = () => {
    console.log('🛑 Stopping background service...');
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
      console.log('🛑 Cleared interval');
    }
    if (this.watchId) {
      Geolocation.clearWatch(this.watchId);
      this.watchId = null;
      console.log('🛑 Cleared location watch');
    }
    this.isRunning = false;
    this.isChecking = false;
    this.insideConfirmCount = 0;
    this.outsideConfirmCount = 0;
    this.serviceStartTime = null;
    console.log('🛑 Background service stopped');
  };

  forceStartService = async () => {
    console.log('🔧 Force starting background service...');
    this.autoMode = true;
    await this.startBackgroundService();
  };

  manualLocationCheck = async () => {
    console.log('🔧 Manual location check triggered');
    await this.performLocationCheck();
  };

  // -------------------------
  // Periodic Location Check
  // -------------------------
  performLocationCheck = async () => {
    console.log('🔧 performLocationCheck - autoMode:', this.autoMode, 'isRunning:', this.isRunning);

    if (!this.autoMode) {
      console.log('ℹ️ Auto mode disabled, skipping performLocationCheck');
      return;
    }
    if (!this.isRunning) {
      console.log('ℹ️ Service not running, skipping performLocationCheck');
      return;
    }
    if (this.isChecking) {
      console.log('ℹ️ Already checking, skipping duplicate performLocationCheck');
      return;
    }

    this.isChecking = true;

    try {
      // getCurrentPosition with good accuracy preference
      const position = await new Promise((resolve, reject) => {
        Geolocation.getCurrentPosition(
          resolve,
          reject,
          {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 30000,
          }
        );
      });

      const coords = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy,
        timestamp: Date.now(),
      };

      this.lastLocation = coords;

      if (coords.accuracy && coords.accuracy <= 50) {
        await this.handleAutoCheck(coords);
      } else {
        console.warn(`📍 performLocationCheck: poor accuracy (${coords.accuracy}m), skipping auto-check`);
        // fallback: if lastLocation exists and is recent, use it
        if (this.lastLocation && this.isLocationRecent()) {
          console.log('🔄 Using last known recent location as fallback');
          await this.handleAutoCheck(this.lastLocation);
        }
      }
    } catch (error) {
      console.warn('⚠️ performLocationCheck failed:', error);
      // fallback to last known location if recent
      if (this.lastLocation && this.isLocationRecent()) {
        console.log('🔄 Using cached lastLocation due to getCurrentPosition failure');
        await this.handleAutoCheck(this.lastLocation);
      }
    } finally {
      this.isChecking = false;
    }
  };

  isLocationRecent = () => {
    if (!this.lastLocation?.timestamp) return false;
    return (Date.now() - this.lastLocation.timestamp) < 2 * 60 * 1000; // 2 minutes
  };

  // -------------------------
  // Auto Check Handler
  // -------------------------
  handleAutoCheck = async (coords) => {
    console.log('🔧 handleAutoCheck invoked - autoMode:', this.autoMode);
    if (!this.autoMode) {
      console.log('ℹ️ Auto mode disabled; returning');
      return;
    }

    try {
      // ensure geofence loaded
      if (!this.geofence) {
        const geofenceData = await AsyncStorage.getItem('geofence_data');
        if (!geofenceData) {
          console.log('❌ No geofence_data stored; cannot evaluate geofence');
          return;
        }
        this.geofence = JSON.parse(geofenceData);
        console.log('✅ Loaded geofence from storage in handleAutoCheck:', this.geofence);
      }

      const currentStatus = await this.getCurrentStatus();
      const distance = this.getDistance(coords, this.geofence.center);
      const inside = distance <= this.geofence.radius;

      console.log(`📍 Auto-check distance: ${distance.toFixed(2)}m from center - inside: ${inside} - status: ${currentStatus}`);

      // Respect startup grace period to avoid immediate check-outs on relaunch/login
      const now = Date.now();
      const inStartupGrace = this.serviceStartTime && (now - this.serviceStartTime) < this.startupGraceMs;

      // Confirmation counters (reduce jitter)
      if (inside) {
        this.insideConfirmCount++;
        this.outsideConfirmCount = 0;
      } else {
        this.outsideConfirmCount++;
        this.insideConfirmCount = 0;
      }

      const isConfirmedInside = this.insideConfirmCount >= this.confirmationThreshold;
      const isConfirmedOutside = this.outsideConfirmCount >= this.confirmationThreshold;

      // Decide actions:
      if (isConfirmedInside && currentStatus !== 'checkedIn') {
        console.log('✅ Confirmed inside geofence - attempting autoCheckIn');
        await this.autoCheckIn(coords);
        this.insideConfirmCount = 0;
        this.outsideConfirmCount = 0;
      } else if (isConfirmedOutside && currentStatus === 'checkedIn') {
        if (inStartupGrace) {
          console.log('⏳ In startup grace; skipping auto-checkout to avoid accidental checkout on startup');
        } else {
          console.log('🛑 Confirmed outside geofence - attempting autoCheckOut');
          await this.autoCheckOut(coords);
          this.insideConfirmCount = 0;
          this.outsideConfirmCount = 0;
        }
      } else {
        console.log('ℹ️ No action (confirmation counts not met or status matches)');
      }
    } catch (error) {
      console.warn('⚠️ handleAutoCheck error:', error);
    }
  };

  // -------------------------
  // Auto Check-in / Check-out (API calls)
  // -------------------------
  getCurrentStatus = async () => {
    try {
      const status = await AsyncStorage.getItem('check_status');
      return status ? JSON.parse(status) : 'checkedOut';
    } catch (error) {
      console.warn('⚠️ getCurrentStatus error:', error);
      return 'checkedOut';
    }
  };

  autoCheckIn = async (coords) => {
    try {
      console.log('✅ autoCheckIn triggered');
      const currentStatus = await this.getCurrentStatus();
      if (currentStatus === 'checkedIn') {
        console.log('ℹ️ Already checked in; skipping autoCheckIn');
        this.notifyStatusChange('checkedIn');
        return;
      }

      if (!this.userData) {
        await this.loadUserData();
      }

      if (!this.userData?.shiftId || !this.userData?.siteId) {
        console.warn('❌ autoCheckIn aborted: missing shiftId/siteId');
        return;
      }

      // Optional: throttle repeated auto attempts
      const now = Date.now();
      if (this.lastAutoCheckTs && now - this.lastAutoCheckTs < 30 * 1000) {
        console.log('🔕 Recent auto-check API call made; throttling new attempt');
        return;
      }
      this.lastAutoCheckTs = now;

      console.log('📤 autoCheckIn params:', {
        latitude: coords.latitude,
        longitude: coords.longitude,
        shift_id: this.userData.shiftId,
        site_id: this.userData.siteId,
      });

      const response = await checkIn({
        latitude: coords.latitude,
        longitude: coords.longitude,
        shift_id: this.userData.shiftId,
        site_id: this.userData.siteId,
      });

      console.log('📡 autoCheckIn API response:', response);

      if (response?.status && response.status !== 'Already Checked-In') {
        await AsyncStorage.setItem('check_status', JSON.stringify('checkedIn'));
        await AsyncStorage.setItem('timerStart', JSON.stringify(Date.now()));
        await AsyncStorage.setItem('lastAutoCheck', JSON.stringify(Date.now()));
        this.lastLocation = { ...coords, timestamp: Date.now() };
        console.log('✅ Auto check-in successful, status updated to checkedIn');
        this.notifyStatusChange('checkedIn');
      } else {
        console.log('ℹ️ API reported Already Checked-In or no-op');
        await AsyncStorage.setItem('check_status', JSON.stringify('checkedIn'));
        this.notifyStatusChange('checkedIn');
      }
    } catch (error) {
      console.warn('❌ autoCheckIn failed:', error?.message || error);
      // If network / timeout, we'll rely on retry via next performLocationCheck
    }
  };

  autoCheckOut = async (coords) => {
    try {
      console.log('🛑 autoCheckOut triggered');
      const currentStatus = await this.getCurrentStatus();
      if (currentStatus === 'checkedOut') {
        console.log('ℹ️ Already checked out; skipping autoCheckOut');
        this.notifyStatusChange('checkedOut');
        return;
      }

      if (!this.userData) {
        await this.loadUserData();
      }

      if (!this.userData?.shiftId || !this.userData?.siteId) {
        console.warn('❌ autoCheckOut aborted: missing shiftId/siteId');
        return;
      }

      // Throttle repeated attempts
      const now = Date.now();
      if (this.lastAutoCheckTs && now - this.lastAutoCheckTs < 30 * 1000) {
        console.log('🔕 Recent auto-check API call made; throttling new attempt');
        return;
      }
      this.lastAutoCheckTs = now;

      console.log('📤 autoCheckOut params:', {
        latitude: coords.latitude,
        longitude: coords.longitude,
        shift_id: this.userData.shiftId,
        site_id: this.userData.siteId,
      });

      const response = await checkOut({
        latitude: coords.latitude,
        longitude: coords.longitude,
        shift_id: this.userData.shiftId,
        site_id: this.userData.siteId,
      });

      console.log('📡 autoCheckOut API response:', response);

      if (response?.status && response.status !== 'Already Checked-Out') {
        await AsyncStorage.setItem('check_status', JSON.stringify('checkedOut'));
        await AsyncStorage.removeItem('timerStart');
        await AsyncStorage.setItem('lastAutoCheck', JSON.stringify(Date.now()));
        this.lastLocation = { ...coords, timestamp: Date.now() };
        console.log('✅ Auto check-out successful, status updated to checkedOut');
        this.notifyStatusChange('checkedOut');
      } else {
        console.log('ℹ️ API reported Already Checked-Out or no-op');
        await AsyncStorage.setItem('check_status', JSON.stringify('checkedOut'));
        this.notifyStatusChange('checkedOut');
      }
    } catch (error) {
      console.warn('❌ autoCheckOut failed:', error?.message || error);
      // Network/timeouts will be retried next scheduled run
    }
  };

  // -------------------------
  // Utilities
  // -------------------------
  getDistance = (coords1, coords2) => {
    // Haversine
    const toRad = (x) => (x * Math.PI) / 180;
    const R = 6371000; // m
    const dLat = toRad(coords2.latitude - coords1.latitude);
    const dLon = toRad(coords2.longitude - coords1.longitude);
    const lat1 = toRad(coords1.latitude);
    const lat2 = toRad(coords2.latitude);

    const a = Math.sin(dLat / 2) ** 2 +
              Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distance = R * c;
    console.log(`📏 Distance calculated: ${distance.toFixed(2)} meters`);
    return distance;
  };

  // -------------------------
  // Callbacks, setters, getters
  // -------------------------
  notifyStatusChange = (status) => {
    console.log('🔄 Notifying status change:', status);
    if (this.onStatusChange && typeof this.onStatusChange === 'function') {
      setTimeout(() => {
        try {
          this.onStatusChange(status);
        } catch (err) {
          console.warn('⚠️ onStatusChange callback threw error:', err);
        }
      }, 0);
    }
  };

  setStatusChangeCallback = (callback) => {
    this.onStatusChange = callback;
    console.log('✅ Status change callback set on BackgroundGeofenceService');
  };

  setAutoMode = async (enabled) => {
    console.log('🔄 Setting auto mode to:', enabled);
    this.autoMode = !!enabled;
    if (this.autoMode && !this.isRunning) {
      console.log('🚀 Auto mode enabled - starting background service');
      await this.startBackgroundService();
    } else if (!this.autoMode && this.isRunning) {
      console.log('🛑 Auto mode disabled - stopping background service');
      this.stopBackgroundService();
    }
  };

  getServiceStatus = () => {
    const status = {
      isRunning: this.isRunning,
      autoMode: this.autoMode,
      lastLocation: this.lastLocation,
      userDataLoaded: !!this.userData,
      geofenceLoaded: !!this.geofence,
      insideConfirmCount: this.insideConfirmCount,
      outsideConfirmCount: this.outsideConfirmCount,
      serviceStartTime: this.serviceStartTime,
    };
    console.log('🔧 Current BackgroundGeofenceService status:', status);
    return status;
  };

  updateGeofence = async (newGeofence) => {
    try {
      this.geofence = newGeofence;
      await AsyncStorage.setItem('geofence_data', JSON.stringify(newGeofence));
      console.log('✅ Geofence updated in BackgroundGeofenceService:', newGeofence);
    } catch (error) {
      console.warn('⚠️ updateGeofence failed:', error);
    }
  };

  resetServiceState = () => {
    console.log('🔄 Resetting BackgroundGeofenceService state...');
    this.stopBackgroundService();
    this.autoMode = false;
    this.userData = null;
    this.geofence = null;
    this.lastLocation = null;
    this.isChecking = false;
    this.insideConfirmCount = 0;
    this.outsideConfirmCount = 0;
    this.lastAutoCheckTs = null;
    console.log('✅ BackgroundGeofenceService state reset');
  };
}

// singleton
const geofenceService = new BackgroundGeofenceService();
export default geofenceService;
