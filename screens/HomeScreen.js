// screens/HomeScreen.jsx
import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  Alert,
  ScrollView,
  StatusBar,
  Platform,
  SafeAreaView,
  Dimensions,
  ImageBackground,
  PermissionsAndroid,
  AppState,
  Modal
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import Geolocation from 'react-native-geolocation-service';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getTodayAttendance, checkOut } from '../services/api';
import geofenceService from '../components/BackgroundGeofenceService';
import LocationDisclosureScreen from '../components/LocationDisclosureScreen';

// ---------------------------------------------------------
// NEW IMPORT: Needed to keep app alive in background
// ---------------------------------------------------------
import { startForegroundGeoService, isForegroundServiceRunning } from '../services/ForeGround';

// -----------------------------
// Assets
// -----------------------------
const headerBg = require('../assets/dash_update_bg6.gif');
const checkOutImg = require('../assets/checkOut_anime.png');
const checkInImg = require('../assets/checkIn_anime.png');
const sheetNotchImg = require('../assets/white_anime.png');
const profileImg = require('../assets/logo_full.png');

// -----------------------------
// Responsive notch settings (UPDATED FIX)
// -----------------------------
const { width, height } = Dimensions.get('window');

// 1. Define a consistent Header Height Ratio (55% of screen)
const HEADER_HEIGHT_PERCENTAGE = 0.55;
const HEADER_HEIGHT = height * HEADER_HEIGHT_PERCENTAGE;

// 2. Layout Constants (Replaced complex logic with stable values)
const SHEET_MARGIN_TOP = -50;       // Pull sheet up to overlap background
const NOTCH_TOP = -60;              // Adjust notch image position
const NOTCH_HEIGHT = 150;           // Height of the wave image
const FLOATING_BTN_OFFSET = -100;   // Position button in the center of the curve

// -----------------------------
// Utility functions
// -----------------------------
const calculateDistance = (lat1, lon1, lat2, lon2) => {
  const R = 6371e3; // Earth radius in meters
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

// -----------------------------
// New helper: resilient fast location with fallbacks
// -----------------------------
const tryGetFastLocation = async ({ retries = 1, fastTimeout = 5000 } = {}) => {
  // 1) geofenceService.lastLocation (if recent)
  try {
    if (geofenceService?.lastLocation) {
      const last = geofenceService.lastLocation;
      if (last.latitude && last.longitude && (Date.now() - (last.timestamp || Date.now()) < 2 * 60 * 1000)) {
        return { latitude: last.latitude, longitude: last.longitude, accuracy: last.accuracy, source: 'geofenceService', timestamp: last.timestamp || Date.now() };
      }
    }
  } catch (e) { }

  // 2) AsyncStorage cached lastKnownLocation
  try {
    const stored = await AsyncStorage.getItem('lastKnownLocation');
    if (stored) {
      const obj = JSON.parse(stored);
      if (obj.latitude && obj.longitude && (Date.now() - (obj.timestamp || Date.now()) < 5 * 60 * 1000)) {
        return { latitude: obj.latitude, longitude: obj.longitude, accuracy: obj.accuracy, source: 'storage', timestamp: obj.timestamp || Date.now() };
      }
    }
  } catch (e) { }

  // 3) Quick low-accuracy retries
  let attempt = 0;
  while (attempt <= retries) {
    attempt += 1;
    try {
      const pos = await new Promise((resolve, reject) => {
        Geolocation.getCurrentPosition(
          resolve,
          reject,
          { enableHighAccuracy: false, timeout: fastTimeout, maximumAge: 20000 }
        );
      });
      // cache
      try {
        const cache = { latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: pos.coords.accuracy, timestamp: pos.timestamp || Date.now() };
        AsyncStorage.setItem('lastKnownLocation', JSON.stringify(cache)).catch(() => { });
      } catch (e) { }
      return { latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: pos.coords.accuracy, source: 'fast-gps', timestamp: pos.timestamp || Date.now() };
    } catch (err) {
      if (attempt > retries) break;
      // small backoff
      await new Promise((r) => setTimeout(r, 400 * attempt));
    }
  }

  // 4) Last resort: single high-accuracy shot
  try {
    const pos = await new Promise((resolve, reject) => {
      Geolocation.getCurrentPosition(
        resolve,
        reject,
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
      );
    });
    try {
      const cache = { latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: pos.coords.accuracy, timestamp: pos.timestamp || Date.now() };
      AsyncStorage.setItem('lastKnownLocation', JSON.stringify(cache)).catch(() => { });
    } catch (e) { }
    return { latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: pos.coords.accuracy, source: 'precise-shot', timestamp: pos.timestamp || Date.now() };
  } catch (err) {
    throw err;
  }
};

// -----------------------------
// HomeScreen component
// -----------------------------
const HomeScreen = ({ navigation }) => {
  // ---------------- State & Refs ----------------
  const [currentTab, setCurrentTab] = useState('Home');
  const [timer, setTimer] = useState({ hours: 0, minutes: 0, seconds: 0 });
  const [attendanceStatus, setAttendanceStatus] = useState(null);
  const [userName, setUserName] = useState('Rollio');
  const [isLoading, setIsLoading] = useState(false);
  const [currentLocation, setCurrentLocation] = useState(null);
  const [locationPermissionGranted, setLocationPermissionGranted] = useState(Platform.OS === 'ios');
  const [isInsideOffice, setIsInsideOffice] = useState(null);
  const [userData, setUserData] = useState(null);
  const [distanceFromOffice, setDistanceFromOffice] = useState(0);
  const [role, setRole] = useState('');
  const [sitefetch, setsitefetch] = useState('');
  const [showLocationDisclosure, setShowLocationDisclosure] = useState(false);
  const [userDeclinedLocationRequest, setUserDeclinedLocationRequest] = useState(false);

  const timerIntervalRef = useRef(null);
  const watchIdRef = useRef(null);
  const prevInsideRef = useRef(null);
  const autoCheckoutInProgressRef = useRef(false);
  const appStateRef = useRef(AppState.currentState);

  // ---------------- Date / Time Parsers ----------------
  const getFormattedDate = () => {
    const date = new Date();
    return date.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    });
  };

  const parseCheckInTime = useCallback((timeString) => {
    if (!timeString) return null;
    const parts = timeString.match(
      /(\d{2})-(\d{2})-(\d{4})\s(\d{1,2}):(\d{2})\s(AM|PM)/i
    );
    if (!parts) return null;
    let [, day, month, year, hour, minute, ampm] = parts;
    let h = parseInt(hour, 10);
    if (ampm.toLowerCase() === 'pm' && h < 12) h += 12;
    else if (ampm.toLowerCase() === 'am' && h === 12) h = 0;
    return new Date(year, month - 1, day, h, minute);
  }, []);

  const parseTotalHours = useCallback((totalHoursString) => {
    const defaultTime = { hours: 0, minutes: 0, seconds: 0 };
    if (!totalHoursString) return defaultTime;
    const parts = totalHoursString.split(':');
    if (parts.length !== 3) return defaultTime;
    const [hours, minutes, seconds] = parts.map((p) => parseInt(p, 10));
    return { hours, minutes, seconds };
  }, []);

  // ---------------- Location Logic (FAST + PRECISE) ----------------

  // 1. Initial Permission Request with Prominent Disclosure (UPDATED FOR COMPLIANCE)
  useEffect(() => {
    const checkAndShowDisclosure = async () => {
      if (Platform.OS === 'android') {
        // Check if user has already declined
        const hasDeclined = await AsyncStorage.getItem('locationDeclinedPermission');
        if (hasDeclined === 'true') {
          setUserDeclinedLocationRequest(true);
          return;
        }

        // Check if permission was already granted
        const fineGranted = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
        if (fineGranted) {
          setLocationPermissionGranted(true);
          return;
        }

        // Show disclosure screen before requesting permission
        setShowLocationDisclosure(true);
      } else {
        setLocationPermissionGranted(true);
      }
    };
    checkAndShowDisclosure();
  }, []);

  // Handle user acceptance of disclosure
  const handleDisclosureAccept = async () => {
    setShowLocationDisclosure(false);
    if (Platform.OS === 'android') {
      try {
        // 1. Request Fine Location
        const locGranted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
          {
            title: 'Location Permission',
            message: 'We need location access to verify your check-in/check-out.',
            buttonPositive: 'OK',
          }
        );

        if (locGranted === PermissionsAndroid.RESULTS.GRANTED) {
          // 2. Request Background Location (Android 10+)
          try {
            await PermissionsAndroid.request(
              PermissionsAndroid.PERMISSIONS.ACCESS_BACKGROUND_LOCATION
            );
          } catch (e) {
            console.warn('Background location permission error:', e);
          }

          // 3. Request Notification Permission (Android 13+)
          if (Platform.Version >= 33) {
            try {
              await PermissionsAndroid.request(
                PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
              );
            } catch (e) {
              console.warn('Notification permission error:', e);
            }
          }

          setLocationPermissionGranted(true);
        } else {
          setLocationPermissionGranted(false);
          await AsyncStorage.setItem('locationDeclinedPermission', 'true');
        }
      } catch (err) {
        console.warn('Location permission error', err);
        setLocationPermissionGranted(false);
      }
    }
  };

  // Handle user declining disclosure
  const handleDisclosureDeny = async () => {
    setShowLocationDisclosure(false);
    setUserDeclinedLocationRequest(true);
    await AsyncStorage.setItem('locationDeclinedPermission', 'true');
  };

  // 2. Combined Logic for Handling Updates (Used by both Fast & Slow fetchers)
  const handlePositionUpdate = useCallback((pos) => {
    if (!pos) return;
    // pos can be either Position (pos.coords) or { latitude, longitude, accuracy, timestamp }
    const latitude = pos?.coords?.latitude ?? pos?.latitude;
    const longitude = pos?.coords?.longitude ?? pos?.longitude;
    const accuracy = pos?.coords?.accuracy ?? pos?.accuracy ?? 9999;
    const timestamp = pos?.timestamp ?? pos?.timestamp ?? Date.now();

    if (typeof latitude !== 'number' || typeof longitude !== 'number') return;

    // Update State
    setCurrentLocation({ latitude, longitude, accuracy, timestamp });

    // Calculate Geofence Immediately
    if (userData?.site) {
      const {
        latitude: officeLat,
        longitude: officeLng,
        geofencingDistance,
      } = userData.site;
      const radius = geofencingDistance || 20;

      const dist = calculateDistance(latitude, longitude, officeLat, officeLng);
      setDistanceFromOffice(dist);
      setIsInsideOffice(dist <= radius);
    }
  }, [userData]);

  // 3. Main Location Effect - WATCH (keeps UI updated while app is foreground/background)
  useEffect(() => {
    if (!locationPermissionGranted) return;

    // Use resilient fast location helper first
    (async () => {
      try {
        const loc = await tryGetFastLocation({ retries: 1, fastTimeout: 5000 });
        if (loc && loc.latitude && loc.longitude) {
          console.log('Fast location resolved by', loc.source);
          handlePositionUpdate({ latitude: loc.latitude, longitude: loc.longitude, accuracy: loc.accuracy, timestamp: loc.timestamp });
        }
      } catch (err) {
        console.warn('Fast location acquisition failed (all fallbacks).', err?.message || err);
      }
    })();

    // Start a UI-level watch (keeps screen responsive)
    const config = {
      enableHighAccuracy: true,
      distanceFilter: 2,   // more frequent updates for small movement
      interval: 3000,      // Android hint: 3s
      fastestInterval: 1500,
      allowsBackgroundLocationUpdates: true,
      pausesLocationUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: true,
      maximumAge: 1000,
      timeout: 6000,
    };

    const watchId = Geolocation.watchPosition(
      (pos) => {
        handlePositionUpdate(pos);
      },
      (err) => console.log('Watch Error (HomeScreen):', err?.message || err),
      config
    );

    watchIdRef.current = watchId;

    return () => {
      if (watchIdRef.current !== null) {
        try { Geolocation.clearWatch(watchIdRef.current); } catch (e) { }
      }
      watchIdRef.current = null;
    };
  }, [locationPermissionGranted, handlePositionUpdate]);

  // 4. Fallback Data Refresher (Only for user data syncing)
  useEffect(() => {
    const intervalId = setInterval(async () => {
      if (!userData) await checkStoredData();
    }, 10000);
    return () => clearInterval(intervalId);
  }, [userData]);

  // ---------------- Timer Logic ----------------
  const stopTimer = useCallback(() => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    setTimer({ hours: 0, minutes: 0, seconds: 0 });
  }, []);

  const startTimer = useCallback((startTimeMs) => {
    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    if (!startTimeMs || isNaN(startTimeMs)) {
      setTimer({ hours: 0, minutes: 0, seconds: 0 });
      return;
    }
    const calculateTime = () => {
      const now = Date.now();
      let elapsedMs = now - startTimeMs;
      if (elapsedMs < 0) elapsedMs = 0;
      const totalSeconds = Math.floor(elapsedMs / 1000);
      const hours = Math.floor(totalSeconds / 3600);
      const minutes = Math.floor((totalSeconds % 3600) / 60);
      const seconds = totalSeconds % 60;
      setTimer({ hours, minutes, seconds });
    };
    calculateTime();
    timerIntervalRef.current = setInterval(calculateTime, 1000);
  }, []);

  // ---------------- API Actions ----------------

  const callCheckOutAPI = useCallback(async () => {
    if (attendanceStatus?.hasCheckedOut) return;
    const currentData = userData || (await checkStoredData());

    // Use latest currentLocation state or fallback to geofenceService.lastLocation
    let loc = currentLocation;
    if (!loc) {
      const last = geofenceService?.lastLocation;
      if (last && last.latitude && last.longitude) {
        loc = { latitude: last.latitude, longitude: last.longitude, accuracy: last.accuracy };
      } else {
        try {
          const cached = await AsyncStorage.getItem('lastKnownLocation');
          if (cached) {
            const parsed = JSON.parse(cached);
            if (parsed?.latitude && parsed?.longitude) {
              loc = { latitude: parsed.latitude, longitude: parsed.longitude, accuracy: parsed.accuracy };
            }
          }
        } catch (e) { }
      }
    }

    if (!currentData || !loc) {
      Geolocation.getCurrentPosition(
        (pos) => {
          setCurrentLocation(pos.coords);
          Alert.alert('Locating...', 'Please try again in a moment.');
        },
        () => Alert.alert('Error', 'Location not available.'),
        { enableHighAccuracy: false, timeout: 5000 }
      );
      return;
    }

    try {
      setIsLoading(true);
      const payload = {
        latitude: loc.latitude,
        longitude: loc.longitude,
        shift_id: currentData.shift?.shift_id,
        site_id: currentData.site?.site_id,
        autoCheckOut: true,
      };
      const apiResponse = await checkOut(payload);

      if (
        apiResponse?.status === 'Success' ||
        (apiResponse?.message &&
          String(apiResponse.message).includes('Already'))
      ) {
        await AsyncStorage.setItem('check_status', JSON.stringify('checkedOut'));
        await AsyncStorage.removeItem('uiTimerStartMs');
        await AsyncStorage.removeItem('justCheckedIn');
        Alert.alert('Success', 'Checked Out Successfully!');
        fetchAttendanceStatus();
      } else {
        Alert.alert('Error', apiResponse?.message || 'Failed.');
      }
    } catch (error) {
      Alert.alert('Error', 'Connection failed.');
    } finally {
      setIsLoading(false);
    }
  }, [attendanceStatus, userData, currentLocation]);

  // ---------------- Auto-Checkout Effect ----------------
  useEffect(() => {
    if (!currentLocation || !attendanceStatus) {
      if (prevInsideRef.current === null)
        prevInsideRef.current = isInsideOffice;
      return;
    }

    const doAutoCheckout = async (reason) => {
      if (autoCheckoutInProgressRef.current) return;
      autoCheckoutInProgressRef.current = true;
      try {
        await callCheckOutAPI();
        await AsyncStorage.removeItem('uiTimerStartMs');
        if (AppState.currentState === 'active') {
          Alert.alert('Auto Check Out', reason);
        }
      } catch (err) {
        console.log('Auto checkout failed', err);
      } finally {
        setTimeout(() => {
          autoCheckoutInProgressRef.current = false;
        }, 5000);
      }
    };

    const isUserOutside = isInsideOffice === false;
    const isCheckedIn = !!attendanceStatus?.hasCheckedIn;
    const isNotCheckedOut = !attendanceStatus?.hasCheckedOut;
    const isApiFree = !autoCheckoutInProgressRef.current;

    if (isUserOutside && isCheckedIn && isNotCheckedOut && isApiFree) {
      const reason = `You are outside the site radius (${sitefetch || 'Site'}), so you have been checked out.`;
      doAutoCheckout(reason);
    }
    prevInsideRef.current = isInsideOffice;
  }, [
    isInsideOffice,
    attendanceStatus,
    sitefetch,
    currentLocation,
    callCheckOutAPI,
  ]);

  // ---------------- Init & Data Fetching ----------------

  const checkStoredData = async () => {
    try {
      const userDataString = await AsyncStorage.getItem('userData');
      const data = userDataString ? JSON.parse(userDataString) : null;
      setRole(data?.role || '');
      setUserData(data);
      if (data) setUserName(data.name || 'User');
      return data;
    } catch (error) {
      return null;
    }
  };

  const fetchAttendanceStatus = useCallback(async () => {
    try {
      setIsLoading(true);
      await checkStoredData();
      const response = await getTodayAttendance();

      if (response && response.attendance) {
        setAttendanceStatus(response.attendance);
        setsitefetch(response.attendance?.siteName);
        const { hasCheckedIn, hasCheckedOut, checkInTime } = response.attendance;

        if (hasCheckedIn && !hasCheckedOut) {
          let usedLocalStart = false;
          try {
            const storedUiStart = await AsyncStorage.getItem('uiTimerStartMs');
            if (storedUiStart) {
              const startTs = parseInt(storedUiStart, 10);
              if (Date.now() - startTs < 16 * 60 * 60 * 1000) {
                startTimer(startTs);
                usedLocalStart = true;
              }
            }
          } catch (e) { }

          if (!usedLocalStart) {
            const checkInDate = parseCheckInTime(checkInTime);
            if (checkInDate && !isNaN(checkInDate.getTime())) {
              const ts = checkInDate.getTime();
              AsyncStorage.setItem('uiTimerStartMs', String(ts));
              startTimer(ts);
            } else {
              const now = Date.now();
              AsyncStorage.setItem('uiTimerStartMs', String(now));
              startTimer(now);
            }
          }
        } else if (hasCheckedIn && hasCheckedOut) {
          stopTimer();
          setTimer(parseTotalHours(response.attendance.totalHours));
          AsyncStorage.removeItem('uiTimerStartMs');
        } else {
          stopTimer();
          setTimer({ hours: 0, minutes: 0, seconds: 0 });
        }
      } else {
        setAttendanceStatus(null);
        stopTimer();
        setTimer({ hours: 0, minutes: 0, seconds: 0 });
      }
    } catch (error) {
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  }, [stopTimer, startTimer, parseCheckInTime, parseTotalHours]);

  const handleAttendanceStatusChange = useCallback(() => {
    fetchAttendanceStatus();
  }, [fetchAttendanceStatus]);

  const handleAttendanceAction = async () => {
    const currentUserData = userData || (await checkStoredData());
    if (!currentUserData?.site) {
      Alert.alert('Error', 'Site data missing.');
      return;
    }

    const shouldCheckIn =
      !attendanceStatus?.hasCheckedIn || attendanceStatus?.hasCheckedOut;
    const action = shouldCheckIn ? 'checkin' : 'checkout';

    if (
      action === 'checkout' &&
      attendanceStatus?.hasCheckedIn &&
      !isInsideOffice
    ) {
      Alert.alert('Confirm', `You are outside. Check out?`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Check Out', onPress: callCheckOutAPI, style: 'destructive' },
      ]);
      return;
    }

    navigation.navigate('QRScanScreen', {
      action: action,
      geofence: {
        center: {
          latitude: currentUserData.site.latitude,
          longitude: currentUserData.site.longitude,
        },
        radius: currentUserData.site.geofencingDistance || 20,
      },
      siteName: currentUserData.site.siteName,
      userData: currentUserData,
    });
  };

  // ---------------- Lifecycle Hooks (start/monitor background service) ----------------

  // UPDATED: This effect now starts the Foreground Service
  useEffect(() => {
    fetchAttendanceStatus();
    geofenceService.setStatusChangeCallback(handleAttendanceStatusChange);

    (async () => {
      try {
        await geofenceService.initializeAfterLogin();

        // 1. Start logic watcher
        geofenceService.startWatching();
        console.log('geofenceService started from HomeScreen');

        // 2. Start Native Foreground Service (Notification Bar)
        // This ensures the JS thread is not killed by the OS
        if (!isForegroundServiceRunning()) {
          console.log('HomeScreen: Starting Foreground Geo Service (Notification)');
          await startForegroundGeoService(3000); // 3 second updates
        }

      } catch (e) {
        console.warn('Failed to start geofenceService/ForegroundService', e);
      }
    })();

    const onAppStateChange = (nextAppState) => {
      appStateRef.current = nextAppState;
      // Note: We do NOT need to manually start geofenceService here anymore
      // because the Foreground Service keeps it alive.
    };

    const sub = AppState.addEventListener ? AppState.addEventListener('change', onAppStateChange) : AppState.addEventListener('change', onAppStateChange);

    return () => {
      stopTimer();
      geofenceService.setStatusChangeCallback(null);
      if (watchIdRef.current !== null) {
        try { Geolocation.clearWatch(watchIdRef.current); } catch (e) { }
        watchIdRef.current = null;
      }
      try {
        if (sub && typeof sub.remove === 'function') sub.remove();
      } catch (e) { }
    };
  }, [fetchAttendanceStatus, stopTimer, handleAttendanceStatusChange]);

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', async () => {
      // Optimistically show checkout button if AsyncStorage says we're checked in.
      // This handles the case where the API hasn't synced yet after a fresh check-in.
      try {
        const raw = await AsyncStorage.getItem('check_status');
        if (raw) {
          const val = JSON.parse(raw);
          if (val === 'checkedIn') {
            setAttendanceStatus(prev =>
              prev?.hasCheckedIn ? prev : { hasCheckedIn: true, hasCheckedOut: false }
            );
          }
        }
      } catch (e) {}
      fetchAttendanceStatus();
    });
    return unsubscribe;
  }, [navigation, fetchAttendanceStatus]);

  // ---------------- Render Helpers ----------------

  const getButtonImage = () => {
    if (!attendanceStatus) return checkInImg;
    if (attendanceStatus.hasCheckedIn && !attendanceStatus.hasCheckedOut)
      return checkOutImg;
    return checkInImg;
  };

  const getStatusText = () => {
    if (!attendanceStatus) return 'Not Checked In';
    if (attendanceStatus.hasCheckedIn && attendanceStatus.hasCheckedOut)
      return 'Checked Out';
    if (attendanceStatus.hasCheckedIn && !attendanceStatus.hasCheckedOut)
      return 'Checked In';
    return 'Not Checked In';
  };

  const formatDistance = (val) => {
    if (!val && val !== 0) return '--';
    return Number(val).toLocaleString(undefined, {
      maximumFractionDigits: 2,
      minimumFractionDigits: 2,
    });
  };

  // ---------------- Layout Calculations (Unified) ----------------
  // Button top is calculated based on the Unified Header Height, not window height.
  // This ensures that even if the screen size changes, the relationship remains constant.
  const floatingBtnTop = HEADER_HEIGHT + SHEET_MARGIN_TOP + FLOATING_BTN_OFFSET;

  // Spacer Height Calculation:
  // Button Half Height (100) + Extra buffer (60) = 160.
  // This pushes the Orange Card down so it's not hidden behind the button.
  const SPACER_HEIGHT = Math.abs(FLOATING_BTN_OFFSET) + 60;

  // ---------------- Main Render ----------------
  return (
    <View style={styles.mainContainer}>
      {/* Location Disclosure Modal (Google Play Compliance) */}
      <Modal
        visible={showLocationDisclosure}
        transparent={false}
        animationType="slide"
        onRequestClose={() => handleDisclosureDeny()}
      >
        <LocationDisclosureScreen
          onAccept={handleDisclosureAccept}
          onDeny={handleDisclosureDeny}
        />
      </Modal>

      <StatusBar
        translucent
        backgroundColor="transparent"
        barStyle="light-content"
      />
      {/* Header */}
      <ImageBackground
        source={headerBg}
        // FIX: Use the Unified Header Height here
        style={[styles.headerBackground, { height: HEADER_HEIGHT }]}
        resizeMode="cover"
      >
        <SafeAreaView style={styles.safeHeader}>
          <View style={styles.topBar}>
            <TouchableOpacity
              style={styles.profileContainer}
              onPress={() => navigation.navigate('MyProfile')}
            >
              <View>
                <Ionicons
                  name="settings-outline"
                  size={30}
                  color="#FFF"
                  style={{ marginRight: 8 }}
                />
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.notificationBtn}
              onPress={() => navigation.navigate('Notifications')}
            >
              <View style={styles.notificationInner}>
                <Ionicons name="notifications" size={18} color="#FFF" />
              </View>
            </TouchableOpacity>
          </View>

          <View style={styles.timerWrapper}>
            <Text style={styles.workingTimeLabel}>Hello, {userName}</Text>
            <View style={styles.digitalClock}>
              <Text style={styles.dateText}>{getFormattedDate()}</Text>
            </View>
          </View>
        </SafeAreaView>
      </ImageBackground>

      {/* White sheet */}
      <View style={[styles.whiteSheet, { marginTop: SHEET_MARGIN_TOP }]}>
        <Image
          source={sheetNotchImg}
          // FIX: Use simple constants
          style={[
            styles.sheetNotchImage,
            { top: NOTCH_TOP, height: NOTCH_HEIGHT },
          ]}
          resizeMode="stretch"
        />
        <ScrollView contentContainerStyle={styles.scrollContent}>
          {/* Dynamic spacer that pushes content exactly below the button */}
          <View style={{ height: SPACER_HEIGHT }} />

          {console.log('Rendering HomeScreen with distance:', distanceFromOffice, 'isInsideOffice:', isInsideOffice)}
          {/* <Text style={styles.distanceText}>
            Distance : {formatDistance(distanceFromOffice)}m from{' '}
            {sitefetch || 'Site'} ({isInsideOffice ? 'Inside' : 'outside radius'})
          </Text> */}

          <View style={styles.statusCard}>
            <View style={styles.statusIconCircle}>
              <Image
                source={profileImg}
                style={{ width: 24, height: 24 }}
                resizeMode="contain"
              />
            </View>
            <View style={styles.statusInfo}>
              <Text style={styles.statusLabel}>Current status</Text>
              <Text style={styles.statusSite}>Site : {sitefetch || '...'}</Text>
            </View>
            <View style={styles.statusBadge}>
              <Text style={styles.statusBadgeText}>{getStatusText()}</Text>
            </View>
          </View>

          <View style={styles.logContainer}>
            <View style={styles.logItem}>
              <Text style={styles.logLabel}>CheckIn</Text>
              <Text style={styles.logTime}>
                {attendanceStatus?.checkInTime || '--:--'}
              </Text>
            </View>
            <View style={styles.logItem}>
              <Text style={styles.logLabel}>CheckOut</Text>
              <Text style={styles.logTime}>
                {attendanceStatus?.checkOutTime || '--:--'}
              </Text>
            </View>
          </View>
        </ScrollView>
      </View>

      {/* Floating Attendance Button */}
      {/* FIX: Position using calculated top */}
      <View style={[styles.floatingButtonContainer, { top: floatingBtnTop }]}>
        <TouchableOpacity
          activeOpacity={0.95}
          onPress={handleAttendanceAction}
          style={styles.fabTouchable}
        >
          <Image source={getButtonImage()} style={styles.floatingButtonImage} />
        </TouchableOpacity>
      </View>

      {/* Bottom Nav */}
      {/* <View style={styles.bottomNav}>
        {['Home', 'Attendance', 'Report', 'Leave', 'Clocking', ...(role === 'manager' || role === 'supervisor' ? ['Points'] : [])].map((tab) => (
          <TouchableOpacity
            key={tab}
            style={styles.navItem}
            onPress={() => {
              setCurrentTab(tab);
              if (tab === 'Clocking') {
                navigation.navigate('ClockingListScreen');
              } else if (tab === 'Points') {
                navigation.navigate('ClockingScreenList');
              } else if (tab !== 'Home') {
                navigation.navigate(tab);
              }
            }}
          >
            <Ionicons
              name={
                currentTab === tab
                  ? tab === 'Home'
                    ? 'home'
                    : tab === 'Attendance'
                    ? 'calendar'
                    : tab === 'Report'
                    ? 'bar-chart'
                    : tab === 'Leave'
                    ? 'document-text'
                    : tab === 'Clocking'
                    ? 'qr-code'
                    : tab === 'Points'
                    ? 'location'
                    : 'location'
                  : tab === 'Home'
                  ? 'home-outline'
                  : tab === 'Attendance'
                  ? 'calendar-outline'
                  : tab === 'Report'
                  ? 'bar-chart-outline'
                  : tab === 'Leave'
                  ? 'document-text-outline'
                  : tab === 'Clocking'
                  ? 'qr-code-outline'
                  : tab === 'Points'
                  ? 'location-outline'
                  : 'location-outline'
              }
              size={24}
              color={currentTab === tab ? '#073452' : '#888'}
            />
            <Text
              style={[
                styles.navText,
                currentTab === tab && styles.navTextActive,
              ]}
            >
              {tab}
            </Text>
          </TouchableOpacity>
        ))}
      </View> */}
      <View style={styles.bottomNav}>

        {['Home', 'Attendance', 'Leave', 'Site']

          .filter((tab) => {

            // If the tab is 'Site', check if the user has the required role

            if (tab === 'Site') {

              return role === 'manager' || role === 'supervisor' || role === 'admin';

            }

            // All other tabs (Home, Attendance, Leave) are visible to everyone

            return true;

          })

          .map((tab) => (

            <TouchableOpacity

              key={tab}

              style={styles.navItem}

              onPress={() => {

                setCurrentTab(tab);



                if (tab === 'Site') {

                  navigation.navigate('SiteList');

                } else if (tab !== 'Home') {

                  navigation.navigate(tab);

                }

              }}

            >

              <Ionicons

                name={

                  currentTab === tab

                    ? tab === 'Home' ? 'home'

                      : tab === 'Attendance' ? 'calendar'

                        : tab === 'Leave' ? 'document-text'

                          : 'map' // Active Site icon

                    : tab === 'Home' ? 'home-outline'

                      : tab === 'Attendance' ? 'calendar-outline'

                        : tab === 'Leave' ? 'document-text-outline'

                          : 'map-outline' // Inactive Site icon

                }

                size={24}

                color={currentTab === tab ? '#073452' : '#888'}

              />



              <Text

                style={[

                  styles.navText,

                  currentTab === tab && styles.navTextActive,

                ]}

              >

                {tab}

              </Text>

            </TouchableOpacity>

          ))}

      </View>

    </View>
  );
};

// -----------------------------
// Styles (unchanged)
// -----------------------------
const styles = StyleSheet.create({
  mainContainer: { flex: 1, backgroundColor: '#F5F5F5' },
  headerBackground: {
    width: '100%',
    // Height is now set dynamically in render
    justifyContent: 'flex-start',
    overflow: 'hidden',
  },
  safeHeader: {
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight + 6 : 10,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 6,
  },
  profileContainer: { flexDirection: 'row', alignItems: 'center' },
  notificationBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  notificationInner: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  timerWrapper: { alignItems: 'center', marginTop: 6 },
  workingTimeLabel: {
    color: '#FFF',
    fontSize: 40,
    fontWeight: '800',
    marginBottom: 8,
    opacity: 0.95,
  },
  digitalClock: { flexDirection: 'row', alignItems: 'flex-end' },
  dateText: { color: 'rgba(255,255,255,0.9)', fontSize: 20 },
  whiteSheet: {
    flex: 1,
    backgroundColor: '#FFF',
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    overflow: 'visible',
  },
  sheetNotchImage: {
    position: 'absolute',
    left: 0,
    right: 0,
    width: width,
    zIndex: 2,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 20,
    // FIXED: Changed from -70 to 0. This stops the content from sliding up behind the button.
    marginTop: 0,
  },
  floatingButtonContainer: {
    position: 'absolute',
    alignSelf: 'center',
    zIndex: 40,
    elevation: 40,
    marginTop: 30, // Main positioning is done via top prop now
  },
  fabTouchable: {
    width: 200,
    height: 200,
    borderRadius: 70,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  floatingButtonImage: { width: 200, height: 200, resizeMode: 'contain' },
  distanceText: {
    textAlign: 'center',
    fontSize: 13,
    color: '#7D7D7D',
    marginBottom: 18,
    marginTop: 8,
  },
  statusCard: {
    backgroundColor: '#FFA726',
    borderRadius: 20,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 28,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  statusIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  statusInfo: { flex: 1 },
  statusLabel: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  statusSite: {
    color: 'rgba(255,255,255,0.95)',
    fontSize: 12,
    marginTop: 2,
  },
  statusBadge: {
    backgroundColor: '#FFF',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 18,
  },
  statusBadgeText: { color: '#FF8A00', fontWeight: '800', fontSize: 12 },
  logContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    borderTopWidth: 1,
    borderTopColor: '#F0F0F0',
    paddingTop: 22,
  },
  logItem: { alignItems: 'center', width: '40%' },
  logLabel: { color: '#999', fontSize: 12, marginBottom: 6 },
  logTime: { color: '#333', fontSize: 16, fontWeight: '700' },
  bottomNav: {
    flexDirection: 'row',
    backgroundColor: '#FFF',
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#EEE',
    paddingBottom: Platform.OS === 'ios' ? 20 : 12,
  },
  navItem: { flex: 1, alignItems: 'center' },
  navText: { fontSize: 10, marginTop: 4, color: '#B0B0B0' },
  navTextActive: { color: '#073452', fontWeight: 'bold' },
});

export default HomeScreen;