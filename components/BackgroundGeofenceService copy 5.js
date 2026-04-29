// BackgroundGeofenceService.js
// Full updated service: uses react-native-geolocation-service and adds
// accuracy/freshness filters, increased confirmation threshold, and dwell-time requirement
// to prevent false auto-checkouts when the app is killed or returns coarse locations.

import Geolocation from 'react-native-geolocation-service';
import { Platform, PermissionsAndroid, Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { request, check, PERMISSIONS, RESULTS, openSettings } from 'react-native-permissions';
import { checkOut } from '../services/api';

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
      } else if (this.userData?.site) {
        this.geofence = {
          center: {
            latitude: Number(this.userData.site.latitude),
            longitude: Number(this.userData.site.longitude),
          },
          radius: Number(this.userData.site.geofencingDistance ?? this.userData.site.geofencing_distance ?? 20),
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
      const resp = await request(PERMISSIONS.ANDROID.ACCESS_BACKGROUND_LOCATION);
      if (resp === RESULTS.GRANTED) return true;
      // not granted - prompt user to open settings (best-effort)
      Alert.alert(
        'Background location required',
        'To auto check-out when you leave site, please allow background location from settings.',
        [
          { text: 'Open Settings', onPress: () => openSettings() },
          { text: 'Cancel', style: 'cancel' },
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

  startWatchPosition = () => {
    // clear previous
    if (this.watchId !== null) {
      try { Geolocation.clearWatch(this.watchId); } catch (e) {}
      this.watchId = null;
    }

    try {
      this.watchId = Geolocation.watchPosition(
        (pos) => {
          this.restartAttempts = 0;
          this._onPosition(pos);
        },
        (err) => this._handleWatchError(err),
        {
          enableHighAccuracy: true,
          distanceFilter: 0, // catch drift as well
          interval: 3000,
          fastestInterval: 1500,
          timeout: 10000,
          maximumAge: 0,
          forceRequestLocation: true,
          showLocationDialog: true,
        }
      );
    } catch (e) {
      console.warn('startWatchPosition error', e);
      this._handleWatchError(e);
    }
  };

  _handleWatchError = (err) => {
    console.warn('watchPosition error', err);
    try { if (this.watchId !== null) Geolocation.clearWatch(this.watchId); } catch (e) {}
    this.watchId = null;
    this.restartAttempts = Math.min(this.restartAttempts + 1, this.maxRestartAttempts);
    const delay = 1000 * (this.restartAttempts + 1);
    setTimeout(() => {
      if (this.isRunning) this.startWatchPosition();
    }, delay);
  };

  _startPollFallback = () => {
    if (this.pollIntervalId) return;
    this.pollIntervalId = setInterval(() => {
      if (this.watchId !== null) return;
      this.performLocationCheck().catch(() => {});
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
      try { Geolocation.clearWatch(this.watchId); } catch (e) {}
      this.watchId = null;
    }
    this._stopPollFallback();
    this.isRunning = false;
  };

  // ---------------- Position handling ----------------
  _onPosition = async (pos) => {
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
    try { AsyncStorage.setItem('lastKnownLocation', JSON.stringify(coords)); } catch (e) {}

    try {
      await this.handleAutoCheck(coords);
    } catch (e) {
      console.warn('AutoCheck error', e);
    }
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

    // 2) compute distance & inside/outside
    const distance = this.getDistance(coords, this.geofence.center);
    const radius = Number(this.geofence.radius ?? 20);
    const isInside = distance <= radius;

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
    try { this.stopWatching(); } catch (_) {}
    this.onStatusChange = null;
    this.userData = null;
    this.geofence = null;
  };
}

const geofenceService = new BackgroundGeofenceService();
export default geofenceService;
