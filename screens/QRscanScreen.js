// QRcodescreen.js
import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Alert,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
  PermissionsAndroid,
  Dimensions,
  AppState,
  StatusBar,
  Linking
} from 'react-native';
import { useNavigation, useRoute, useIsFocused } from '@react-navigation/native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Vision Camera
import { Camera, useCameraDevice, useCodeScanner } from 'react-native-vision-camera';

// Reliable GPS
import Geolocation from 'react-native-geolocation-service';
import { check, request, PERMISSIONS, RESULTS, openSettings } from 'react-native-permissions';

import { checkIn, checkOut } from '../services/api'; 

const SCREEN_HEIGHT = Dimensions.get('window').height;
const SCREEN_WIDTH = Dimensions.get('window').width;
const SCAN_AREA_SIZE = 280; 

// ---------------- Helper Functions ----------------
const extractCoordinatesFromURL = (url) => {
  try {
    const urlObj = new URL(url);
    const qParam = urlObj.searchParams.get('q');
    if (qParam) {
      const maybe = qParam.split(',');
      if (maybe.length >= 2) return { latitude: parseFloat(maybe[0]), longitude: parseFloat(maybe[1]) };
    }
    const atMatch = url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
    if (atMatch) return { latitude: parseFloat(atMatch[1]), longitude: parseFloat(atMatch[2]) };
    
    const simpleMatch = url.match(/(-?\d+\.\d+),\s*(-?\d+\.\d+)/);
    if (simpleMatch) return { latitude: parseFloat(simpleMatch[1]), longitude: parseFloat(simpleMatch[2]) };
    
    return null;
  } catch { return null; }
};

const calculateDistance = (lat1, lon1, lat2, lon2) => {
  const R = 6371e3; // Earth radius in meters
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;
  const a = Math.sin(Δφ/2)**2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ/2)**2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

// ---------------- Permission Handler ----------------
const requestLocationPermission = async () => {
  if (Platform.OS === 'android') {
    try {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        {
          title: "Location Permission",
          message: "We need your location to verify your attendance.",
          buttonNeutral: "Ask Me Later",
          buttonNegative: "Cancel",
          buttonPositive: "OK"
        }
      );
      return granted === PermissionsAndroid.RESULTS.GRANTED;
    } catch (err) {
      console.warn('Permission error', err);
      return false;
    }
  } else {
    // iOS
    const status = await check(PERMISSIONS.IOS.LOCATION_WHEN_IN_USE);
    if (status === RESULTS.GRANTED) return true;
    const ask = await request(PERMISSIONS.IOS.LOCATION_WHEN_IN_USE);
    if (ask === RESULTS.GRANTED) return true;
    // open settings if denied
    Alert.alert('Location required', 'Please allow location from settings.', [
      { text: 'Open Settings', onPress: () => openSettings() },
      { text: 'Cancel', style: 'cancel' }
    ]);
    return false;
  }
};

// ---------------- Component ----------------
const QRcodescreen = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const isFocused = useIsFocused();
  
  const appState = useRef(AppState.currentState);
  const [appStateVisible, setAppStateVisible] = useState(appState.current);

  const device = useCameraDevice('back');
  const [hasCameraPermission, setHasCameraPermission] = useState(false);

  const watchIdRef = useRef(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [locationPermissionGranted, setLocationPermissionGranted] = useState(false);
  const [currentLocation, setCurrentLocation] = useState(route.params?.currentLocation || { latitude: null, longitude: null });

  const {
    action = 'checkin',
    siteName = 'Kevells',
    userData: routeUserData = null
  } = route.params || {};

  const [siteConfig, setSiteConfig] = useState(() => {
    if (routeUserData?.site) return routeUserData.site;
    if (route.params?.site) return route.params.site;
    return null;
  });

  // 1. Handle App State
  useEffect(() => {
    const subscription = AppState.addEventListener('change', nextAppState => {
      appState.current = nextAppState;
      setAppStateVisible(nextAppState);
    });
    return () => subscription.remove();
  }, []);

  // 2. Request Permissions (Camera & Location)
  useEffect(() => {
    const requestPermissions = async () => {
      const cameraStatus = await Camera.requestCameraPermission();
      setHasCameraPermission(cameraStatus === 'granted');

      const locOk = await requestLocationPermission();
      setLocationPermissionGranted(locOk);

      if (!locOk) {
        Alert.alert("Permission Required", "Location is required to check in.", [
          { text: "Open Settings", onPress: () => Linking.openSettings() },
          { text: "Cancel", style: "cancel" }
        ]);
      }
    };
    
    requestPermissions();
  }, []);

  // 3. Location Tracking
  useEffect(() => {
    if (!locationPermissionGranted) return;

    Geolocation.setRNConfiguration({
      skipPermissionRequests: false,
      authorizationLevel: 'whenInUse', 
    });

    const successHandler = (pos) => {
      if (pos?.coords) {
        setCurrentLocation({ 
          latitude: pos.coords.latitude, 
          longitude: pos.coords.longitude 
        });
      }
    };

    const errorHandler = (err) => {
      console.log('Location Error:', err.code, err.message);
    };

    Geolocation.getCurrentPosition(successHandler, errorHandler, { 
      enableHighAccuracy: true, 
      timeout: 15000, 
      maximumAge: 10000,
      forceRequestLocation: true,
      showLocationDialog: true
    });

    watchIdRef.current = Geolocation.watchPosition(successHandler, errorHandler, { 
      enableHighAccuracy: true, 
      distanceFilter: 5, 
      interval: 5000,
      fastestInterval: 2000,
      forceRequestLocation: true,
      showLocationDialog: true
    });

    return () => {
      if (watchIdRef.current !== null) {
        Geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, [locationPermissionGranted]);

  // 4. Fresh location helper
  const getFreshLocationOnce = () => new Promise(resolve => {
    if (!locationPermissionGranted) return resolve(currentLocation);
    
    Geolocation.getCurrentPosition(
      pos => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
      (err) => {
        console.log("Fresh location failed, using cached", err);
        resolve(currentLocation);
      },
      { enableHighAccuracy: true, timeout: 5000, maximumAge: 0, forceRequestLocation: true, showLocationDialog: true }
    );
  });

  // 5. Scan Processing
  const processScan = useCallback(async (scannedValue) => {
    if (isProcessing) return;
    setIsProcessing(true);

    try {
      const storedData = await AsyncStorage.getItem('userData');
      const currentUser = storedData ? JSON.parse(storedData) : routeUserData;
      const site = siteConfig || currentUser?.site;

      if (!site) throw new Error('Site configuration is missing.');

      const qrCoords = extractCoordinatesFromURL(scannedValue);
      const effectiveQrCoords = qrCoords || { latitude: Number(site.latitude), longitude: Number(site.longitude) };
      
      const dist = calculateDistance(
        effectiveQrCoords.latitude, effectiveQrCoords.longitude, 
        Number(site.latitude), Number(site.longitude)
      );
      
      const allowed = Number(site.geofencingDistance ?? site.geofencing_distance ?? 50);

      if (dist > (allowed + 10)) {
        Alert.alert(
          'Invalid QR', 
          `This QR code is not for the current site.\nDistance: ${dist.toFixed(0)}m`,
          [{ text: 'OK', onPress: () => setIsProcessing(false) }]
        );
        return;
      }

      const freshLoc = await getFreshLocationOnce();
      
      if (!freshLoc || !freshLoc.latitude) {
        throw new Error("Could not fetch your current location. Please ensure GPS is on.");
      }

      const userDist = calculateDistance(
        freshLoc.latitude, freshLoc.longitude,
        Number(site.latitude), Number(site.longitude)
      );

      if (userDist > allowed) {
         Alert.alert(
          'Location Error', 
          `You are too far from the site.\nCurrent Distance: ${userDist.toFixed(0)}m\nAllowed: ${allowed}m`,
          [{ text: 'Try Again', onPress: () => setIsProcessing(false) }]
        );
        return;
      }

      const payload = {
        latitude: freshLoc.latitude,
        longitude: freshLoc.longitude,
        shift_id: currentUser?.shift?.shift_id,
        site_id: site?.site_id,
        autoCheckOut: true,
      };

      const res = action === 'checkin' ? await checkIn(payload) : await checkOut(payload);
      
      if (res?.status === 'Success') {
        if (action === 'checkin') {
          await AsyncStorage.setItem('check_status', JSON.stringify('checkedIn'));
          await AsyncStorage.setItem('justCheckedIn', String(Date.now()));
        } else {
          await AsyncStorage.removeItem('check_status');
        }
        Alert.alert('Success', res.message, [{ text: 'OK', onPress: () => navigation.navigate('Home', { refreshAttendance: true }) }]);
      } else {
        throw new Error(res?.message || 'Failed to process request');
      }
    } catch (err) {
      Alert.alert('Error', err.message, [{ text: 'OK', onPress: () => setIsProcessing(false) }]);
    }
  }, [isProcessing, siteConfig, routeUserData, action, navigation, currentLocation]);

  const codeScanner = useCodeScanner({
    codeTypes: ['qr', 'ean-13'],
    onCodeScanned: (codes) => {
      if (codes.length > 0 && !isProcessing) {
        processScan(codes[0].value);
      }
    }
  });

  // Display variables
  const displaySiteLat = siteConfig?.latitude ? Number(siteConfig.latitude).toFixed(4) : '-';
  const displaySiteLon = siteConfig?.longitude ? Number(siteConfig.longitude).toFixed(4) : '-';
  const displayDeviceLat = currentLocation?.latitude ? currentLocation.latitude.toFixed(4) : '-';
  const displayDeviceLon = currentLocation?.longitude ? currentLocation.longitude.toFixed(4) : '-';

  if (!device) return <View style={styles.center}><Text style={styles.text}>No Camera Device</Text></View>;
  if (!hasCameraPermission) return <View style={styles.center}><Text style={styles.text}>Requesting Camera Permission...</Text></View>;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />

      <Camera
        style={StyleSheet.absoluteFill}
        device={device}
        isActive={isFocused && appStateVisible === 'active'}
        codeScanner={codeScanner}
        resizeMode="cover"
      />

      <View style={[styles.mask, { height: (SCREEN_HEIGHT - SCAN_AREA_SIZE) / 2 }]} />
      
      <View style={styles.centerRow}>
        <View style={styles.mask} />
        <View style={styles.scannerContainer}>
            <View style={[styles.corner, styles.topLeft]} />
            <View style={[styles.corner, styles.topRight]} />
            <View style={[styles.corner, styles.bottomLeft]} />
            <View style={[styles.corner, styles.bottomRight]} />
        </View>
        <View style={styles.mask} />
      </View>

      <View style={[styles.mask, { height: (SCREEN_HEIGHT - SCAN_AREA_SIZE) / 2 }]} />

      <View style={styles.uiOverlay}>
        <View style={styles.topContent}>
          <Text style={styles.title}>Scan to {action === 'checkin' ? 'Check In' : 'Check Out'}</Text>
          <Text style={styles.subTitle}>{siteName}</Text>
          
          <View style={styles.debugBox}>
             <Text style={styles.debugText}>My Loc: {displayDeviceLat}, {displayDeviceLon}</Text>
             <Text style={styles.debugText}>Site Loc: {displaySiteLat}, {displaySiteLon}</Text>
             {!currentLocation.latitude && (
                <Text style={[styles.debugText, { color: '#FF5252' }]}>Waiting for GPS...</Text>
             )}
          </View>

          {isProcessing && <ActivityIndicator size="large" color="#4CAF50" style={{ marginTop: 20 }} />}
        </View>

        <TouchableOpacity style={styles.cancelBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="close" size={24} color="#fff" />
          <Text style={styles.btnText}>Cancel</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#000' },
  text: { color: '#fff', fontSize: 16 },
  
  // Mask System
  mask: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.6)' },
  centerRow: { flexDirection: 'row', height: SCAN_AREA_SIZE },
  scannerContainer: {
    width: SCAN_AREA_SIZE,
    height: SCAN_AREA_SIZE,
    backgroundColor: 'transparent',
  },

  // Corners
  corner: { position: 'absolute', width: 30, height: 30, borderColor: '#4CAF50', borderWidth: 4 },
  topLeft: { top: 0, left: 0, borderRightWidth: 0, borderBottomWidth: 0 },
  topRight: { top: 0, right: 0, borderLeftWidth: 0, borderBottomWidth: 0 },
  bottomLeft: { bottom: 0, left: 0, borderRightWidth: 0, borderTopWidth: 0 },
  bottomRight: { bottom: 0, right: 0, borderLeftWidth: 0, borderTopWidth: 0 },

  // UI
  uiOverlay: { 
    ...StyleSheet.absoluteFillObject, 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    paddingTop: 60, 
    paddingBottom: 40 
  },
  topContent: { alignItems: 'center' },
  title: { fontSize: 24, fontWeight: 'bold', color: '#fff', textShadowColor: 'black', textShadowRadius: 10 },
  subTitle: { fontSize: 18, color: '#4CAF50', fontWeight: '600', marginTop: 5 },
  debugBox: { marginTop: 15, padding: 8, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 8 },
  debugText: { color: '#ddd', fontSize: 12, textAlign: 'center' },

  cancelBtn: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    backgroundColor: '#FF5252', 
    paddingVertical: 12, 
    paddingHorizontal: 30, 
    borderRadius: 30 
  },
  btnText: { color: '#fff', fontWeight: 'bold', fontSize: 16, marginLeft: 5 }
});

export default QRcodescreen;
