import React, { useEffect, useRef, useState, useCallback } from 'react';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  FlatList,
  Dimensions,
  Alert,
  Platform,
  PermissionsAndroid,
  Linking,
  AppState,
  ScrollView,
  ActivityIndicator
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import Geolocation from '@react-native-community/geolocation';
import AsyncStorage from '@react-native-async-storage/async-storage';
import moment from 'moment';
import { checkIn, checkOut, fetchAttendanceStatus } from '../services/api';
import MapView, { Marker, Circle, Polyline, Heatmap, PROVIDER_GOOGLE } from 'react-native-maps';
import geofenceService from '../components/BackgroundGeofenceService';

const { width, height } = Dimensions.get('window');

const getGreeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning !!!';
  if (hour < 18) return 'Good Afternoon !!!';
  return 'Good Evening !!!';
};

const DEFAULT_GEOFENCE = {
  center: { latitude: 0, longitude: 0 },
  radius: 100,
};

const DEFAULT_REGION = {
  latitude: 0,
  longitude: 0,
  latitudeDelta: 0.002,
  longitudeDelta: 0.002,
};

// Custom Footprint Marker Component
const FootprintMarker = ({ coordinate, index, totalFootprints }) => {
  const opacity = 0.3 + (index / totalFootprints) * 0.7;
  const size = 8 + (index / totalFootprints) * 12;
  
  return (
    <Marker coordinate={coordinate} anchor={{ x: 0.5, y: 0.5 }}>
      <View style={[
        styles.footprintContainer,
        { 
          width: size,
          height: size,
          opacity: opacity
        }
      ]}>
        <Ionicons 
          name="footsteps" 
          size={size - 4} 
          color={index === totalFootprints - 1 ? "#FF6B35" : "#2E86AB"} 
        />
      </View>
    </Marker>
  );
};

// Direction Arrow Marker Component
const DirectionArrow = ({ coordinate, bearing }) => {
  return (
    <Marker coordinate={coordinate} anchor={{ x: 0.5, y: 0.5 }} rotation={bearing}>
      <View style={styles.directionArrow}>
        <Ionicons name="arrow-up" size={16} color="#FF6B35" />
      </View>
    </Marker>
  );
};

// Live Location Marker Component
const LiveLocationMarker = ({ coordinate, isInsideOffice }) => {
  return (
    <Marker
      coordinate={coordinate}
      anchor={{ x: 0.5, y: 0.5 }}
      tracksViewChanges={false}
    >
      <View style={styles.liveLocationContainer}>
        {/* Pulsing Animation Container */}
        <View style={[
          styles.pulseRing,
          { backgroundColor: isInsideOffice ? 'rgba(76, 175, 80, 0.3)' : 'rgba(33, 150, 243, 0.3)' }
        ]} />
        <View style={[
          styles.pulseRing,
          { 
            backgroundColor: isInsideOffice ? 'rgba(76, 175, 80, 0.5)' : 'rgba(33, 150, 243, 0.5)',
            transform: [{ scale: 0.7 }]
          }
        ]} />
        
        {/* Main Marker */}
        <View style={[
          styles.liveLocationMarker,
          { backgroundColor: isInsideOffice ? '#4CAF50' : '#2196F3' }
        ]}>
          <Ionicons 
            name="person" 
            size={16} 
            color="#FFFFFF" 
          />
        </View>
      </View>
    </Marker>
  );
};

const HomeScreen = ({ navigation }) => {
  const [currentTab, setCurrentTab] = useState('Home');
  const [timer, setTimer] = useState({ hours: 0, minutes: 0, seconds: 0 });
  const [attendanceSummary, setAttendanceSummary] = useState(null);
  const [checkStatus, setCheckStatus] = useState('checkedOut');
  const [workedToday, setWorkedToday] = useState(null);
  const [userName, setUserName] = useState('');
  const [location, setLocation] = useState(DEFAULT_GEOFENCE.center);
  const [geofence, setGeofence] = useState(DEFAULT_GEOFENCE);
  const [path, setPath] = useState([]);
  const [footprints, setFootprints] = useState([]);
  const [directionArrow, setDirectionArrow] = useState(null);
  const [greeting, setGreeting] = useState(getGreeting());
  const [autoMode, setAutoMode] = useState(true);
  const [appState, setAppState] = useState(AppState.currentState);
  const [serviceStatus, setServiceStatus] = useState('Stopped');
  const [mapRegion, setMapRegion] = useState(DEFAULT_REGION);
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [heatmapPoints, setHeatmapPoints] = useState([]);
  const [mapType, setMapType] = useState('standard');
  const [heatmapIntensity, setHeatmapIntensity] = useState(0.7);
  const [heatmapRadius, setHeatmapRadius] = useState(25);
  const [isInsideOffice, setIsInsideOffice] = useState(false);
  const [locationWatchId, setLocationWatchId] = useState(null);
  const [showFootprints, setShowFootprints] = useState(true);
  const [pathStyle, setPathStyle] = useState('both');
  const [isTracking, setIsTracking] = useState(false);
  const [locationAccuracy, setLocationAccuracy] = useState(null);
  const [lastUpdateTime, setLastUpdateTime] = useState(null);
  const [locationSpeed, setLocationSpeed] = useState(0);
  const [totalDistance, setTotalDistance] = useState(0);
  const [isLocationLoading, setIsLocationLoading] = useState(false);

  const mapRef = useRef(null);
  const intervalRef = useRef(null);
  const scrollViewRef = useRef(null);
  const insets = useSafeAreaInsets();
  const lastLocationRef = useRef(null);
  const pathStartTimeRef = useRef(null);
  const totalDistanceRef = useRef(0);

  // 📏 Calculate distance between two coordinates
  const calculateDistance = (lat1, lon1, lat2, lon2) => {
    const R = 6371e3;
    const φ1 = (lat1 * Math.PI) / 180;
    const φ2 = (lat2 * Math.PI) / 180;
    const Δφ = ((lat2 - lat1) * Math.PI) / 180;
    const Δλ = ((lon2 - lon1) * Math.PI) / 180;

    const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
              Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  // 🧭 Calculate bearing between two coordinates
  const calculateBearing = (startLat, startLng, destLat, destLng) => {
    startLat = (startLat * Math.PI) / 180;
    startLng = (startLng * Math.PI) / 180;
    destLat = (destLat * Math.PI) / 180;
    destLng = (destLng * Math.PI) / 180;

    const y = Math.sin(destLng - startLng) * Math.cos(destLat);
    const x = Math.cos(startLat) * Math.sin(destLat) -
              Math.sin(startLat) * Math.cos(destLat) * Math.cos(destLng - startLng);
    const bearing = Math.atan2(y, x);
    return (bearing * 180) / Math.PI;
  };

  // 👣 Add footprint to path and calculate movement metrics
  const addFootprint = useCallback((newLocation, accuracy, speed) => {
    if (!lastLocationRef.current) {
      lastLocationRef.current = newLocation;
      pathStartTimeRef.current = Date.now();
      return;
    }

    const distance = calculateDistance(
      lastLocationRef.current.latitude,
      lastLocationRef.current.longitude,
      newLocation.latitude,
      newLocation.longitude
    );

    // Update total distance
    if (distance > 0) {
      totalDistanceRef.current += distance;
      setTotalDistance(totalDistanceRef.current);
    }

    // Add footprint every 10 meters or when direction changes significantly
    if (distance >= 10) {
      const bearing = calculateBearing(
        lastLocationRef.current.latitude,
        lastLocationRef.current.longitude,
        newLocation.latitude,
        newLocation.longitude
      );

      setFootprints(prev => {
        const newFootprints = [...prev.slice(-49), { 
          ...newLocation, 
          bearing,
          timestamp: Date.now()
        }];
        return newFootprints;
      });

      lastLocationRef.current = newLocation;
    }

    // Update direction arrow
    if (footprints.length > 0) {
      const lastFootprint = footprints[footprints.length - 1];
      const currentBearing = calculateBearing(
        lastFootprint.latitude,
        lastFootprint.longitude,
        newLocation.latitude,
        newLocation.longitude
      );
      setDirectionArrow({
        coordinate: newLocation,
        bearing: currentBearing
      });
    }

    // Update speed
    setLocationSpeed(speed || 0);
  }, [footprints.length]);

  // 📍 Check if user is inside geofence
  const isInsideGeofence = (userLocation, currentGeofence) => {
    if (!currentGeofence?.center || !userLocation) {
      console.log('❌ No geofence center or user location available');
      return false;
    }
    
    const { latitude, longitude } = userLocation;
    const { center, radius } = currentGeofence;

    const distance = calculateDistance(latitude, longitude, center.latitude, center.longitude);
    const inside = distance <= radius;
    
    console.log(`📏 Geofence check - Distance: ${distance.toFixed(2)}m, Radius: ${radius}m, Inside: ${inside}`);
    
    return inside;
  };

  // 🔄 Update location and handle automatic check-in/check-out
  const handleLocationUpdate = useCallback(async (position) => {
    try {
      const { latitude, longitude, accuracy, speed } = position.coords;
      const newLocation = { latitude, longitude };
      
      if (!newLocation || !geofence.center) return;

      console.log('📍 Location updated:', { 
        latitude, 
        longitude, 
        accuracy: accuracy ? `${accuracy.toFixed(1)}m` : 'Unknown',
        speed: speed ? `${(speed * 3.6).toFixed(1)} km/h` : '0 km/h'
      });
      
      // Update current location
      setLocation(newLocation);
      setLocationAccuracy(accuracy);
      setLastUpdateTime(new Date().toLocaleTimeString());
      
      // Update path (keep last 100 points for performance)
      setPath(prevPath => {
        const newPath = [...prevPath.slice(-99), newLocation];
        return newPath;
      });

      // Add footprint marker
      if (showFootprints) {
        addFootprint(newLocation, accuracy, speed);
      }
      
      // Update map region to follow user
      if (isTracking) {
        const newRegion = {
          latitude: newLocation.latitude,
          longitude: newLocation.longitude,
          latitudeDelta: 0.002,
          longitudeDelta: 0.002,
        };
        setMapRegion(newRegion);
        
        // Smoothly animate map to new location
        if (mapRef.current) {
          mapRef.current.animateToRegion(newRegion, 1000);
        }
      }

      // Check if inside geofence
      const inside = isInsideGeofence(newLocation, geofence);
      setIsInsideOffice(inside);

      // Handle automatic check-in/check-out based on location
      if (autoMode) {
        await handleAutomaticAttendance(inside, newLocation);
      }

      // Update heatmap points
      const newHeatmapPoints = generateHeatmapPoints([...path.slice(-99), newLocation]);
      setHeatmapPoints(newHeatmapPoints);

      setIsLocationLoading(false);
    } catch (error) {
      console.error('❌ Error in handleLocationUpdate:', error);
      setIsLocationLoading(false);
    }
  }, [autoMode, geofence, path, showFootprints, addFootprint, isTracking]);

  // 🎯 Start Enhanced Live Location Tracking
  // 🎯 Start Enhanced Live Location Tracking - FIXED VERSION
// 🎯 Debug Location Tracking - FIXED VERSION
const startLiveLocationTracking = useCallback(() => {
  console.log('🎯 DEBUG: Starting live location tracking...');
  console.log('🎯 DEBUG: Current watchId:', locationWatchId);
  console.log('🎯 DEBUG: Current tracking state:', isTracking);
  
  // Clear any existing watch first
  if (locationWatchId) {
    console.log('🎯 DEBUG: Clearing existing watch:', locationWatchId);
    Geolocation.clearWatch(locationWatchId);
    setLocationWatchId(null);
  }

  setIsTracking(true);
  setIsLocationLoading(true);
  
  console.log('🎯 DEBUG: Getting initial position...');
  
  // Test with simpler configuration first
  const locationOptions = {
    enableHighAccuracy: true,
    timeout: 10000,
    maximumAge: 0
  };

  const watchOptions = {
    enableHighAccuracy: true,
    distanceFilter: 10, // meters
    interval: 5000,     // 5 seconds
    fastestInterval: 3000,
    timeout: 10000
  };

  console.log('🎯 DEBUG: Location options:', locationOptions);
  console.log('🎯 DEBUG: Watch options:', watchOptions);

  // First get current position to test basic functionality
  Geolocation.getCurrentPosition(
    (position) => {
      console.log('🎯 DEBUG: getCurrentPosition SUCCESS - Coordinates:', {
        lat: position.coords.latitude,
        lng: position.coords.longitude,
        accuracy: position.coords.accuracy,
        timestamp: new Date(position.timestamp).toLocaleTimeString()
      });
      
      // Update location state
      const newLocation = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude
      };
      setLocation(newLocation);
      setLocationAccuracy(position.coords.accuracy);
      setLastUpdateTime(new Date().toLocaleTimeString());
      
      // Now start watchPosition
      console.log('🎯 DEBUG: Starting watchPosition...');
      
      try {
        const watchId = Geolocation.watchPosition(
          (position) => {
            console.log('🎯🎯🎯 WATCH POSITION WORKING! Update received:', {
              lat: position.coords.latitude,
              lng: position.coords.longitude,
              accuracy: position.coords.accuracy,
              speed: position.coords.speed,
              timestamp: new Date(position.timestamp).toLocaleTimeString(),
              currentTime: new Date().toLocaleTimeString()
            });
            
            // Update location
            const updatedLocation = {
              latitude: position.coords.latitude,
              longitude: position.coords.longitude
            };
            setLocation(updatedLocation);
            setLocationAccuracy(position.coords.accuracy);
            setLocationSpeed(position.coords.speed || 0);
            setLastUpdateTime(new Date().toLocaleTimeString());
            
            // Update path
            setPath(prev => [...prev.slice(-99), updatedLocation]);
            
            // Check geofence
            const inside = isInsideGeofence(updatedLocation, geofence);
            setIsInsideOffice(inside);
            console.log('🎯 DEBUG: Inside geofence:', inside);
            
            setIsLocationLoading(false);
          },
          (error) => {
            console.error('🎯❌ WATCH POSITION ERROR:', {
              code: error.code,
              message: error.message,
              details: {
                1: 'PERMISSION_DENIED',
                2: 'POSITION_UNAVAILABLE', 
                3: 'TIMEOUT'
              }[error.code]
            });
            setIsLocationLoading(false);
          },
          watchOptions
        );
        
        console.log('🎯✅ watchPosition started with ID:', watchId);
        setLocationWatchId(watchId);
        
      } catch (error) {
        console.error('🎯❌ Failed to start watchPosition:', error);
        setIsTracking(false);
        setIsLocationLoading(false);
      }
    },
    (error) => {
      console.error('🎯❌ getCurrentPosition FAILED:', {
        code: error.code,
        message: error.message,
        details: {
          1: 'PERMISSION_DENIED - Check app permissions',
          2: 'POSITION_UNAVAILABLE - Check GPS/location services',
          3: 'TIMEOUT - Location request timed out'
        }[error.code]
      });
      setIsTracking(false);
      setIsLocationLoading(false);
    },
    locationOptions
  );
}, [locationWatchId, isTracking, geofence]);

// 🛑 Stop Live Location Tracking
const stopLiveLocationTracking = useCallback(() => {
  console.log('🎯 DEBUG: Stopping location tracking...');
  console.log('🎯 DEBUG: Current watchId to clear:', locationWatchId);
  
  if (locationWatchId) {
    Geolocation.clearWatch(locationWatchId);
    setLocationWatchId(null);
    console.log('🎯✅ Watch cleared');
  }
  
  setIsTracking(false);
  setIsLocationLoading(false);
  console.log('🎯✅ Tracking stopped');
}, [locationWatchId]);

// 🛑 Stop Live Location Tracking - FIXED VERSION
// const stopLiveLocationTracking = useCallback(() => {
//   console.log('🛑 Stopping live location tracking...');
//   console.log('🛑 Current watch ID:', locationWatchId);
  
//   if (locationWatchId) {
//     Geolocation.clearWatch(locationWatchId);
//     setLocationWatchId(null);
//     console.log('✅ Location watch cleared');
//   } else {
//     console.log('ℹ️ No active watch to clear');
//   }
  
//   setIsTracking(false);
//   setIsLocationLoading(false);
//   console.log('🛑 Live location tracking stopped');
// }, [locationWatchId]);

  // 🔄 Toggle Location Tracking
  const toggleLocationTracking = useCallback(() => {
    console.log('🔄 Toggling location tracking, current state:', isTracking);
    if (isTracking) {
      stopLiveLocationTracking();
    } else {
      startLiveLocationTracking();
    }
  }, [isTracking, startLiveLocationTracking, stopLiveLocationTracking]);

  // 🚀 Immediate Location Test
const testLocationImmediately = useCallback(() => {
  console.log('🚀 IMMEDIATE TEST: Testing location after status change');
  
  // Test basic getCurrentPosition first
  Geolocation.getCurrentPosition(
    (position) => {
      console.log('🚀✅ IMMEDIATE TEST SUCCESS - Basic location works:', {
        lat: position.coords.latitude,
        lng: position.coords.longitude
      });
      
      // If basic location works, start tracking
      console.log('🚀 Starting tracking after immediate test success');
      startLiveLocationTracking();
    },
    (error) => {
      console.error('🚀❌ IMMEDIATE TEST FAILED - Basic location broken:', error);
      Alert.alert(
        'Location Error', 
        'Cannot access your location. Please check:\n\n1. Location permissions\n2. GPS/Location services\n3. Internet connection'
      );
    },
    { enableHighAccuracy: true, timeout: 10000 }
  );
}, [startLiveLocationTracking]);

  // 🎯 Center Map on User Location
  const centerMapOnUser = useCallback(() => {
    if (mapRef.current && location) {
      const region = {
        ...location,
        latitudeDelta: 0.002,
        longitudeDelta: 0.002,
      };
      mapRef.current.animateToRegion(region, 1000);
      console.log('🎯 Map centered on user location');
    } else {
      console.log('❌ Cannot center map: No location or map reference');
    }
  }, [location]);

  // 📍 Get Current Location with Loading State
  const getCurrentLocation = useCallback(() => {
    return new Promise((resolve, reject) => {
      setIsLocationLoading(true);
      console.log('📍 Requesting current location...');
      
      Geolocation.getCurrentPosition(
        (position) => {
          const { latitude, longitude, accuracy } = position.coords;
          console.log('📍 Current location fetched:', { latitude, longitude, accuracy });
          setIsLocationLoading(false);
          resolve({ latitude, longitude, accuracy });
        },
        (error) => {
          setIsLocationLoading(false);
          let errorMessage = 'Location unavailable';
          switch (error.code) {
            case error.PERMISSION_DENIED:
              errorMessage = 'Location permission denied';
              break;
            case error.POSITION_UNAVAILABLE:
              errorMessage = 'Location unavailable - check GPS and try again';
              break;
            case error.TIMEOUT:
              errorMessage = 'Location request timeout';
              break;
          }
          console.error('❌ Location error:', errorMessage);
          reject(new Error(errorMessage));
        },
        { 
          enableHighAccuracy: true, 
          timeout: 15000, 
          maximumAge: 10000
        }
      );
    });
  }, []);

  // 🤖 Handle automatic check-in/check-out
  const handleAutomaticAttendance = async (insideGeofence, currentLocation) => {
    try {
      const currentStatus = await getCurrentStatusFromStorage();
      console.log(`🤖 Auto attendance check - Inside: ${insideGeofence}, Status: ${currentStatus}`);
      
      if (insideGeofence && currentStatus === 'checkedOut') {
        console.log('🤖 Auto check-in triggered - Inside geofence');
        await performAutoCheckIn(currentLocation);
      } else if (!insideGeofence && currentStatus === 'checkedIn') {
        console.log('🤖 Auto check-out triggered - Outside geofence');
        await performAutoCheckOut(currentLocation);
      }
    } catch (error) {
      console.error('❌ Automatic attendance error:', error);
    }
  };

  // ✅ Perform automatic check-in
  const performAutoCheckIn = async (currentLocation) => {
    try {
      const userDataString = await AsyncStorage.getItem('userData');
      const userData = userDataString ? JSON.parse(userDataString) : null;

      if (!userData?.shiftId || !userData?.siteId) {
        console.error('❌ User data incomplete for auto check-in');
        return;
      }

      console.log("🤖 Auto check-in with parameters:", {
        latitude: currentLocation.latitude,
        longitude: currentLocation.longitude,
        shift_id: userData.shiftId,
        site_id: userData.siteId
      });

      const response = await checkIn({
        latitude: currentLocation.latitude,
        longitude: currentLocation.longitude,
        shift_id: userData.shiftId,
        site_id: userData.siteId
      });

      console.log('📡 Check-in API response:', response);

      if (response.status === "Already Checked-In") {
        console.log('✅ Already checked in today');
        setCheckStatus("checkedIn");
        await AsyncStorage.setItem('check_status', JSON.stringify("checkedIn"));
        startTimer();
      } else {
        setCheckStatus("checkedIn");
        await AsyncStorage.setItem('check_status', JSON.stringify("checkedIn"));
        startTimer();
        fetchData();
        console.log("✅ Auto Check-in successful");
        
        Alert.alert("Auto Check-in", "You have been automatically checked in!");
      }
    } catch (error) {
      console.error("❌ Auto check-in failed:", error.message);
      // Alert.alert("Auto Check-in Failed", error.message);
    }
  };

  // 🔴 Perform automatic check-out
  const performAutoCheckOut = async (currentLocation) => {
    try {
      const userDataString = await AsyncStorage.getItem('userData');
      const userData = userDataString ? JSON.parse(userDataString) : null;

      if (!userData?.shiftId || !userData?.siteId) {
        console.error('❌ User data incomplete for auto check-out');
        return;
      }

      console.log("🤖 Auto check-out with parameters:", {
        latitude: currentLocation.latitude,
        longitude: currentLocation.longitude,
        shift_id: userData.shiftId,
        site_id: userData.siteId
      });

      const response = await checkOut({
        latitude: currentLocation.latitude,
        longitude: currentLocation.longitude,
        shift_id: userData.shiftId,
        site_id: userData.siteId
      });

      console.log('📡 Check-out API response:', response);

      if (response.status === "Already Checked-Out") {
        console.log('✅ Already checked out today');
        setCheckStatus("checkedOut");
        await AsyncStorage.setItem('check_status', JSON.stringify("checkedOut"));
        stopTimer();
      } else {
        stopTimer();
        setCheckStatus("checkedOut");
        await AsyncStorage.setItem('check_status', JSON.stringify("checkedOut"));
        setWorkedToday(response.totalWorkingHours);
        fetchData();
        console.log("✅ Auto Check-out successful");
        
        Alert.alert("Auto Check-out", "You have been automatically checked out!");
      }
    } catch (error) {
      console.error("❌ Auto check-out failed:", error.message);
      Alert.alert("Auto Check-out Failed", error.message);
    }
  };

  // 🔥 Generate heatmap points from path data
  const generateHeatmapPoints = useCallback((pathData) => {
    if (!pathData || pathData.length === 0) return [];

    const points = pathData.map((point, index) => ({
      latitude: point.latitude,
      longitude: point.longitude,
      weight: Math.min(1.0, 0.3 + (index / pathData.length) * 0.7),
    }));

    return points;
  }, []);

  // 🔥 Load historical heatmap data from storage
  const loadHistoricalHeatmapData = async () => {
    try {
      const storedHeatmap = await AsyncStorage.getItem('heatmap_data');
      if (storedHeatmap) {
        const historicalData = JSON.parse(storedHeatmap);
        setHeatmapPoints(prev => [...historicalData, ...prev]);
      }
    } catch (error) {
      console.error('Error loading historical heatmap data:', error);
    }
  };

  // 🔥 Save current heatmap data
  const saveHeatmapData = async (points) => {
    try {
      const pointsToSave = points.slice(-1000);
      await AsyncStorage.setItem('heatmap_data', JSON.stringify(pointsToSave));
    } catch (error) {
      console.error('Error saving heatmap data:', error);
    }
  };

  // 📍 Permission Handling
// 📍 Permission Handling - IMPROVED VERSION
const requestLocationPermission = async () => {
  console.log('🔐 Requesting location permissions...');
  
  if (Platform.OS === 'android') {
    try {
      const granted = await PermissionsAndroid.requestMultiple([
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
      ]);

      console.log('🔐 Permission results:', granted);

      if (Platform.Version >= 29) {
        const backgroundGranted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.ACCESS_BACKGROUND_LOCATION,
          {
            title: 'Background Location Permission',
            message: 'We need access to your location in the background for automatic attendance tracking.',
            buttonNeutral: 'Ask Me Later',
            buttonNegative: 'Cancel',
            buttonPositive: 'OK',
          }
        );
        console.log('🔐 Background location permission:', backgroundGranted);
      }

      const fineLocationGranted = granted['android.permission.ACCESS_FINE_LOCATION'] === PermissionsAndroid.RESULTS.GRANTED;
      const coarseLocationGranted = granted['android.permission.ACCESS_COARSE_LOCATION'] === PermissionsAndroid.RESULTS.GRANTED;
      
      console.log('🔐 Location permissions - Fine:', fineLocationGranted, 'Coarse:', coarseLocationGranted);
      
      if (!fineLocationGranted && !coarseLocationGranted) {
        Alert.alert(
          'Location Permission Required',
          'This app needs location permission to track your attendance automatically. Please enable location permissions in settings.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Open Settings', onPress: () => Linking.openSettings() }
          ]
        );
      }
      
      return fineLocationGranted || coarseLocationGranted;
    } catch (err) {
      console.warn('❌ Permission error:', err);
      return false;
    }
  } else {
    // iOS - always return true as permissions are handled differently
    console.log('🔐 iOS - Assuming location permission granted');
    return true;
  }
};

  // ⏱️ Timer Functions
  const startTimer = async (elapsed = 0) => {
    console.log('⏱️ Starting timer, elapsed:', elapsed);
    
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
    }

    let totalSeconds = elapsed;
    
    if (elapsed === 0) {
      await AsyncStorage.setItem('timerStart', JSON.stringify(Date.now()));
    }

    intervalRef.current = setInterval(() => {
      totalSeconds++;
      const hours = Math.floor(totalSeconds / 3600);
      const minutes = Math.floor((totalSeconds % 3600) / 60);
      const seconds = totalSeconds % 60;
      setTimer({ hours, minutes, seconds });
    }, 1000);
  };

  const stopTimer = async () => {
    console.log('⏱️ Stopping timer');
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    setTimer({ hours: 0, minutes: 0, seconds: 0 });
    await AsyncStorage.removeItem('timerStart');
  };

  // 🔄 Get current status from storage
  const getCurrentStatusFromStorage = async () => {
    try {
      const savedStatus = await AsyncStorage.getItem('check_status');
      const status = savedStatus ? JSON.parse(savedStatus) : 'checkedOut';
      console.log('📊 Current status from storage:', status);
      return status;
    } catch (error) {
      console.error('Error getting status from storage:', error);
      return 'checkedOut';
    }
  };

  // 🔄 Sync UI with stored status
  const syncUIWithStoredStatus = async () => {
    try {
      const storedStatus = await getCurrentStatusFromStorage();
      console.log('🔄 Syncing UI with stored status:', storedStatus);
      
      setCheckStatus(storedStatus);
      
      if (storedStatus === 'checkedIn') {
        const timerStart = await AsyncStorage.getItem('timerStart');
        if (timerStart) {
          const elapsed = Math.floor((Date.now() - JSON.parse(timerStart)) / 1000);
          console.log('⏱️ Restoring timer with elapsed:', elapsed);
          startTimer(elapsed);
        } else {
          console.warn('⚠️ Inconsistent state: checkedIn but no timer, resetting to checkedOut');
          setCheckStatus('checkedOut');
          await AsyncStorage.setItem('check_status', JSON.stringify('checkedOut'));
          stopTimer();
        }
      } else {
        stopTimer();
      }
    } catch (error) {
      console.error('Error syncing UI with stored status:', error);
    }
  };

  // 🔄 Enhanced status change handler
// 🔄 Enhanced status change handler - WITH IMMEDIATE TESTING
const handleStatusChange = useCallback((newStatus) => {
  console.log('🔄 Status change received from service:', newStatus);
  setCheckStatus(newStatus);
  
  if (newStatus === 'checkedIn') {
    const restoreTimerFromStorage = async () => {
      try {
        const timerStart = await AsyncStorage.getItem('timerStart');
        if (timerStart) {
          const elapsed = Math.floor((Date.now() - JSON.parse(timerStart)) / 1000);
          startTimer(elapsed);
        } else {
          startTimer(0);
        }
      } catch (error) {
        console.error('Error restoring timer on status change:', error);
        startTimer(0);
      }
    };
    restoreTimerFromStorage();
    
    console.log('✅ Checked in - Testing location immediately...');
    
    // TEST LOCATION IMMEDIATELY AFTER CHECK-IN
    setTimeout(() => {
      testLocationImmediately();
    }, 1000);
    
  } else if (newStatus === 'checkedOut') {
    stopTimer();
    fetchData();
    console.log('🛑 Checked out - Live location tracking continues');
  }
}, [testLocationImmediately]);

  // 🔘 Manual Check-In
  const handleCheckIn = async () => {
    console.log("🔘 Manual Check-in pressed");
    try {
      if (!geofence?.center) {
        Alert.alert("Location Error", "Geofence not loaded yet. Please wait.");
        return;
      }

      const coords = await getCurrentLocation();

      if (!isInsideGeofence(coords, geofence)) {
        Alert.alert(
          "Location Error", 
          `You must be inside the office geofence to check in.\n\nYour location: ${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}\nOffice location: ${geofence.center.latitude.toFixed(6)}, ${geofence.center.longitude.toFixed(6)}`
        );
        return;
      }

      const userDataString = await AsyncStorage.getItem('userData');
      const userData = userDataString ? JSON.parse(userDataString) : null;

      if (!userData?.shiftId || !userData?.siteId) {
        Alert.alert("Error", "User data incomplete. Please restart the app.");
        return;
      }

      console.log("📤 Sending manual check-in with parameters:", {
        latitude: coords.latitude,
        longitude: coords.longitude,
        shift_id: userData.shiftId,
        site_id: userData.siteId
      });

      const response = await checkIn({
        latitude: coords.latitude,
        longitude: coords.longitude,
        shift_id: userData.shiftId,
        site_id: userData.siteId
      });

      console.log('📡 Check-in API response:', response);

      if (response.status === "Already Checked-In") {
        Alert.alert("Already Checked In", "You have already checked in today.");
        setCheckStatus("checkedIn");
        await AsyncStorage.setItem('check_status', JSON.stringify("checkedIn"));
        syncUIWithStoredStatus();
        return;
      }

      setCheckStatus("checkedIn");
      await AsyncStorage.setItem('check_status', JSON.stringify("checkedIn"));
      startTimer();
      fetchData();
      
      console.log("✅ Manual Check-in successful");
      Alert.alert("Success", "Check-in completed successfully!");
    } catch (error) {
      const errorMessage = error.response?.data?.message || error.message;
      console.log("❌ Check-in failed: " + errorMessage);
      Alert.alert("Check-in Failed", errorMessage);
    }
  };

  // 🔴 Manual Check-Out
  const handleCheckout = async () => {
    console.log("🔴 Manual Check-out pressed");
    try {
      if (!geofence?.center) {
        Alert.alert("Location Error", "Geofence not loaded yet. Please wait.");
        return;
      }

      const coords = await getCurrentLocation();

      if (!isInsideGeofence(coords, geofence)) {
        Alert.alert(
          "Location Error", 
          `You must return to the office geofence to check out.\n\nYour location: ${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}\nOffice location: ${geofence.center.latitude.toFixed(6)}, ${geofence.center.longitude.toFixed(6)}`
        );
        return;
      }

      const userDataString = await AsyncStorage.getItem('userData');
      const userData = userDataString ? JSON.parse(userDataString) : null;

      if (!userData?.shiftId || !userData?.siteId) {
        Alert.alert("Error", "User data incomplete. Please restart the app.");
        return;
      }

      console.log("📤 Sending manual check-out with parameters:", {
        latitude: coords.latitude,
        longitude: coords.longitude,
        shift_id: userData.shiftId,
        site_id: userData.siteId
      });

      const response = await checkOut({
        latitude: coords.latitude,
        longitude: coords.longitude,
        shift_id: userData.shiftId,
        site_id: userData.siteId
      });

      console.log('📡 Check-out API response:', response);

      if (response.status === "Already Checked-Out") {
        setCheckStatus("checkedOut");
        await AsyncStorage.setItem('check_status', JSON.stringify("checkedOut"));
        syncUIWithStoredStatus();
        Alert.alert("Already Checked Out", "You have already checked out today.");
      } else {
        stopTimer();
        setCheckStatus("checkedOut");
        await AsyncStorage.setItem('check_status', JSON.stringify("checkedOut"));
        setWorkedToday(response.totalWorkingHours);
        fetchData();
        
        console.log('✅ Manual check-out completed');
        Alert.alert("Success", "Check-out completed successfully!");
      }
    } catch (error) {
      const errorMessage = error.response?.data?.message || error.message;
      console.log("❌ Check-out failed: " + errorMessage);
      Alert.alert("Check-out Failed", errorMessage);
    }
  };

  // 📊 Fetch Attendance Data
  const fetchData = async () => {
    try {
      const userData = await AsyncStorage.getItem('userData');
      if (!userData) return;
      
      const user = JSON.parse(userData);
      const response = await fetchAttendanceStatus(user._id);

      if (response?.workingHistory?.length) {
        response.workingHistory.sort((a, b) => {
          return moment(b.date, "DD MMM").toDate() - moment(a.date, "DD MMM").toDate();
        });
      }

      setAttendanceSummary(response);

      const today = moment().format("DD MMM");
      const todayRecord = response.todayRecord?.date?.startsWith(today)
        ? response.todayRecord
        : null;

      if (todayRecord) {
        if (todayRecord.checkInTime && !todayRecord.checkOutTime) {
          const checkInTime = new Date(todayRecord.checkInTime);
          const now = new Date();
          const elapsed = Math.floor((now - checkInTime) / 1000);
          startTimer(elapsed);
        } else if (todayRecord.checkInTime && todayRecord.checkOutTime) {
          setWorkedToday(todayRecord.workingHours);
        }
      }
    } catch (error) {
      console.error("❌ Error fetching attendance data:", error);
    }
  };

  const toggleAttendance = () => {
    console.log('🔄 Toggling attendance, current status:', checkStatus);
    if (checkStatus === 'checkedIn') {
      handleCheckout();
    } else {
      handleCheckIn();
    }
  };

  // Toggle Auto Mode
  const toggleAutoMode = useCallback(() => {
    const newAutoMode = !autoMode;
    console.log(`🔄 Toggling auto mode from ${autoMode} to ${newAutoMode}`);
    
    setAutoMode(newAutoMode);
    geofenceService.setAutoMode(newAutoMode);
    setServiceStatus(newAutoMode ? 'Running' : 'Stopped');
    
    if (newAutoMode) {
      console.log('🚀 Auto mode enabled, starting tracking...');
      startLiveLocationTracking();
    } else {
      console.log('🛑 Auto mode disabled, stopping tracking...');
      stopLiveLocationTracking();
    }
  }, [autoMode, startLiveLocationTracking, stopLiveLocationTracking]);

  // 🔥 Toggle Heatmap View
  const toggleHeatmap = () => {
    setShowHeatmap(!showHeatmap);
  };

  // 🔥 Toggle Map Type
  const toggleMapType = () => {
    setMapType(prev => prev === 'standard' ? 'hybrid' : 'standard');
  };

  // 🔥 Adjust Heatmap Intensity
  const adjustHeatmapIntensity = (increase = true) => {
    setHeatmapIntensity(prev => {
      const newIntensity = increase ? prev + 0.1 : prev - 0.1;
      return Math.min(1, Math.max(0.3, newIntensity));
    });
  };

  // 🔥 Adjust Heatmap Radius
  const adjustHeatmapRadius = (increase = true) => {
    setHeatmapRadius(prev => {
      const newRadius = increase ? prev + 5 : prev - 5;
      return Math.min(50, Math.max(10, newRadius));
    });
  };

  // 👣 Toggle Footprints Visibility
  const toggleFootprints = () => {
    setShowFootprints(!showFootprints);
  };

  // 🛤️ Change Path Style
  const changePathStyle = () => {
    const styles = ['footprints', 'line', 'both'];
    const currentIndex = styles.indexOf(pathStyle);
    const nextIndex = (currentIndex + 1) % styles.length;
    setPathStyle(styles[nextIndex]);
  };

  // 🧹 Clear Path and Footprints
  const clearPath = () => {
    setPath([]);
    setFootprints([]);
    setDirectionArrow(null);
    lastLocationRef.current = null;
    totalDistanceRef.current = 0;
    setTotalDistance(0);
    Alert.alert('Path Cleared', 'All movement history has been cleared.');
  };

  // 🔄 Initialize Services and Location Tracking
 // 🔄 Initialize Services and Location Tracking - IMPROVED VERSION
 // 🧪 Test Location Services
const testLocationServices = useCallback(async () => {
  console.log('🧪 Testing location services...');
  
  try {
    // Test getCurrentPosition first
    console.log('🧪 Testing getCurrentPosition...');
    
    Geolocation.getCurrentPosition(
      (position) => {
        console.log('🧪✅ getCurrentPosition SUCCESS:', {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
          timestamp: new Date(position.timestamp).toLocaleTimeString()
        });
        
        // If getCurrentPosition works, try watchPosition
        console.log('🧪 Testing watchPosition...');
        const testWatchId = Geolocation.watchPosition(
          (watchPosition) => {
            console.log('🧪✅ watchPosition SUCCESS:', {
              latitude: watchPosition.coords.latitude,
              longitude: watchPosition.coords.longitude,
              accuracy: watchPosition.coords.accuracy,
              timestamp: new Date(watchPosition.timestamp).toLocaleTimeString()
            });
            
            // Clear the test watch after first success
            Geolocation.clearWatch(testWatchId);
            console.log('🧪 Test watch cleared');
          },
          (error) => {
            console.error('🧪❌ watchPosition FAILED:', error);
          },
          { 
            enableHighAccuracy: true,
            distanceFilter: 1,
            interval: 5000,
            timeout: 10000
          }
        );
      },
      (error) => {
        console.error('🧪❌ getCurrentPosition FAILED:', error);
      },
      { 
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0
      }
    );
  } catch (error) {
    console.error('🧪❌ Location test error:', error);
  }
}, []);
useEffect(() => {
  const initializeServices = async () => {
    try {
      console.log('🔄 Initializing services in HomeScreen...');
      
      // Test location services first
      await testLocationServices();
      
      const hasPermission = await requestLocationPermission();
      
      if (!hasPermission) {
        console.log('❌ Location permission not granted');
        Alert.alert(
          "Permission Required",
          "Location permission is required for attendance tracking. Please enable location permissions in app settings.",
          [
            { text: "Cancel", style: "cancel" },
            { text: "Open Settings", onPress: () => Linking.openSettings() }
          ]
        );
        return;
      }

      console.log('✅ Location permission granted');

      // Set up status change callback
      geofenceService.setStatusChangeCallback(handleStatusChange);

      // Check service status
      const serviceStatus = geofenceService.getServiceStatus();
      console.log('🔧 Current service status on HomeScreen:', serviceStatus);
      
      setAutoMode(serviceStatus.autoMode);
      
      if (serviceStatus.autoMode && !serviceStatus.isRunning) {
        console.log('🚀 Auto mode enabled but service not running, starting now...');
        await geofenceService.startBackgroundService();
        setServiceStatus('Running');
      } else if (serviceStatus.isRunning) {
        setServiceStatus('Running');
      } else {
        setServiceStatus('Stopped');
      }

      // Load historical heatmap data
      await loadHistoricalHeatmapData();

      // Sync UI with stored status
      await syncUIWithStoredStatus();

      // Start live location tracking if auto mode is enabled
      if (autoMode) {
        console.log('🚀 Auto mode enabled, starting live tracking...');
        startLiveLocationTracking();
      } else {
        console.log('ℹ️ Auto mode disabled, not starting tracking');
      }

      // Get initial location regardless of auto mode
      try {
        console.log('📍 Getting initial location...');
        const initialLocation = await getCurrentLocation();
        console.log('📍 Initial location received:', initialLocation);
        handleLocationUpdate({
          coords: {
            latitude: initialLocation.latitude,
            longitude: initialLocation.longitude,
            accuracy: initialLocation.accuracy,
            speed: 0
          }
        });
      } catch (error) {
        console.error('❌ Failed to get initial location:', error);
      }

    } catch (error) {
      console.error("❌ Failed to initialize services:", error);
    }
  };

  initializeServices();

  return () => {
    console.log('🛑 Component unmounting - stopping foreground tracking');
    stopLiveLocationTracking();
  };
}, [autoMode, handleStatusChange, testLocationServices]);

  // 👤 Fetch User Data and Geofence
  useEffect(() => {
    const fetchUserData = async () => {
      try {
        const userData = await AsyncStorage.getItem("userData");
        if (userData) {
          const user = JSON.parse(userData);
          setUserName(user.name);

          // Use dynamic coordinates from user data
          if (user.lat && user.long) {
            const userGeofence = {
              center: { latitude: user.lat, longitude: user.long },
              radius: user.radius || 100,
            };
            
            setGeofence(userGeofence);
            setLocation({ latitude: user.lat, longitude: user.long });
            setPath([{ latitude: user.lat, longitude: user.long }]);
            
            // Update map region to office location
            const newRegion = {
              latitude: user.lat,
              longitude: user.long,
              latitudeDelta: 0.002,
              longitudeDelta: 0.002,
            };
            setMapRegion(newRegion);
            
            await AsyncStorage.setItem('geofence_data', JSON.stringify(userGeofence));
            console.log('✅ Geofence data loaded from user profile:', userGeofence);
          } else {
            console.log('⚠️ No coordinates found in user data, using defaults');
          }
        }
      } catch (e) {
        console.error("❌ Failed to load user data", e);
      }
    };

    fetchUserData();
  }, []);

  // 📊 Fetch Initial Data
  useEffect(() => {
    fetchData();
  }, []);

  // 🔄 Save heatmap data when points change
  useEffect(() => {
    if (heatmapPoints.length > 0) {
      saveHeatmapData(heatmapPoints);
    }
  }, [heatmapPoints]);

  // 🔄 Enhanced App State Handling
  useEffect(() => {
    const handleAppStateChange = (nextAppState) => {
      console.log('📱 App state changed:', nextAppState);
      
      if (appState.match(/inactive|background/) && nextAppState === 'active') {
        // App came to foreground, refresh all data
        console.log('🔄 App came to foreground, syncing states...');
        syncUIWithStoredStatus();
        fetchData();
        
        // Restart location tracking if auto mode enabled
        if (autoMode && !isTracking) {
          console.log('🔄 Restarting foreground tracking');
          startLiveLocationTracking();
        }
      } else if (nextAppState === 'background' || nextAppState === 'inactive') {
        // App going to background - ensure background service runs if auto mode enabled
        if (autoMode) {
          console.log('📱 App backgrounded - background service handles tracking');
        }
      }
      
      setAppState(nextAppState);
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);
    
    return () => {
      subscription.remove();
    };
  }, [appState, autoMode, isTracking, startLiveLocationTracking]);

  // 🔄 Sync when screen comes into focus
  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      console.log('🔄 Home screen focused, syncing states...');
      syncUIWithStoredStatus();
      fetchData();
      
      // Restart location tracking if auto mode enabled
      if (autoMode && !isTracking) {
        console.log('🔄 Screen focused - starting tracking');
        startLiveLocationTracking();
      }
    });

    return unsubscribe;
  }, [navigation, autoMode, isTracking, startLiveLocationTracking]);

  const formatTime = (num) => String(num).padStart(2, '0');
  const todayFormatted = new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const tabs = [
    { name: 'Home', icon: 'home-outline', activeIcon: 'home' },
    { name: 'Attendance', icon: 'calendar-outline', activeIcon: 'calendar' },
    { name: 'Report', icon: 'bar-chart-outline', activeIcon: 'bar-chart' },
    { name: 'Leave', icon: 'document-text-outline', activeIcon: 'document-text' },
    { name: 'Payslip', icon: 'wallet-outline', activeIcon: 'wallet' },
  ];

  const handleNavigation = (tab) => {
    setCurrentTab(tab);
    navigation.navigate(tab);
  };

  // Render working history item
  const renderHistoryItem = ({ item, index }) => (
    <View style={styles.historyItem}>
      <View style={styles.dateBox}>
        <Text style={styles.dateDay}>{item.date?.split(' ')[0] ?? '--'}</Text>
        <Text style={styles.dateMonth}>{item.date?.split(' ')[1] ?? ''}</Text>
      </View>
      <View style={styles.timeInfo}>
        <Text style={styles.timeLabel}>Start: {item.checkInTime ?? '--'}</Text>
        <Text style={styles.timeLabel}>End: {item.checkOutTime ?? '--'}</Text>
        <Text style={styles.timeLabel}>Worked: {item.workingHours ?? '--'}</Text>
      </View>
      <View
        style={[
          styles.statusBadge,
          { backgroundColor: item.isLate ? '#ffdddd' : '#ddffdd' },
        ]}
      >
        <Text style={{
          color: item.isLate ? '#ff4444' : '#44bb44',
          fontWeight: 'bold',
          fontSize: 10,
        }}>
          {item.isLate ? 'Late' : 'On time'}
        </Text>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#073452' }}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.userInfo} onPress={() => navigation.navigate('MyProfile')}>
          <Image source={require('../assets/profileuser.png')} style={styles.avatar} />
          <View>
            <Text style={styles.greeting}>{greeting}</Text>
            <Text style={styles.name}>{userName}</Text>
          </View>
        </TouchableOpacity>
        <View style={styles.headerIcons}>
          <TouchableOpacity onPress={toggleAutoMode} style={styles.iconSpacing}>
            <Ionicons 
              name={autoMode ? "location" : "location-outline"} 
              size={24} 
              color={autoMode ? "#4CAF50" : "#fff"} 
            />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => navigation.navigate('MyShift')} style={styles.iconSpacing}>
            <Ionicons name="calendar-outline" size={24} color="#fff" />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => navigation.navigate('Notifications')}>
            <Ionicons name="notifications-outline" size={24} color="#fff" />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView 
        ref={scrollViewRef}
        style={styles.scrollView}
        contentContainerStyle={styles.scrollViewContent}
        showsVerticalScrollIndicator={true}
      >
        {/* Map Section */}
        <View style={styles.mapContainer}>
          <MapView
            ref={mapRef}
            style={styles.map}
            region={mapRegion}
            provider={PROVIDER_GOOGLE}
            mapType={mapType}
            showsUserLocation={false}
            showsMyLocationButton={false}
            showsCompass={true}
            zoomEnabled={true}
            scrollEnabled={true}
            rotateEnabled={true}
            pitchEnabled={true}
            showsBuildings={true}
            showsTraffic={true}
            showsIndoors={true}
            onRegionChangeComplete={(region) => setMapRegion(region)}
          >
            {/* Live Location Marker with Pulsing Animation */}
            <LiveLocationMarker 
              coordinate={location} 
              isInsideOffice={isInsideOffice} 
            />
            
            {/* Office Location Marker */}
            <Marker
              coordinate={geofence.center}
              title="Office Location"
              description="Your workplace"
              pinColor="red"
            />
            
            {/* Geofence Circle */}
            <Circle
              center={geofence.center}
              radius={geofence.radius}
              strokeColor={isInsideOffice ? "rgba(0, 255, 0, 0.8)" : "rgba(0, 0, 255, 0.8)"}
              fillColor={isInsideOffice ? "rgba(0, 255, 0, 0.2)" : "rgba(0, 0, 255, 0.2)"}
              strokeWidth={2}
            />
            
            {/* Path Polyline - Show based on pathStyle */}
            {(pathStyle === 'line' || pathStyle === 'both') && path.length > 1 && (
              <Polyline
                coordinates={path}
                strokeColor="#FF6B35"
                strokeWidth={4}
                lineDashPattern={[1]}
              />
            )}
            
            {/* Footprint Markers - Show based on pathStyle */}
            {(pathStyle === 'footprints' || pathStyle === 'both') && showFootprints && footprints.map((footprint, index) => (
              <FootprintMarker
                key={`footprint-${index}`}
                coordinate={footprint}
                index={index}
                totalFootprints={footprints.length}
              />
            ))}
            
            {/* Direction Arrow */}
            {directionArrow && (
              <DirectionArrow
                coordinate={directionArrow.coordinate}
                bearing={directionArrow.bearing}
              />
            )}
            
            {/* Heatmap Overlay */}
            {showHeatmap && heatmapPoints.length > 0 && (
              <Heatmap
                points={heatmapPoints}
                radius={heatmapRadius}
                opacity={heatmapIntensity}
                gradient={{
                  colors: ['blue', 'purple', 'red', 'orange', 'yellow'],
                  startPoints: [0.01, 0.25, 0.5, 0.75, 1],
                  colorMapSize: 256
                }}
              />
            )}
          </MapView>

          {/* Enhanced Map Controls Overlay */}
          <View style={styles.mapControls}>
            {/* Location Tracking Controls */}
            <TouchableOpacity style={styles.mapControlButton} onPress={toggleLocationTracking}>
              <Ionicons 
                name={isTracking ? "pause" : "play"} 
                size={20} 
                color={isTracking ? "#4CAF50" : "#333"} 
              />
            </TouchableOpacity>
            
            <TouchableOpacity style={styles.mapControlButton} onPress={centerMapOnUser}>
              <Ionicons name="locate" size={20} color="#333" />
            </TouchableOpacity>

            {/* Path Controls */}
            <TouchableOpacity style={styles.mapControlButton} onPress={changePathStyle}>
              <Ionicons 
                name={pathStyle === 'footprints' ? "footsteps" : 
                      pathStyle === 'line' ? "pulse" : "layers"} 
                size={20} 
                color="#333" 
              />
            </TouchableOpacity>
            
            <TouchableOpacity style={styles.mapControlButton} onPress={toggleFootprints}>
              <Ionicons 
                name={showFootprints ? "eye" : "eye-off"} 
                size={20} 
                color={showFootprints ? "#FF6B35" : "#333"} 
              />
            </TouchableOpacity>
            
            <TouchableOpacity style={styles.mapControlButton} onPress={clearPath}>
              <Ionicons name="trash-outline" size={20} color="#333" />
            </TouchableOpacity>

            {/* Heatmap Controls */}
            <TouchableOpacity style={styles.mapControlButton} onPress={toggleHeatmap}>
              <Ionicons 
                name={showHeatmap ? "flame" : "flame-outline"} 
                size={20} 
                color={showHeatmap ? "#FF6B35" : "#333"} 
              />
            </TouchableOpacity>
            
            <TouchableOpacity style={styles.mapControlButton} onPress={toggleMapType}>
              <Ionicons 
                name={mapType === 'standard' ? "map" : "map-outline"} 
                size={20} 
                color="#333" 
              />
            </TouchableOpacity>
          </View>

          {/* Live Location Info Overlay */}
          <View style={styles.locationInfo}>
            <View style={styles.locationHeader}>
              <Ionicons 
                name="navigate" 
                size={16} 
                color={isTracking ? "#4CAF50" : "#666"} 
              />
              <Text style={styles.locationTitle}>
                Live Location {isTracking ? '(Tracking)' : '(Paused)'}
              </Text>
              {isLocationLoading && (
                <ActivityIndicator size="small" color="#4CAF50" style={styles.loadingIndicator} />
              )}
            </View>
            
            <View style={styles.locationDetails}>
              <View style={styles.locationRow}>
                <Text style={styles.locationLabel}>Coordinates:</Text>
                <Text style={styles.locationValue}>
                  {location.latitude.toFixed(6)}, {location.longitude.toFixed(6)}
                </Text>
              </View>
              
              <View style={styles.locationRow}>
                <Text style={styles.locationLabel}>Accuracy:</Text>
                <Text style={styles.locationValue}>
                  {locationAccuracy ? `${locationAccuracy.toFixed(1)}m` : 'Unknown'}
                </Text>
              </View>
              
              <View style={styles.locationRow}>
                <Text style={styles.locationLabel}>Speed:</Text>
                <Text style={styles.locationValue}>
                  {locationSpeed ? `${(locationSpeed * 3.6).toFixed(1)} km/h` : '0 km/h'}
                </Text>
              </View>
              
              <View style={styles.locationRow}>
                <Text style={styles.locationLabel}>Distance:</Text>
                <Text style={styles.locationValue}>
                  {totalDistance.toFixed(0)}m
                </Text>
              </View>
              
              <View style={styles.locationRow}>
                <Text style={styles.locationLabel}>Last Update:</Text>
                <Text style={styles.locationValue}>
                  {lastUpdateTime || 'Never'}
                </Text>
              </View>
            </View>
          </View>

          {/* Path Statistics Overlay */}
          <View style={styles.pathStats}>
            <View style={styles.statItem}>
              <Ionicons name="footsteps" size={12} color="#333" />
              <Text style={styles.statText}>{footprints.length}</Text>
            </View>
            <View style={styles.statItem}>
              <Ionicons name="pulse" size={12} color="#333" />
              <Text style={styles.statText}>{path.length}</Text>
            </View>
            <View style={styles.statItem}>
              <Ionicons name="navigate" size={12} color="#333" />
              <Text style={styles.statText}>{pathStyle}</Text>
            </View>
          </View>

          {/* Location Status Overlay */}
          <View style={styles.locationStatus}>
            <View style={styles.statusIndicator}>
              <View style={[
                styles.statusDot,
                { backgroundColor: isInsideOffice ? '#4CAF50' : '#FF6B6B' }
              ]} />
              <Text style={styles.statusText}>
                {isInsideOffice ? 'Inside Office' : 'Outside Office'}
              </Text>
            </View>
            <Text style={styles.autoModeText}>
              Auto Mode: {autoMode ? 'ON' : 'OFF'}
            </Text>
          </View>

          {/* Heatmap Legend */}
          {showHeatmap && (
            <View style={styles.heatmapLegend}>
              <Text style={styles.legendTitle}>Activity Heatmap</Text>
              <View style={styles.legendGradient}>
                <Text style={styles.legendText}>Low</Text>
                <View style={styles.gradientBar} />
                <Text style={styles.legendText}>High</Text>
              </View>
              <Text style={styles.legendInfo}>
                Intensity: {Math.round(heatmapIntensity * 100)}% • Radius: {heatmapRadius}m
              </Text>
            </View>
          )}
        </View>

        {/* Main Content */}
        <View style={styles.contentContainer}>
          
          <View style={styles.serviceStatusContainer}>
            <View style={styles.currentStatusContainer}>
              <Text style={styles.currentStatusText}>
                Current Status: 
              </Text>
              <View style={[
                styles.statusBadge,
                { backgroundColor: checkStatus === 'checkedIn' ? '#4CAF50' : '#FF6B6B' }
              ]}>
                <Text style={styles.statusBadgeText}>
                  {checkStatus === 'checkedIn' ? 'CHECKED IN' : 'CHECKED OUT'}
                </Text>
              </View>
            </View>
            
            {/* Tracking Status */}
            <View style={styles.trackingStatus}>
              <Ionicons 
                name={isTracking ? "radio-button-on" : "radio-button-off"} 
                size={16} 
                color={isTracking ? "#4CAF50" : "#ccc"} 
              />
              <Text style={styles.trackingStatusText}>
                Live Tracking: {isTracking ? 'ACTIVE' : 'INACTIVE'}
              </Text>
            </View>
          </View>
          
          {/* Today's Attendance Card */}
          <View style={styles.card}>
            <View style={styles.cardRow}>
              <Text style={styles.sectionTitle}>Today's Attendance</Text>
              <Text style={styles.date}>{todayFormatted}</Text>
            </View>

            <Text style={styles.workLabel}>Working Time</Text>
            <View style={styles.timerRow}>
              {checkStatus === 'checkedOut' && workedToday ? (
                workedToday.split(':').map((unit, idx) => (
                  <React.Fragment key={idx}>
                    <Text style={styles.timerText}>{unit}</Text>
                    {idx < 2 && <Text style={styles.timerColon}>:</Text>}
                  </React.Fragment>
                ))
              ) : (
                <>
                  <Text style={styles.timerText}>{formatTime(timer.hours)}</Text>
                  <Text style={styles.timerColon}>:</Text>
                  <Text style={styles.timerText}>{formatTime(timer.minutes)}</Text>
                  <Text style={styles.timerColon}>:</Text>
                  <Text style={styles.timerText}>{formatTime(timer.seconds)}</Text>
                </>
              )}
            </View>

            <TouchableOpacity
              style={[
                styles.checkinButton,
                { backgroundColor: checkStatus === 'checkedIn' ? '#FF6B6B' : '#4CAF50' }
              ]}
              onPress={toggleAttendance}
            >
              <Ionicons 
                name={checkStatus === 'checkedIn' ? "log-out-outline" : "log-in-outline"} 
                size={20} 
                color="#fff" 
                style={styles.buttonIcon}
              />
              <Text style={styles.checkinText}>
                {checkStatus === 'checkedIn' ? 'Check Out' : 'Check In'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Attendance Summary Card */}
          <View style={styles.summaryCard}>
            <Text style={styles.summaryTitle}>Attendance summary</Text>
            <View style={styles.summaryRow}>
              <View>
                <Text style={styles.summaryLabel}>Total Days</Text>
                <Text style={styles.summaryValue}>{attendanceSummary?.totalDays ?? '--'}</Text>
              </View>
              <Text style={styles.summaryPercentage}>
                {attendanceSummary ? `${attendanceSummary.percentage}%` : '--'}
              </Text>
            </View>

            <View style={styles.progressBarContainer}>
              <View
                style={[
                  styles.progressBar,
                  {
                    width: attendanceSummary ? `${attendanceSummary.percentage}%` : '0%',
                  },
                ]}
              />
            </View>

            <View style={styles.summaryFooter}>
              <Text style={styles.summaryLabel}>Day Attended: {attendanceSummary?.attendedDays ?? '--'}</Text>
              <Text style={styles.summaryLabel}>Day Remaining: {attendanceSummary?.absentDays ?? '--'}</Text>
            </View>
          </View>

          {/* Working History Section */}
          <View style={styles.historySection}>
            <View style={styles.historyHeader}>
              <Text style={styles.sectionTitle}>Working history</Text>
              <TouchableOpacity onPress={() => navigation.navigate('Attendance')}>
                <Text style={styles.seeMore}>See more</Text>
              </TouchableOpacity>
            </View>

            <FlatList 
              data={attendanceSummary?.workingHistory?.slice(0, 1) ?? []}
              keyExtractor={(item, index) => index.toString()}
              renderItem={renderHistoryItem}
              scrollEnabled={false}
              showsVerticalScrollIndicator={false}
              ListEmptyComponent={
                <View style={styles.emptyContainer}>
                  <Ionicons name="calendar-outline" size={48} color="#ccc" />
                  <Text style={styles.emptyText}>No attendance records found</Text>
                </View>
              }
            />
          </View>

          {/* Debug Information Panel */}
          {__DEV__ && (
            <View style={styles.debugPanel}>
              <Text style={styles.debugTitle}>Location Debug Information</Text>
              <Text style={styles.debugText}>Tracking: {isTracking ? 'ACTIVE' : 'INACTIVE'}</Text>
              <Text style={styles.debugText}>Auto Mode: {autoMode ? 'ON' : 'OFF'}</Text>
              <Text style={styles.debugText}>Watch ID: {locationWatchId || 'None'}</Text>
              <Text style={styles.debugText}>Location: {location.latitude.toFixed(6)}, {location.longitude.toFixed(6)}</Text>
              <Text style={styles.debugText}>Accuracy: {locationAccuracy ? `${locationAccuracy.toFixed(1)}m` : 'Unknown'}</Text>
              <Text style={styles.debugText}>Speed: {locationSpeed ? `${(locationSpeed * 3.6).toFixed(1)} km/h` : '0 km/h'}</Text>
              <Text style={styles.debugText}>Total Distance: {totalDistance.toFixed(0)}m</Text>
              <Text style={styles.debugText}>Inside Office: {isInsideOffice ? 'YES' : 'NO'}</Text>
              <Text style={styles.debugText}>Path Points: {path.length}</Text>
              <Text style={styles.debugText}>Footprints: {footprints.length}</Text>
              <Text style={styles.debugText}>Check Status: {checkStatus}</Text>
              <Text style={styles.debugText}>Last Update: {lastUpdateTime || 'Never'}</Text>
              
              <TouchableOpacity 
                style={styles.debugButton}
                onPress={toggleLocationTracking}
              >
                <Text style={styles.debugButtonText}>
                  {isTracking ? 'Stop Tracking' : 'Start Tracking'}
                </Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={styles.debugButton}
                onPress={async () => {
                  const loc = await getCurrentLocation();
                  handleLocationUpdate({
                    coords: {
                      latitude: loc.latitude,
                      longitude: loc.longitude,
                      accuracy: loc.accuracy,
                      speed: 0
                    }
                  });
                }}
              >
                <Text style={styles.debugButtonText}>Refresh Location</Text>
              </TouchableOpacity>

              <TouchableOpacity 
                style={styles.debugButton}
                onPress={() => {
                  console.log('🗺️ Current Path:', path);
                  console.log('👣 Current Footprints:', footprints);
                  console.log('📍 Current Location:', location);
                  console.log('🔧 Tracking State:', {
                    isTracking,
                    locationWatchId,
                    autoMode,
                    checkStatus
                  });
                }}
              >
                <Text style={styles.debugButtonText}>Log Location Data</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Bottom Navigation */}
      <View style={styles.bottomNav}>
        {tabs.map((item, index) => (
          <TouchableOpacity
            key={index}
            style={styles.navItem}
            onPress={() => handleNavigation(item.name)}
          >
            <Ionicons
              name={currentTab === item.name ? item.activeIcon : item.icon}
              size={24}
              color={currentTab === item.name ? '#073452' : '#888'}
            />
            <Text
              style={[
                styles.navText,
                currentTab === item.name && { color: '#073452' },
              ]}
            >
              {item.name}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  scrollView: {
    flex: 1,
    backgroundColor: '#f8f8f8',
  },
  scrollViewContent: {
    flexGrow: 1,
    paddingBottom: 10,
  },
  mapContainer: {
    height: 350,
    margin: 5,
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
  },
  map: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  // Live Location Marker Styles
  liveLocationContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  pulseRing: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderRadius: 20,
    opacity: 0.6,
  },
  liveLocationMarker: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 5,
  },
  // Location Info Overlay
  locationInfo: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    right: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderRadius: 8,
    padding: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  locationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  locationTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginLeft: 6,
  },
  loadingIndicator: {
    marginLeft: 'auto',
  },
  locationDetails: {
    gap: 4,
  },
  locationRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  locationLabel: {
    fontSize: 12,
    color: '#666',
    fontWeight: '500',
  },
  locationValue: {
    fontSize: 12,
    color: '#333',
    fontWeight: '600',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 107, 107, 0.1)',
    padding: 8,
    borderRadius: 4,
  },
  errorText: {
    fontSize: 12,
    color: '#FF6B6B',
    marginLeft: 6,
    flex: 1,
  },
  // Footprint Styles
  footprintContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
    borderRadius: 20,
    padding: 2,
  },
  directionArrow: {
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderRadius: 12,
    padding: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  // Path Statistics
  pathStats: {
    position: 'absolute',
    top: 50,
    right: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderRadius: 8,
    padding: 8,
    flexDirection: 'row',
    gap: 12,
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  statText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#333',
  },
  // Enhanced Map Controls
  mapControls: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderRadius: 8,
    padding: 5,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    maxWidth: 200,
  },
  mapControlButton: {
    width: 36,
    height: 36,
    borderRadius: 6,
    backgroundColor: 'white',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
    elevation: 2,
  },
  // Location Status
  locationStatus: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderRadius: 8,
    padding: 8,
  },
  statusIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#333',
  },
  autoModeText: {
    fontSize: 10,
    color: '#666',
  },
  // Heatmap Legend
  heatmapLegend: {
    position: 'absolute',
    bottom: 120,
    left: 10,
    right: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderRadius: 8,
    padding: 8,
  },
  legendTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 4,
  },
  legendGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  legendText: {
    fontSize: 10,
    color: '#666',
  },
  gradientBar: {
    flex: 1,
    height: 8,
    marginHorizontal: 8,
    backgroundColor: 'blue',
    borderRadius: 4,
  },
  legendInfo: {
    fontSize: 10,
    color: '#666',
    textAlign: 'center',
    marginTop: 4,
  },
  contentContainer: {
    paddingHorizontal: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#073452',
    padding: 30,
    borderBottomLeftRadius: 100,
    borderBottomRightRadius: 100,
  },
  userInfo: { 
    flexDirection: 'row', 
    alignItems: 'center' 
  },
  avatar: { 
    width: 40, 
    height: 40, 
    borderRadius: 20, 
    marginRight: 10 
  },
  greeting: { 
    color: '#fff', 
    fontWeight: '600',
    fontSize: 14,
  },
  name: { 
    color: '#fff', 
    fontSize: 12 
  },
  headerIcons: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconSpacing: {
    marginRight: 16,
  },
  
  // Service Status Styles
  serviceStatusContainer: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 12,
    marginTop: -30,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  currentStatusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
  },
  currentStatusText: {
    fontSize: 12,
    color: '#666',
    fontWeight: '500',
  },
  trackingStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
  },
  trackingStatusText: {
    fontSize: 12,
    color: '#666',
    marginLeft: 6,
  },
  
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 12,
    marginTop: 10,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  cardRow: { 
    flexDirection: 'row', 
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  sectionTitle: { 
    fontWeight: '600', 
    fontSize: 16,
    color: '#333',
  },
  date: { 
    fontSize: 12, 
    color: '#666' 
  },
  workLabel: { 
    textAlign: 'center', 
    marginTop: 8, 
    color: '#666',
    fontSize: 14,
  },
  timerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: 12,
  },
  timerText: {
    backgroundColor: '#ffebe6',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    minWidth: 44,
    textAlign: 'center',
    fontWeight: 'bold',
    color: '#333',
    fontSize: 16,
  },
  timerColon: { 
    fontSize: 20, 
    marginHorizontal: 4, 
    color: '#333',
    fontWeight: 'bold',
  },
  checkinButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
    marginTop: 8,
    minWidth: 120,
  },
  buttonIcon: {
    marginRight: 8,
  },
  checkinText: { 
    color: '#fff', 
    fontWeight: '600',
    fontSize: 16,
  },
  
  summaryCard: {
    backgroundColor: '#073452',
    padding: 12,
    borderRadius: 16,
    marginTop: 16,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  summaryTitle: { 
    color: '#fff', 
    fontWeight: 'bold', 
    fontSize: 16,
    marginBottom: 8,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  summaryLabel: { 
    color: '#fff', 
    fontSize: 12,
    opacity: 0.9,
  },
  summaryValue: { 
    color: '#fff', 
    fontSize: 18, 
    fontWeight: 'bold',
    marginTop: 2,
  },
  summaryPercentage: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  progressBarContainer: {
    height: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    borderRadius: 4,
    marginVertical: 8,
    overflow: 'hidden',
  },
  progressBar: {
    height: 6,
    backgroundColor: '#c62828',
    borderRadius: 4,
  },
  summaryFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  
  historySection: {
    marginTop: 14,
    marginBottom: 14,
  },
  historyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  seeMore: { 
    fontSize: 12, 
    color: '#073452',
    fontWeight: '500',
  },
  historyItem: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
  },
  dateBox: {
    backgroundColor: '#f2f2f2',
    padding: 10,
    borderRadius: 8,
    alignItems: 'center',
    marginRight: 12,
    width: 55,
  },
  dateDay: { 
    fontWeight: 'bold', 
    fontSize: 16,
    color: '#333',
  },
  dateMonth: { 
    fontSize: 12, 
    color: '#666',
    marginTop: 2,
  },
  timeInfo: { 
    flex: 1,
  },
  timeLabel: { 
    fontWeight: '500',
    fontSize: 12,
    color: '#333',
    marginBottom: 2,
  },
  statusBadge: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 12,
  },
  statusBadgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: 'bold',
  },
  
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  emptyText: {
    color: '#999',
    marginTop: 8,
    fontSize: 14,
  },
  
  // Debug Panel Styles
  debugPanel: {
    backgroundColor: '#f8f8f8',
    borderColor: '#ddd',
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    marginVertical: 8,
  },
  debugTitle: {
    fontWeight: 'bold',
    color: '#666',
    marginBottom: 6,
    fontSize: 12,
  },
  debugText: {
    fontSize: 10,
    color: '#888',
    marginBottom: 2,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  debugButton: {
    backgroundColor: '#073452',
    padding: 8,
    borderRadius: 4,
    marginTop: 6,
    alignItems: 'center',
  },
  debugButtonText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '500',
  },

  bottomNav: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    paddingVertical: 12,
    borderTopWidth: 1,
    borderColor: '#ddd',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  navItem: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
  },
  navText: { 
    fontSize: 10, 
    marginTop: 4, 
    color: '#888',
    fontWeight: '500',
  },
});

export default HomeScreen;