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
  Linking // Import Linking for settings deep-link
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { RNCamera } from 'react-native-camera';
import Ionicons from 'react-native-vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Geolocation from '@react-native-community/geolocation'; // 📍 Import Geolocation
import { verifyClockingPoint } from '../services/api'; // Import API function

const QRcodescreen = () => {
  const navigation = useNavigation();
  // FIX APPLIED: Correctly initialize the route object using the hook
  const route = useRoute(); 
  
  // Destructure params from the initialized route object
  const { point, action, geofence, siteName, userData } = route.params || {}; 
  const cameraRef = useRef(null);

  const [isProcessing, setIsProcessing] = useState(false);
  const [hasCameraPermission, setHasCameraPermission] = useState(false);
  const [cameraActive, setCameraActive] = useState(true);
  
  // State for location permission and status
  const [hasLocationPermission, setHasLocationPermission] = useState(false);
  const [locationStatus, setLocationStatus] = useState('Checking Location...');
  
  // --- Permissions and Initialization ---

  // 📸 Request camera permission
  const requestCameraPermission = async () => {
    try {
      if (Platform.OS === 'android') {
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.CAMERA,
          {
            title: 'Camera Permission',
            message: 'This app needs access to your camera to scan QR codes.',
            buttonPositive: 'OK',
          }
        );
        return granted === PermissionsAndroid.RESULTS.GRANTED;
      } else {
        return true;
      }
    } catch (err) {
      console.warn('Camera permission error:', err);
      return false;
    }
  };

  // 📍 Request location permission (Android only, iOS handles via Geolocation.requestAuthorization)
  const requestLocationPermission = async () => {
    if (Platform.OS === 'android') {
        try {
            const granted = await PermissionsAndroid.request(
                PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
                {
                    title: 'Location Permission',
                    message: 'Location is required to verify your check-in/out location.',
                    buttonPositive: 'OK',
                }
            );
            return granted === PermissionsAndroid.RESULTS.GRANTED;
        } catch (err) {
            console.warn('Location permission error:', err);
            return false;
        }
    }
    // For iOS, the Geolocation call itself will handle the prompt
    return true; 
  };
  
  const initializePermissions = async () => {
      // Check Camera Permission
      const camOk = await requestCameraPermission();
      setHasCameraPermission(camOk);
      
      // Check Location Permission
      const locOk = await requestLocationPermission();
      setHasLocationPermission(locOk);
      
      if (!locOk) {
          setLocationStatus('Location access denied.');
      }
  };

  useEffect(() => {
    initializePermissions();
  }, []);

  // --- Location Functions ---
  
  /**
   * 📍 Gets the actual current device location.
   */
  const getCurrentLocation = async () => {
    setLocationStatus('Fetching GPS...');
    
    // Ensure permission is granted before proceeding
    if (!(await requestLocationPermission())) {
        throw new Error('Location permission denied.');
    }
      
    return new Promise((resolve, reject) => {
      Geolocation.getCurrentPosition(
        (position) => {
          const { latitude, longitude, accuracy } = position.coords;
          setLocationStatus('GPS Ready.');
          resolve({ latitude, longitude, accuracy });
        },
        (error) => {
          console.error('Geolocation Error:', error);
          setLocationStatus('GPS Failed.');
          
          if (error.code === 1) { // PERMISSION_DENIED
             Alert.alert(
                'Location Permission Required', 
                'Please enable location access in your device settings.',
                [{ text: 'Open Settings', onPress: () => Linking.openSettings() }, { text: 'Cancel', style: 'cancel' }]
             );
          } else if (error.code === 3) { // TIMEOUT
             Alert.alert('GPS Timeout', 'Could not get location. Try moving outdoors.');
          }
          
          reject(error);
        },
        { 
          enableHighAccuracy: true, 
          timeout: 20000, // Increased timeout for reliability
          maximumAge: 5000 
        }
      );
    });
  };

  // --- Geofence Logic ---
  
  const calculateDistance = (lat1, lon1, lat2, lon2) => {
    const R = 6371e3; // meters
    const φ1 = (lat1 * Math.PI) / 180;
    const φ2 = (lat2 * Math.PI) / 180;
    const Δφ = ((lat2 - lat1) * Math.PI) / 180;
    const Δλ = ((lon2 - lon1) * Math.PI) / 180;

    const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
              Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };
  
  const checkGeofence = (userLocation, geofenceData) => {
    if (!geofenceData) return { isInside: true, distance: 0 }; // Skip if no geofence data provided
    
    const { center, radius } = geofenceData;
    
    const distance = calculateDistance(
        userLocation.latitude, 
        userLocation.longitude, 
        center.latitude, 
        center.longitude
    );
    
    return { isInside: distance <= radius, distance };
  };

  // 📦 Parse QR data
  const parseQRData = (qrData) => {
    if (!qrData) return { rawData: null };
    console.log('📱 Raw QR Data:', qrData);
    if (typeof qrData === 'string' && qrData.includes('|')) {
      const parts = qrData.split('|');
      return {
        employeeId: parts[0]?.trim(),
        pointId: parts[1]?.trim(),
        siteId: parts[2]?.trim(),
        shiftId: parts[3]?.trim(),
        rawData: qrData
      };
    }
    try {
      const jsonData = JSON.parse(qrData);
      return {
        employeeId: jsonData.employeeId || jsonData.employee_id,
        pointId: jsonData.pointId || jsonData.point_id || jsonData.clockingId,
        siteId: jsonData.siteId || jsonData.site_id,
        shiftId: jsonData.shiftId || jsonData.shift_id,
        rawData: qrData,
        parsedJson: jsonData
      };
    } catch (e) {
      return { pointId: qrData.trim(), rawData: qrData };
    }
  };

  // 🔍 Handle QR scan
  const onBarcodeRead = useCallback(async (e) => {
    if (isProcessing || !e?.data) return;

    setCameraActive(false);
    setIsProcessing(true);

    const qrData = parseQRData(e.data);

    try {
      console.log('🎯 QR Code Scanned:', e.data);
      console.log('📋 Parsed QR Data:', qrData);

      // 🧑‍💼 Get user data
      const userDataString = await AsyncStorage.getItem('userData');
      const currentUserData = userDataString ? JSON.parse(userDataString) : null;
      if (!currentUserData) {
        Alert.alert('Error', 'User data not found. Please login again.');
        navigation.goBack();
        return;
      }

      // 📍 Get location (DYNAMICALLY)
      const currentLocation = await getCurrentLocation();
      
      // 🚧 Check Geofence (Only for checkin, using data passed from HomeScreen)
      if (action === 'checkin' && geofence) {
          const { isInside, distance } = checkGeofence(currentLocation, geofence);
          
          if (!isInside) {
              Alert.alert(
                  'Cannot Check In', 
                  `You must be inside the office radius (${geofence.radius}m) to check in.\n\nCurrent distance: ${distance.toFixed(2)}m`
              );
              setIsProcessing(false);
              setCameraActive(true); // Re-enable scan
              return;
          }
      }

      // helper to deduce siteId/pointId from multiple places
      const deduceSiteId = () => {
        return (
          qrData?.siteId ||
          currentUserData?.site?.siteId ||
          point?.siteId ||
          null
        );
      };

      const deducePointId = () => {
        return (
          qrData?.pointId ||
          qrData?.clockingId ||
          point?.clockingId ||
          point?._id ||
          null
        );
      };

      const siteIdToSend = deduceSiteId();
      const pointIdToSend = deducePointId();

      // ✅ Payload (matches your Postman request as closely as possible)
      const payload = {
        employeeId: currentUserData.employeeId || qrData?.employeeId || 'EMP155',
        siteName: currentUserData.site?.siteName || siteName || 'Site A',
        siteId: siteIdToSend, 
        shift_id: currentUserData.shift?.shift_id || qrData?.shiftId || 'SHIFT-1760184318851',
        latitude: currentLocation.latitude,
        longitude: currentLocation.longitude,
        pointName: point?.pointName || qrData?.pointId || 'parking',
        clockingId: pointIdToSend, 
        rawQr: qrData.rawData
      };

      console.log('🚀 Sending verification payload:', JSON.stringify(payload, null, 2));

      if (!payload.siteId || !payload.clockingId) {
        console.error('Missing required IDs for verification. payload:', payload);
        Alert.alert(
          'Missing Data',
          'Required Site ID or Clocking Point ID is missing. Cannot verify.'
        );
        setIsProcessing(false);
        setCameraActive(true);
        return;
      }
      
      // 🌐 Call verification API
      const result = await verifyClockingPoint(payload);
      
      // 🚩 Set flag for HomeScreen to start timer from 0 (if checkin was successful)
      if (result?.message && result.message.toLowerCase().includes('in') && action === 'checkin') {
          await AsyncStorage.setItem('justCheckedIn', String(Date.now()));
      }
      
      console.log('✅ Verification result:', result);

      Alert.alert(
        '✅ Success', 
        result?.message || 'Clocking point verified successfully!',
        [
          { 
            text: 'OK', 
            onPress: () => {
              // Navigate back to HomeScreen to trigger a refresh of attendance status
              navigation.navigate('ClockingListScreen', { refresh: true }); 
            }
          }
        ]
      );

    } catch (error) {
      console.error('❌ Verification error full:', error);
      console.error('❌ Verification error response data:', error?.response?.data || error?.response);
      Alert.alert(
        '❌ Action Failed', 
        (error?.response?.data?.message) || error.message || 'Failed to verify clocking point. Please try again.',
        [
          { 
            text: 'Try Again', 
            onPress: () => {
              setIsProcessing(false);
              setCameraActive(true);
            }
          },
          { 
            text: 'Cancel', 
            style: 'cancel',
            onPress: () => navigation.goBack()
          }
        ]
      );
    }
  }, [isProcessing, navigation, point, action, geofence, getCurrentLocation]);

  // ❌ Cancel handler
  const handleCancel = () => {
    if (isProcessing) {
      Alert.alert('Processing', 'Please wait while we verify the clocking point...');
      return;
    }
    navigation.goBack();
  };

  // 🔄 Reactivate camera
  const reactivateCamera = () => {
    setCameraActive(true);
    setIsProcessing(false);
    setLocationStatus('Checking Location...');
    // Re-run the initialization to try and get permissions/status again
    initializePermissions(); 
  };

  // 🚫 No permission UI
  if (!hasCameraPermission || !hasLocationPermission) {
    return (
      <View style={styles.permissionContainer}>
        <Ionicons name="alert-circle" size={64} color="#FF6B6B" />
        <Text style={styles.permissionTitle}>Permissions Required</Text>
        <Text style={styles.permissionText}>
          This app needs both Camera (to scan) and Location (to verify your position) permissions.
        </Text>
        <TouchableOpacity style={styles.permissionButton} onPress={reactivateCamera}>
          <Text style={styles.permissionButtonText}>Grant Permissions / Try Again</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.cancelButton} onPress={() => navigation.goBack()}>
          <Text style={styles.cancelButtonText}>Cancel</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // 📷 Main camera view
  return (
    <View style={styles.container}>
      {cameraActive ? (
        <RNCamera
          ref={cameraRef}
          style={styles.camera}
          type={RNCamera.Constants.Type.back}
          flashMode={RNCamera.Constants.FlashMode.auto}
          captureAudio={false}
          onBarCodeRead={onBarcodeRead}
          barCodeTypes={[RNCamera.Constants.BarCodeType.qr]}
        >
          <View style={styles.overlay}>
            <View style={styles.topContent}>
              <Text style={styles.headerText}>Verify Clocking Point</Text>
              {point && (
                <>
                  <Text style={styles.pointText}>Point: {point.pointName}</Text>
                  <Text style={styles.siteText}>Site: {point.siteName}</Text>
                </>
              )}
              <Text style={styles.locationStatusText}>{locationStatus}</Text>
              {isProcessing && (
                <View style={styles.processingContainer}>
                  <ActivityIndicator size="small" color="#fff" />
                  <Text style={styles.processingText}>Verifying...</Text>
                </View>
              )}
            </View>

            <View style={styles.scannerFrame}>
              <View style={styles.frameCornerTopLeft} />
              <View style={styles.frameCornerTopRight} />
              <View style={styles.frameCornerBottomLeft} />
              <View style={styles.frameCornerBottomRight} />
            </View>

            <View style={styles.bottomContent}>
              <Text style={styles.instructionText}>Position QR code within the frame</Text>
              <TouchableOpacity 
                style={styles.cancelButton} 
                onPress={handleCancel}
                disabled={isProcessing}
              >
                <Ionicons name="close-circle" size={20} color="#fff" />
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </RNCamera>
      ) : (
        <View style={styles.processingView}>
          <ActivityIndicator size="large" color="#4CAF50" />
          <Text style={styles.processingMessage}>Processing QR Code...</Text>
          <TouchableOpacity style={styles.retryButton} onPress={reactivateCamera}>
            <Text style={styles.retryButtonText}>Scan Again</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  camera: { flex: 1 },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'space-between',
  },
  topContent: {
    alignItems: 'center',
    padding: 20,
    paddingTop: 40,
    backgroundColor: 'rgba(0,0,0,0.7)',
  },
  headerText: { fontSize: 20, color: '#fff', fontWeight: 'bold', marginBottom: 8 },
  pointText: { fontSize: 16, color: '#4CAF50', fontWeight: '600', marginBottom: 4 },
  siteText: { fontSize: 14, color: '#2196F3', fontWeight: '500', marginBottom: 8 },
  locationStatusText: { fontSize: 12, color: '#FFEB3B', marginBottom: 8 }, // New style for location status
  processingContainer: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  processingText: { color: '#fff', marginLeft: 8, fontSize: 14 },
  scannerFrame: {
    width: 250,
    height: 250,
    alignSelf: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  frameCornerTopLeft: {
    position: 'absolute', top: -2, left: -2, width: 40, height: 40,
    borderLeftWidth: 4, borderTopWidth: 4, borderColor: '#4CAF50',
  },
  frameCornerTopRight: {
    position: 'absolute', top: -2, right: -2, width: 40, height: 40,
    borderRightWidth: 4, borderTopWidth: 4, borderColor: '#4CAF50',
  },
  frameCornerBottomLeft: {
    position: 'absolute', bottom: -2, left: -2, width: 40, height: 40,
    borderLeftWidth: 4, borderBottomWidth: 4, borderColor: '#4CAF50',
  },
  frameCornerBottomRight: {
    position: 'absolute', bottom: -2, right: -2, width: 40, height: 40,
    borderRightWidth: 4, borderBottomWidth: 4, borderColor: '#4CAF50',
  },
  bottomContent: { alignItems: 'center', padding: 20, backgroundColor: 'rgba(0,0,0,0.7)' },
  instructionText: { fontSize: 16, color: '#fff', textAlign: 'center', marginBottom: 20 },
  cancelButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FF6B6B',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 8,
  },
  cancelButtonText: { color: '#fff', marginLeft: 8, fontSize: 16, fontWeight: '600' },
  permissionContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20, backgroundColor: '#f5f5f5' },
  permissionTitle: { fontSize: 20, fontWeight: 'bold', color: '#333', marginVertical: 10 },
  permissionText: { fontSize: 16, color: '#666', textAlign: 'center', marginBottom: 30 },
  permissionButton: { backgroundColor: '#4CAF50', paddingHorizontal: 30, paddingVertical: 15, borderRadius: 8, marginBottom: 15 },
  permissionButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  processingView: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#000' },
  processingMessage: { color: '#fff', fontSize: 18, marginTop: 20 },
  retryButton: { backgroundColor: '#4CAF50', paddingHorizontal: 30, paddingVertical: 15, borderRadius: 8, marginTop: 30 },
  retryButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});

export default QRcodescreen;