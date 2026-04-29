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
  PermissionsAndroid
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import QRCodeScanner from 'react-native-qrcode-scanner';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { checkIn, checkOut } from '../services/api';  // ✅ use your real API

// ---------------- Helper Functions ----------------
const extractCoordinatesFromURL = (url) => {
  try {
    const urlObj = new URL(url);
    const qParam = urlObj.searchParams.get('q');

    if (qParam) {
      const [lat, lon] = qParam.split(',');
      return { latitude: parseFloat(lat), longitude: parseFloat(lon) };
    }

    const match = url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
    if (match) {
      return { latitude: parseFloat(match[1]), longitude: parseFloat(match[2]) };
    }

    return null;
  } catch {
    return null;
  }
};

const calculateDistance = (lat1, lon1, lat2, lon2) => {
  const R = 6371e3;
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;

  const a = Math.sin(Δφ / 2) ** 2 +
            Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

// ---------------- Component ----------------
const QRcodescreen = () => {
  const navigation = useNavigation();
  const route = useRoute();

  const {
    action = 'checkin',
    siteName = 'Kevells',
    currentLocation = { latitude: 9.9351, longitude: 78.1315 },
    userData
  } = route.params || {};

  const scannerRef = useRef(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [scannedData, setScannedData] = useState(null);
  const [cameraPermissionGranted, setCameraPermissionGranted] = useState(Platform.OS === 'ios');

  // --- Request Camera Permission (Android) ---
  useEffect(() => {
    const requestCameraPermission = async () => {
      if (Platform.OS === 'android') {
        try {
          const granted = await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.CAMERA,
            {
              title: 'Camera Permission',
              message: 'We need camera access to scan QR codes.',
              buttonPositive: 'OK',
            }
          );
          setCameraPermissionGranted(granted === PermissionsAndroid.RESULTS.GRANTED);
        } catch (err) {
          console.warn(err);
          setCameraPermissionGranted(false);
        }
      }
    };
    requestCameraPermission();
  }, []);

  // ---------------- Handle QR Success ----------------
  const onSuccess = useCallback(async (e) => {
    if (isProcessing) return;

    setIsProcessing(true);
    setScannedData(e.data);

    try {
      // Extract coordinates from QR
      let qrCoords = extractCoordinatesFromURL(e.data);
      if (!qrCoords) throw new Error('Invalid QR Code format');

      // Load stored user/site info
      const storedData = await AsyncStorage.getItem('userData');
      const currentUser = storedData ? JSON.parse(storedData) : userData;
      if (!currentUser?.site) {
        Alert.alert('Error', 'Site info missing. Please log in again.');
        navigation.goBack();
        return;
      }

      const siteLat = currentUser.site.latitude;
      const siteLon = currentUser.site.longitude;
      const distance = calculateDistance(qrCoords.latitude, qrCoords.longitude, siteLat, siteLon);
      const isValid = distance <= currentUser.site.geofencingDistance;

      if (!isValid) {
        Alert.alert(
          'Invalid Location',
          `QR location mismatch!\nDistance: ${distance.toFixed(2)}m\nAllowed: ${currentUser.site.geofencingDistance}m`,
          [{ text: 'OK', onPress: () => scannerRef.current?.reactivate() }]
        );
        setIsProcessing(false);
        return;
      }

      // --- Call API ---
      const payload = {
        latitude: currentLocation.latitude,
        longitude: currentLocation.longitude,
        shift_id: currentUser.shift?.shift_id,
        site_id: currentUser.site?.site_id
      };

      const apiResponse = action === 'checkin' ? await checkIn(payload) : await checkOut(payload);

      if (apiResponse?.status === 'Success') {
        if (action === 'checkin') {
           await AsyncStorage.setItem('check_status', JSON.stringify('checkedIn'));
           await AsyncStorage.setItem('justCheckedIn', String(Date.now()));
        } else {
          await AsyncStorage.removeItem('check_status');
        }

        Alert.alert(
          'Success',
          `${apiResponse.message}`,
          [
            {
              text: 'OK',
              onPress: () => navigation.navigate('Home', {
                refreshAttendance: true,
                checkInTimeOverride: apiResponse?.attendance?.checkInTimeIST
              })
            }
          ]
        );
      } else {
        throw new Error(apiResponse?.message || 'API failed');
      }

    } catch (err) {
      Alert.alert('Error', err.message || 'Scan failed');
      scannerRef.current?.reactivate();
    } finally {
      setIsProcessing(false);
    }
  }, [action, currentLocation, userData, navigation, isProcessing]);

  // ---------------- UI ----------------
  if (!cameraPermissionGranted) {
    return (
      <View style={styles.permissionContainer}>
        <Text style={styles.permissionText}>Camera permission required to scan QR codes.</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <QRCodeScanner
        ref={scannerRef}
        onRead={onSuccess}
        showMarker={true}
        reactivate={true}
        reactivateTimeout={3000}
        cameraStyle={styles.cameraStyle}
        markerStyle={styles.markerStyle}
        cameraProps={{ captureAudio: false }}
        topContent={
          <View style={styles.topContent}>
            <Text style={styles.headerText}>Scan QR to {action === 'checkin' ? 'Check In' : 'Check Out'}</Text>
            <Text style={styles.siteText}>Site: {siteName}</Text>
            {isProcessing && (
              <View style={styles.processingContainer}>
                <ActivityIndicator size="small" color="#fff" />
                <Text style={styles.processingText}>Processing...</Text>
              </View>
            )}
          </View>
        }
        bottomContent={
          <View style={styles.bottomContent}>
            <Text style={styles.instructionText}>Position the QR code within the frame</Text>
            <TouchableOpacity style={[styles.actionButton, styles.cancelButton]} onPress={() => navigation.goBack()}>
              <Ionicons name="close-circle" size={18} color="#fff" />
              <Text style={styles.buttonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        }
      />
    </View>
  );
};

// ---------------- Styles ----------------
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  topContent: { alignItems: 'center', padding: 20 },
  headerText: { fontSize: 20, color: '#fff', fontWeight: 'bold' },
  siteText: { fontSize: 14, color: '#4CAF50', marginTop: 4 },
  processingContainer: { flexDirection: 'row', marginTop: 8, alignItems: 'center' },
  processingText: { color: '#fff', marginLeft: 8 },
  instructionText: { color: '#fff', fontSize: 14, marginBottom: 12 },
  bottomContent: { alignItems: 'center', padding: 20 },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FF6B6B',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 6,
  },
  buttonText: { color: '#fff', fontWeight: '600', marginLeft: 6 },
  markerStyle: { borderColor: '#4CAF50', borderWidth: 2, borderRadius: 10 },
  cameraStyle: { height: '65%' },
  permissionContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#000' },
  permissionText: { color: '#fff', fontSize: 16, textAlign: 'center' },
});

export default QRcodescreen;
