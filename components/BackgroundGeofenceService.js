// BackgroundGeofenceService.js
// Full updated service: uses react-native-geolocation-service and adds
// accuracy/freshness filters, increased confirmation threshold, and dwell-time requirement
// to prevent false auto-checkouts when the app is killed or returns coarse locations.

import Geolocation from 'react-native-geolocation-service';
import { Platform, PermissionsAndroid, Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { request, check, PERMISSIONS, RESULTS, openSettings } from 'react-native-permissions';
import { checkOut, updateLocationStatus } from '../services/api';
import { 
  getDistanceMeters, 
  isPointInPolygon, 
  getMinDistToPolygon, 
  computeGeofenceStatus 
} from '../utils/geofence';

class BackgroundGeofenceService {
  constructor() {
    // runtime state
    this.isRunning = false;
    this.watchId = null;
    this.pollIntervalId = null;
    this.lastLocation = null;

    // behaviour toggles
    this.autoMode = true;
    this.onStatusChange = null;

    // data
    this.userData = null;
    this.geofence = null;

    // confirmation / debounce logic
    this.insideConfirmCount = 0;
    this.outsideConfirmCount = 0;
    this.confirmationThreshold = 3; // require 3 consecutive good readings
    this.restartAttempts = 0;
    this.maxRestartAttempts = 6;
    this.latestStatus = null;
    this.isRunning = false;


    // count of times location toggled ON (increment ONLY when status changes off->on)
    this.successToggleCount = 0;

    // 'unknown' | 'on' | 'off'
    this.lastLocationStatus = 'unknown';

    this.lastWatchError = null;

    // safety thresholds (tune as needed)
    this.accuracyThreshold = 60; // meters: ignore readings with worse accuracy
    this.maxAgeMs = 15 * 1000; // ms: ignore readings older than this
    this.dwellMs = 25 * 1000; // ms: require outside to persist at least this long
    this.lastOutsideConfirmedAt = null;
    this.lastInsideConfirmedAt = null;

    // fallback polling
    this.pollMs = 15 * 1000; // fallback polling interval if watch dies
  }

  // ---------------- Persistent user/geofence ----------------
  loadUserData = async () => {
    try {
      const userDataString = await AsyncStorage.getItem('userData');
      if (!userDataString) return false;
      this.userData = JSON.parse(userDataString);

      const geofenceData = await AsyncStorage.getItem('geofence_data');
      if (geofenceData) {
        this.geofence = JSON.parse(geofenceData);
      }

      // populate geofence details from userData.site if not already loaded or if geofenceData is empty
      if (!this.geofence && this.userData?.site) {
        // Look for boundary (polygon)
        const rawBoundary = this.userData.site.boundary;
        // ensure it's a valid array of points
        const boundary = Array.isArray(rawBoundary) && rawBoundary.length >= 3 ? rawBoundary : null;

        this.geofence = {
          center: {
            latitude: Number(this.userData.site.latitude),
            longitude: Number(this.userData.site.longitude),
          },
          radius: Number(this.userData.site.geofencingDistance ?? this.userData.site.geofencing_distance ?? 20),
          boundary: boundary,
        };
      }

      // normalize common fields used for API payload
      this.userData.shiftId = this.userData.shiftId ?? this.userData?.shift?.shift_id ?? this.userData?.shift?.id ?? null;
      this.userData.siteId = this.userData.siteId ?? this.userData?.site?.site_id ?? this.userData?.site?.id ?? null;

      return true;
    } catch (err) {
      console.warn('BackgroundGeofenceService.loadUserData error', err);
      return false;
    }
  };

  initializeAfterLogin = async () => {
    this.autoMode = true;
    return await this.loadUserData();
  };

  // ---------------- Permissions helpers ----------------
  requestFineLocation = async () => {
    if (Platform.OS === 'android') {
      try {
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
          {
            title: 'Location Permission',
            message: 'App needs location to verify attendance.',
            buttonPositive: 'OK',
          }
        );
        return granted === PermissionsAndroid.RESULTS.GRANTED;
      } catch (e) {
        console.warn('requestFineLocation error', e);
        return false;
      }
    } else {
      const resp = await request(PERMISSIONS.IOS.LOCATION_WHEN_IN_USE);
      return resp === RESULTS.GRANTED;
    }
  };

  requestBackgroundLocation = async () => {
    if (Platform.OS !== 'android') return true;
    try {
      const chk = await check(PERMISSIONS.ANDROID.ACCESS_BACKGROUND_LOCATION);
      if (chk === RESULTS.GRANTED) return true;
      
      // Silently request first, don't show native dialog again if already configured
      const resp = await request(PERMISSIONS.ANDROID.ACCESS_BACKGROUND_LOCATION);
      if (resp === RESULTS.GRANTED) return true;
      
      // If not granted, prompt user to open settings
      // Note: Prominent disclosure should have been shown by HomeScreen already
      Alert.alert(
        '📍 Background Location Permission Required',
        'To enable automatic check-out when you leave your work location, please allow background location access in Settings.\n\nThis helps us monitor your safety and ensure accurate attendance tracking.',
        [
          { text: 'Open Settings', onPress: () => openSettings() },
          { text: 'Not Now', style: 'cancel' },
        ]
      );
      return false;
    } catch (e) {
      console.warn('requestBackgroundLocation error', e);
      return false;
    }
  };

  // ---------------- One-shot fresh location (returns boolean success) ----------------
  performLocationCheck = async () => {
    return new Promise((resolve) => {
      Geolocation.getCurrentPosition(
        (pos) => {
          const coords = {
            latitude: Number(pos.coords.latitude),
            longitude: Number(pos.coords.longitude),
            accuracy: pos.coords.accuracy ?? 9999,
            timestamp: pos.timestamp ?? Date.now(),
          };

          const age = Date.now() - coords.timestamp;
          if (coords.accuracy <= this.accuracyThreshold && age <= this.maxAgeMs) {
            // good reading
            this._onPosition(pos);
            resolve(true);
          } else {
            // ignore poor reading
            console.warn('performLocationCheck ignored reading (acc/age):', coords.accuracy, age);
            resolve(false);
          }
        },
        (err) => {
          console.warn('performLocationCheck failed:', err?.message || err);
          resolve(false);
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 0,
          forceRequestLocation: true,
          showLocationDialog: true,
        }
      );
    });
  };

  // ---------------- Start / Stop watching ----------------
  startWatching = async ({ requestPermissions = true, requestBackground = false } = {}) => {
    if (this.isRunning) return true;

    const okLoad = await this.loadUserData();
    if (!okLoad) {
      console.warn('BackgroundGeofenceService: no userData, abort startWatching');
      return false;
    }

    if (requestPermissions) {
      const fine = await this.requestFineLocation();
      if (!fine) {
        console.warn('Fine location permission denied');
        return false;
      }
      if (requestBackground) {
        // best-effort: request background permission on Android 10+
        await this.requestBackgroundLocation();
      }
    }

    this.isRunning = true;
    this.restartAttempts = 0;
    this.startWatchPosition();
    this._startPollFallback();
    return true;
  };

  // startWatchPosition = () => {
  //   // clear previous
  //   if (this.watchId !== null) {
  //     console.log('BackgroundGeofenceService: clearing previous watchId');
  //     try { Geolocation.clearWatch(this.watchId); } catch (e) {}
  //     this.watchId = null;
  //   }

  //   try {
  //     console.log('BackgroundGeofenceService: starting watchPosition');
  //     this.watchId = Geolocation.watchPosition(

  //       (pos) => {

  //         this.restartAttempts = 0;
  //         this._onPosition(pos);
  //       },
  //       (err) => this._handleWatchError(err),
  //       {
  //         enableHighAccuracy: true,
  //         distanceFilter: 0, // catch drift as well
  //         interval: 3000,
  //         fastestInterval: 1500,
  //         timeout: 10000,
  //         maximumAge: 0,
  //         forceRequestLocation: true,
  //         showLocationDialog: true,
  //       }
  //     );
  //   } catch (e) {
  //     console.warn('startWatchPosition error', e);
  //     this._handleWatchError(e);
  //   }
  // };

  // _handleWatchError = (err) => {
  //   console.log('Location OFFFFFFFFFFFFFFFFF', err);
  //   try { if (this.watchId !== null) Geolocation.clearWatch(this.watchId); } catch (e) {}
  //   this.watchId = null;
  //   this.restartAttempts = Math.min(this.restartAttempts + 1, this.maxRestartAttempts);
  //   const delay = 1000 * (this.restartAttempts + 1);
  //   setTimeout(() => {
  //     if (this.isRunning) this.startWatchPosition();
  //   }, delay);
  // };



  startWatchPosition = () => {
    // clear previous
    if (this.watchId !== null) {
      console.log('BackgroundGeofenceService: clearing previous watchId');
      try { Geolocation.clearWatch(this.watchId); } catch (e) { }
      this.watchId = null;
    }

    try {
      console.log('BackgroundGeofenceService: attempting to start watchPosition');
      this.watchId = Geolocation.watchPosition(
        (pos) => {
          // Got a position — treat this as "location ON"
          this.restartAttempts = 0; // reset error restart attempts
          this.lastWatchError = null;

          // If previous status was off or unknown, this is a toggle -> increment
          if (this.lastLocationStatus !== 'on') {
            this.successToggleCount += 1;
            this.lastLocationStatus = 'on';
            console.log(
              `BackgroundGeofenceService: SUCCESS TOGGLE #${this.successToggleCount} — location switched ON`,
              pos.coords
            );

            // call status updater once at toggle
            try {
              if (typeof this.updateLocationStatus === 'function') this.updateLocationStatus('on');
            } catch (e) {
              console.warn('updateLocationStatus(on) error:', e);
            }
          } else {
            // already ON; log but DO NOT increment toggle count
            console.log('BackgroundGeofenceService: position (already ON) —', pos.coords);
          }

          // continue normal processing
          this._onPosition(pos);
        },

        (err) => this._handleWatchError(err),

        {
          enableHighAccuracy: true,
          distanceFilter: 0,
          interval: 3000,
          fastestInterval: 1500,
          timeout: 10000,
          maximumAge: 0,
          forceRequestLocation: true,
          showLocationDialog: true,
        }
      );

      console.log('BackgroundGeofenceService: watchPosition started, watchId =', this.watchId);
    } catch (e) {
      console.warn('startWatchPosition error', e);
      this._handleWatchError(e);
    }
  };
  getLastKnownLatLng = async () => {
    // Priority 1: in-memory
    if (this.lastLocation?.latitude && this.lastLocation?.longitude) {
      return {
        latitude: this.lastLocation.latitude,
        longitude: this.lastLocation.longitude,
      };
    }

    // Priority 2: AsyncStorage fallback
    try {
      const stored = await AsyncStorage.getItem('lastKnownLocation');
      if (stored) {
        const loc = JSON.parse(stored);
        if (loc?.latitude && loc?.longitude) {
          return {
            latitude: loc.latitude,
            longitude: loc.longitude,
          };
        }
      }
    } catch (e) { }

    // Final fallback
    return { latitude: null, longitude: null };
  };


  // _handleWatchError = (err) => {
  //   // Log full error for debugging
  //   console.log('BackgroundGeofenceService: watchPosition ERROR', err);

  //   // clear watch
  //   try { if (this.watchId !== null) Geolocation.clearWatch(this.watchId); } catch (e) {}
  //   this.watchId = null;

  //   this.lastWatchError = err;
  //   this.restartAttempts = Math.min(this.restartAttempts + 1, this.maxRestartAttempts);

  //   // If this error indicates permission denied or provider disabled, treat as OFF toggle
  //   const code = err && (err.code || (err.code === 0 ? 0 : undefined));
  //   const msg = err && err.message ? String(err.message) : '';

  //   const isPermissionDenied = code === 1 || /permission denied/i.test(msg);
  //   const isProviderDisabled = /provider|enabled|disabled|location services|gps/i.test(msg);

  //   if (isPermissionDenied || isProviderDisabled) {
  //     // Only if we were previously ON, record OFF toggle
  //     if (this.lastLocationStatus !== 'off') {
  //       this.lastLocationStatus = 'off';
  //       console.log('BackgroundGeofenceService: location toggled OFF (reason):', msg || code || err);
  //       try { if (typeof this.updateLocationStatus === 'function') this.updateLocationStatus('off'); } catch (e) {}
  //     } else {
  //       console.log('BackgroundGeofenceService: location still OFF');
  //     }

  //     // When OFF, we do not increment successToggleCount; it will increment only when it becomes ON again.
  //   } else {
  //     // transient error — we'll retry with backoff
  //     console.log('BackgroundGeofenceService: transient location error — will retry (attempt)', this.restartAttempts);
  //     // if(this.restartAttempts === 1){
  //     //   updateLocationStatus('off');
  //     // }
  //     if (this.restartAttempts === 1) {
  //   const { latitude, longitude } = await this.getLastKnownLatLng();

  //   updateLocationStatus(
  //     'off',
  //     latitude,
  //     longitude
  //   );
  // }
  //   }

  //   // stop any previous retries and schedule a restart with backoff
  //   const delay = 1000 * (this.restartAttempts + 1);
  //   setTimeout(() => {
  //     if (this.isRunning) {
  //       console.log('BackgroundGeofenceService: retrying startWatchPosition (attempt)', this.restartAttempts);
  //       this.startWatchPosition();
  //     }
  //   }, delay);
  // };

  _handleWatchError = async (err) => {
    console.log('BackgroundGeofenceService: watchPosition ERROR', err);

    try {
      if (this.watchId !== null) Geolocation.clearWatch(this.watchId);
    } catch (e) { }
    this.watchId = null;

    this.lastWatchError = err;
    this.restartAttempts = Math.min(this.restartAttempts + 1, this.maxRestartAttempts);

    const code = err && err.code;
    const msg = err?.message || '';

    const isPermissionDenied = code === 1 || /permission denied/i.test(msg);
    const isProviderDisabled = /provider|enabled|disabled|location services|gps/i.test(msg);

    if (isPermissionDenied || isProviderDisabled) {
      if (this.lastLocationStatus !== 'off') {
        this.lastLocationStatus = 'off';

        const { latitude, longitude } = await this.getLastKnownLatLng();
        updateLocationStatus('off', latitude, longitude);
      }
    } else {
      // transient error
      console.log(
        'BackgroundGeofenceService: transient error, retry',
        this.restartAttempts
      );

      if (this.restartAttempts === 1) {
        const { latitude, longitude } = await this.getLastKnownLatLng();
        updateLocationStatus('off', latitude, longitude);
      }
    }

    const delay = 1000 * (this.restartAttempts + 1);
    setTimeout(() => {
      if (this.isRunning) this.startWatchPosition();
    }, delay);
  };


  _startPollFallback = () => {
    if (this.pollIntervalId) return;
    this.pollIntervalId = setInterval(() => {
      if (this.watchId !== null) return;
      this.performLocationCheck().catch(() => { });
    }, this.pollMs);
  };

  _stopPollFallback = () => {
    if (this.pollIntervalId) {
      clearInterval(this.pollIntervalId);
      this.pollIntervalId = null;
    }
  };

  stopWatching = () => {
    if (this.watchId !== null) {
      try { Geolocation.clearWatch(this.watchId); } catch (e) { }
      this.watchId = null;
    }
    this._stopPollFallback();
    this.isRunning = false;
  };

  // ---------------- Position handling ----------------
  _onPosition = async (pos) => {
    console.log('Location ONNNNNNNNNNNNNNNNNNNNNN');
    if (!pos || !pos.coords) return;

    const coords = {
      latitude: Number(pos.coords.latitude),
      longitude: Number(pos.coords.longitude),
      accuracy: pos.coords.accuracy ?? 9999,
      timestamp: pos.timestamp ?? Date.now(),
    };

    // debug
    console.log(`[GPS RAW] Lat: ${coords.latitude} Lng: ${coords.longitude} Acc: ${coords.accuracy} ts:${coords.timestamp}`);

    this.lastLocation = coords;
    try { AsyncStorage.setItem('lastKnownLocation', JSON.stringify(coords)); } catch (e) { }

    try {
      await this.handleAutoCheck(coords);
    } catch (e) {
      console.warn('AutoCheck error', e);
    }
  };

  // (Redundant local methods removed and replaced by imports from ../utils/geofence)

  // ---------------- Robust auto-check logic ----------------
  handleAutoCheck = async (coords) => {
    if (!this.autoMode || !this.geofence) return;

    const now = Date.now();
    const age = now - (coords.timestamp || now);
    const acc = coords.accuracy ?? 9999;

    // 1) Ignore stale or low-accuracy readings
    if (age > this.maxAgeMs || acc > this.accuracyThreshold) {
      console.log(`[Geo] Ignored reading: age=${age}ms acc=${acc}m`);
      return;
    }

    // 2) compute inside/outside using unified utility
    const geoStatus = computeGeofenceStatus({
      coords,
      center: this.geofence.center,
      radiusMeters: this.geofence.radius,
      boundary: this.geofence.boundary,
    });

    let { isInside, distance, method } = geoStatus;

    // 3) Polygon Buffer Check: if strictly outside a polygon, check if within accuracy buffer
    if (method === 'polygon' && !isInside) {
      const distToEdge = getMinDistToPolygon(coords, this.geofence.boundary);
      // Buffer: increased to 25m to handle indoor GPS drift better
      const buffer = Math.max(acc, 25);
      if (distToEdge < buffer) {
        console.log(`[Geo] Polygon Check: Strictly OUT but within buffer (${distToEdge.toFixed(2)}m < ${buffer}m) -> INSIDE`);
        isInside = true;
      } else {
        console.log(`[Geo] Polygon Check: OUT and beyond buffer (${distToEdge.toFixed(2)}m >= ${buffer}m)`);
      }
    }

    console.log(`[Geo] Unified Check (${method}): Final isInside=${isInside} (Dist to center=${distance.toFixed(2)}m)`);

    this.latestStatus = {
      distance,
      isInside,
      siteName: this.userData?.site?.siteName ?? this.userData?.site?.name ?? 'Site',
      timestamp: now,
      accuracy: acc,
    };

    // 3) adjust confirmation counters only for GOOD readings
    if (isInside) {
      this.insideConfirmCount += 1;
      this.outsideConfirmCount = 0;
      this.lastInsideConfirmedAt = this.lastInsideConfirmedAt || now;
      // reset outside timestamp when back inside
      this.lastOutsideConfirmedAt = null;
    } else {
      this.outsideConfirmCount += 1;
      this.insideConfirmCount = 0;
      this.lastOutsideConfirmedAt = this.lastOutsideConfirmedAt || now;
    }

    const isConfirmedOutside = this.outsideConfirmCount >= this.confirmationThreshold;
    const isConfirmedInside = this.insideConfirmCount >= this.confirmationThreshold;

    console.log(`[Geo] Dist: ${distance.toFixed(2)}m | Inside: ${isInside} | acc=${acc} | age=${age}ms | insideCnt=${this.insideConfirmCount} outsideCnt=${this.outsideConfirmCount}`);

    // 4) require dwell duration for outside transitions to avoid flapping
    if (isConfirmedOutside) {
      const outsideElapsed = now - (this.lastOutsideConfirmedAt || now);
      if (outsideElapsed >= this.dwellMs) {
        // accepted outside event
        this.outsideConfirmCount = 0;
        this.lastOutsideConfirmedAt = null;

        const status = await this.getCurrentStatus();
        if (status === 'checkedIn') {
          console.log('User outside geofence (confirmed & dwell). Attempting checkout...');
          await this.autoCheckOutWithRetry(coords, 3).catch((e) => console.warn('autoCheckOutWithRetry failed', e));
        }
      } else {
        console.log(`[Geo] Outside confirmed but waiting dwell. elapsed=${outsideElapsed}ms`);
      }
    }

    // reset outside tracking if re-entered
    if (isConfirmedInside) {
      this.insideConfirmCount = 0;
      this.lastInsideConfirmedAt = null;
      this.lastOutsideConfirmedAt = null;
      // optional: you can trigger auto-checkin here if desired
    }

    // notify status change callback for UI updates if any
    this.notifyStatusChange(this.latestStatus);
  };

  getCurrentStatus = async () => {
    try {
      const s = await AsyncStorage.getItem('check_status');
      return s ? JSON.parse(s) : 'checkedOut';
    } catch (err) {
      return 'checkedOut';
    }
  };

  // ---------------- Auto checkout / retry ----------------
  autoCheckOutWithRetry = async (coords, attempts = 3) => {
    for (let i = 0; i < attempts; i++) {
      try {
        await this.autoCheckOut(coords);
        return true;
      } catch (err) {
        console.warn('autoCheckOut attempt failed', err);
        await new Promise((r) => setTimeout(r, 2000));
      }
    }
    return false;
  };

  autoCheckOut = async (coords) => {
    if (!this.userData) {
      const ok = await this.loadUserData();
      if (!ok) throw new Error('No user data for checkout');
    }

    const payload = {
      latitude: Number(coords.latitude),
      longitude: Number(coords.longitude),
      shift_id: this.userData.shiftId,
      site_id: this.userData.siteId,
      autoCheckOut: false,
    };

    const resp = await checkOut(payload);
    if (!resp) throw new Error('No response from checkOut');

    const ok = resp.success || resp.status === 'Success' || (resp.message && String(resp.message).toLowerCase().includes('already'));
    if (ok) {
      try {
        await AsyncStorage.setItem('check_status', JSON.stringify('checkedOut'));
        await AsyncStorage.removeItem('uiTimerStartMs');
        this.notifyStatusChange('checkedOut');
      } catch (e) { /* ignore storage errors */ }
      return resp;
    } else {
      throw new Error(resp.message || 'checkout failed');
    }
  };

  // ---------------- Utilities ----------------
  setStatusChangeCallback = (cb) => { this.onStatusChange = cb; };
  notifyStatusChange = (status) => { if (this.onStatusChange) this.onStatusChange(status); };

  getLatestStatus = () => this.latestStatus;
  getLastLocation = () => this.lastLocation;

  forceCheckNow = async () => {
    try {
      const ok = await this.performLocationCheck();
      return { ok, lastLocation: this.lastLocation };
    } catch (e) {
      return { ok: false, error: e };
    }
  };

  destroy = () => {
    try { this.stopWatching(); } catch (_) { }
    this.onStatusChange = null;
    this.userData = null;
    this.geofence = null;
  };
}

const geofenceService = new BackgroundGeofenceService();
export default geofenceService;
