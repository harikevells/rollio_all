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
  ScrollView
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import Geolocation from '@react-native-community/geolocation';
import AsyncStorage from '@react-native-async-storage/async-storage';
import moment from 'moment';
import { checkIn, checkOut, fetchAttendanceStatus } from '../services/api';
import { WebView } from 'react-native-webview';
import geofenceService from '../components/BackgroundGeofenceService';

const { width } = Dimensions.get('window');

const getGreeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning !!!';
  if (hour < 18) return 'Good Afternoon !!!';
  return 'Good Evening !!!';
};

const SITE_POLYGON = [
  { lat: 9.9360, lng: 78.1300 },
  { lat: 9.9360, lng: 78.1320 },
  { lat: 9.9340, lng: 78.1320 },
  { lat: 9.9340, lng: 78.1300 },
];

const DEFAULT_GEOFENCE = {
  center: { latitude: 9.935162, longitude: 78.131482 },
  radius: 26,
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
  const [path, setPath] = useState([DEFAULT_GEOFENCE.center]);
  const [greeting, setGreeting] = useState(getGreeting());
  const [autoMode, setAutoMode] = useState(true);
  const [appState, setAppState] = useState(AppState.currentState);
  const [serviceStatus, setServiceStatus] = useState('Stopped');

  const webviewRef = useRef(null);
  const intervalRef = useRef(null);
  const insets = useSafeAreaInsets();
    const scrollViewRef = useRef(null);

  // 📍 Permission Handling
  const requestLocationPermission = async () => {
    if (Platform.OS === 'android') {
      try {
        const granted = await PermissionsAndroid.requestMultiple([
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
          PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
        ]);

        if (Platform.Version >= 29) {
          const backgroundGranted = await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.ACCESS_BACKGROUND_LOCATION
          );
          console.log('Background location permission:', backgroundGranted);
        }

        const fineLocationGranted = granted['android.permission.ACCESS_FINE_LOCATION'] === PermissionsAndroid.RESULTS.GRANTED;
        const coarseLocationGranted = granted['android.permission.ACCESS_COARSE_LOCATION'] === PermissionsAndroid.RESULTS.GRANTED;
        
        console.log('Location permissions - Fine:', fineLocationGranted, 'Coarse:', coarseLocationGranted);
        
        return fineLocationGranted || coarseLocationGranted;
      } catch (err) {
        console.warn('Permission error:', err);
        return false;
      }
    }
    return true;
  };

  // 📍 Get Current Location
  const getCurrentLocation = () => {
    return new Promise((resolve, reject) => {
      Geolocation.getCurrentPosition(
        (position) => {
          const { latitude, longitude } = position.coords;
          console.log('📍 Current location fetched:', { latitude, longitude });
          resolve({ latitude, longitude });
        },
        (error) => {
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
          console.error('Location error:', errorMessage);
          reject(new Error(errorMessage));
        },
        { 
          enableHighAccuracy: false, 
          timeout: 20000, 
          maximumAge: 10000 
        }
      );
    });
  };

  // 📍 Geofence Check
  const isInsideGeofence = (location, geofence) => {
    if (!geofence?.center) {
      console.log('❌ No geofence center available');
      return false;
    }
    
    const { latitude, longitude } = location;
    const { center, radius } = geofence;

    const R = 6371e3;
    const φ1 = (center.latitude * Math.PI) / 180;
    const φ2 = (latitude * Math.PI) / 180;
    const Δφ = ((latitude - center.latitude) * Math.PI) / 180;
    const Δλ = ((longitude - center.longitude) * Math.PI) / 180;

    const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
              Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distance = R * c;
    
    const inside = distance <= radius;
    console.log(`📏 Geofence check: ${distance.toFixed(2)}m, Radius: ${radius}m, Inside: ${inside}`);
    
    return inside;
  };

  // Status change handler
  const handleStatusChange = useCallback((newStatus) => {
    console.log('🔄 Status change received:', newStatus);
    setCheckStatus(newStatus);
    
    if (newStatus === 'checkedIn') {
      // Restore timer if needed
      const restoreTimer = async () => {
        const timerStart = await AsyncStorage.getItem('timerStart');
        if (timerStart) {
          const elapsed = Math.floor((Date.now() - JSON.parse(timerStart)) / 1000);
          startTimer(elapsed);
        } else {
          startTimer(0);
        }
      };
      restoreTimer();
    } else if (newStatus === 'checkedOut') {
      stopTimer();
      fetchData(); // Refresh data to get worked hours
    }
  }, []);

  // 🔘 Manual Check-In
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
      Alert.alert("Location Error", "You must be inside the office geofence to check in.");
      return;
    }

    // Load user data to ensure we have shift_id and site_id
    const userDataString = await AsyncStorage.getItem('userData');
    const userData = userDataString ? JSON.parse(userDataString) : null;
    console.log("👤 User data loaded for check-in:", userData);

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

    if (response.status === "Already Checked-In") {
      Alert.alert("Already Checked In", "You have already checked in today.");
      setCheckStatus("checkedIn");
      await AsyncStorage.setItem('check_status', JSON.stringify("checkedIn"));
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
    
    // Enhanced error logging
    if (error.response) {
      console.log("❌ API Error Details:", {
        status: error.response.status,
        data: error.response.data
      });
    }
    
    Alert.alert("Check-in Failed", errorMessage);
  }
};

  // 🔴 Manual Check-Out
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
      Alert.alert("Location Error", "You must return to the office geofence to check out.");
      return;
    }

    // Load user data to ensure we have shift_id and site_id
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

    if (response.status === "Already Checked-Out") {
      setCheckStatus("checkedOut");
      await AsyncStorage.setItem('check_status', JSON.stringify("checkedOut"));
      Alert.alert("Already Checked Out", "You have already checked out today.");
    } else {
      stopTimer();
      setCheckStatus("checkedOut");
      await AsyncStorage.setItem('check_status', JSON.stringify("checkedOut"));
      setWorkedToday(response.totalWorkingHours);
      fetchData();
      Alert.alert("Success", "Check-out completed successfully!");
    }
  } catch (error) {
    const errorMessage = error.response?.data?.message || error.message;
    console.log("❌ Check-out failed: " + errorMessage);
    
    // Enhanced error logging
    if (error.response) {
      console.log("❌ API Error Details:", {
        status: error.response.status,
        data: error.response.data
      });
    }
    
    Alert.alert("Check-out Failed", errorMessage);
  }
};

  // ⏱️ Timer Functions
  const startTimer = async (elapsed = 0) => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
    }

    let totalSeconds = elapsed;
    await AsyncStorage.setItem('timerStart', JSON.stringify(Date.now() - totalSeconds * 1000));

    intervalRef.current = setInterval(() => {
      totalSeconds++;
      const hours = Math.floor(totalSeconds / 3600);
      const minutes = Math.floor((totalSeconds % 3600) / 60);
      const seconds = totalSeconds % 60;
      setTimer({ hours, minutes, seconds });
    }, 1000);
  };

  const stopTimer = async () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    setTimer({ hours: 0, minutes: 0, seconds: 0 });
    await AsyncStorage.removeItem('timerStart');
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
    if (checkStatus === 'checkedIn') {
      handleCheckout();
    } else {
      handleCheckIn();
    }
  };

  // Toggle Auto Mode
  const toggleAutoMode = () => {
    const newAutoMode = !autoMode;
    setAutoMode(newAutoMode);
    geofenceService.setAutoMode(newAutoMode);
    setServiceStatus(newAutoMode ? 'Running' : 'Stopped');
  };

  // 🎯 WebView HTML with Leaflet
  const leafletHTML = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <link rel="stylesheet" href="https://unpkg.com/leaflet/dist/leaflet.css"/>
        <script src="https://unpkg.com/leaflet/dist/leaflet.js"></script>
        <style>
          body, html { margin:0; padding:0; height:100%; }
          #map { height:100%; width:100%; }
        </style>
      </head>
      <body>
        <div id="map"></div>
        <script>
          var map = L.map('map').setView([${location.latitude}, ${location.longitude}], 16);

          L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap contributors'
          }).addTo(map);

          var marker = L.marker([${location.latitude}, ${location.longitude}]).addTo(map);
          var circle = L.circle([${geofence?.center.latitude}, ${geofence?.center.longitude}], {
            color: 'blue',
            fillColor: '#aaf',
            fillOpacity: 0.2,
            radius: ${geofence?.radius}
          }).addTo(map);
          
          var sitePolygon = L.polygon(${JSON.stringify(SITE_POLYGON)}, {
            color: 'green',
            fillColor: '#7CFC00',
            fillOpacity: 0.2,
          }).addTo(map);

          var polyline = L.polyline(${JSON.stringify(path)}, { color: 'red' }).addTo(map);

          function updateUserLocation(lat, lng) {
            marker.setLatLng([lat, lng]);
            map.panTo([lat, lng]);
            polyline.addLatLng([lat, lng]);
          }

          document.addEventListener("message", function(event) {
            var data = JSON.parse(event.data);
            updateUserLocation(data.lat, data.lng);
          });
        </script>
      </body>
    </html>
  `;

  // 🔄 Initialize Services
  useEffect(() => {
    const initializeServices = async () => {
      try {
        console.log('🔄 Initializing services...');
        const hasPermission = await requestLocationPermission();
        
        if (!hasPermission) {
          Alert.alert(
            "Permission Required",
            "Location permission is required for attendance tracking",
            [
              { text: "Cancel", style: "cancel" },
              { text: "Open Settings", onPress: () => Linking.openSettings() }
            ]
          );
          return;
        }

        // Set up status change callback
        geofenceService.setStatusChangeCallback(handleStatusChange);

        // Start background service if auto mode is enabled
        if (autoMode) {
          await geofenceService.startBackgroundService();
          setServiceStatus('Running');
        }

        // Start location watching for UI updates
        const watchId = Geolocation.watchPosition(
          (pos) => {
            const { latitude, longitude } = pos.coords;
            const newLoc = { latitude, longitude };
            setLocation(newLoc);
            setPath((prev) => [...prev.slice(-100), newLoc]);

            // Update WebView
            if (webviewRef.current) {
              webviewRef.current.injectJavaScript(
                `updateUserLocation(${latitude}, ${longitude}); true;`
              );
            }
          },
          (err) => console.log("Location watch error:", err),
          { 
            enableHighAccuracy: false,
            distanceFilter: 5, 
            interval: 5000,
            fastestInterval: 3000 
          }
        );

        return () => {
          Geolocation.clearWatch(watchId);
          if (!autoMode) {
            geofenceService.stopBackgroundService();
          }
        };

      } catch (error) {
        console.error("❌ Failed to initialize services:", error);
      }
    };

    initializeServices();
  }, [autoMode, handleStatusChange]);

  // 👤 Fetch User Data and Geofence
  useEffect(() => {
    const fetchUserData = async () => {
      try {
        const userData = await AsyncStorage.getItem("userData");
        if (userData) {
          const user = JSON.parse(userData);
          setUserName(user.name);

          if (user.lat && user.long) {
            const userGeofence = {
              center: { latitude: user.lat, longitude: user.long },
              radius: 26,
            };
            setGeofence(userGeofence);
            await AsyncStorage.setItem('geofence_data', JSON.stringify(userGeofence));
            console.log('✅ Geofence data loaded from user profile');
          }
        }
      } catch (e) {
        console.error("❌ Failed to load user data", e);
      }
    };

    fetchUserData();
  }, []);

  // ⏰ Restore Timer State
  useEffect(() => {
    let isMounted = true;

    const restoreState = async () => {
      try {
        const timerStart = await AsyncStorage.getItem('timerStart');    
        const savedStatus = await AsyncStorage.getItem('check_status');
        
        const status = savedStatus ? JSON.parse(savedStatus) : 'checkedOut';
        console.log('📊 Restoring state - Status:', status, 'TimerStart:', timerStart);
        
        setCheckStatus(status);

        if (timerStart && status === 'checkedIn') {
          const elapsed = Math.floor((Date.now() - JSON.parse(timerStart)) / 1000);
          if (isMounted) startTimer(elapsed);
        }
      } catch (error) {
        console.error('❌ Error restoring state:', error);
      }
    };

    restoreState();

    return () => {
      isMounted = false;
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, []);

  // 📊 Fetch Initial Data
  useEffect(() => {
    fetchData();
  }, []);

  // App State Handling
  useEffect(() => {
    const handleAppStateChange = (nextAppState) => {
      console.log('📱 App state changed:', nextAppState);
      if (appState.match(/inactive|background/) && nextAppState === 'active') {
        // App came to foreground, refresh data
        fetchData();
      }
      setAppState(nextAppState);
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);
    
    return () => {
      subscription.remove();
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
      geofenceService.stopBackgroundService();
    };
  }, [appState]);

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
           <WebView
             ref={webviewRef}
             originWhitelist={['*']}
             source={{ html: leafletHTML }}
             javaScriptEnabled={true}
             style={styles.webview}
           />
         </View>
 
         {/* Main Content */}
         <View style={styles.contentContainer}>
          
           <View style={styles.serviceStatusContainer}>
             {/* <View style={styles.statusRow}>
               <Text style={styles.serviceStatusText}>
                 Auto Mode: {autoMode ? 'ON' : 'OFF'}
               </Text>
               <View style={[
                 styles.statusIndicator,
                 { backgroundColor: autoMode ? '#4CAF50' : '#FF6B6B' }
               ]}>
                 <Text style={styles.statusIndicatorText}>
                   {serviceStatus}
                 </Text>
               </View>
             </View>
             <Text style={styles.serviceStatusSubtext}>
               {autoMode ? 'Automatic check-in/out every 5 seconds' : 'Manual mode - tap buttons to check in/out'}
             </Text> */}
             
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
               data={attendanceSummary?.workingHistory?.slice(0, 1) ?? []} // Show only last 5 records
               keyExtractor={(item, index) => index.toString()}
               renderItem={renderHistoryItem}
               scrollEnabled={false} // Disable internal scrolling
               showsVerticalScrollIndicator={false}
               ListEmptyComponent={
                 <View style={styles.emptyContainer}>
                   <Ionicons name="calendar-outline" size={48} color="#ccc" />
                   <Text style={styles.emptyText}>No attendance records found</Text>
                 </View>
               }
             />
           </View>
 
           {/* Debug Information Panel (Visible only in development) */}
           {/* {__DEV__ && (
             <View style={styles.debugPanel}>
               <Text style={styles.debugTitle}>Debug Information</Text>
               <Text style={styles.debugText}>Auto Mode: {autoMode ? 'ON' : 'OFF'}</Text>
               <Text style={styles.debugText}>Service Status: {serviceStatus}</Text>
               <Text style={styles.debugText}>Check Status: {checkStatus}</Text>
               <Text style={styles.debugText}>Location: {location.latitude.toFixed(6)}, {location.longitude.toFixed(6)}</Text>
               <Text style={styles.debugText}>Timer: {formatTime(timer.hours)}:{formatTime(timer.minutes)}:{formatTime(timer.seconds)}</Text>
             </View>
           )} */}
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
     height: 220,
     margin: 5,
     borderRadius: 12,
     overflow: 'hidden',
   },
   webview: {
     flex: 1,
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
    //  elevation: 2,
     shadowColor: '#000',
    //  shadowOffset: { width: 0, height: 1 },
    //  shadowOpacity: 0.1,
    //  shadowRadius: 2,
   },
  //  statusRow: {
  //    flexDirection: 'row',
  //    justifyContent: 'space-between',
  //    alignItems: 'center',
  //    marginBottom: 5,
  //  },
  //  serviceStatusText: {
  //    fontWeight: '600',
  //    fontSize: 14,
  //    color: '#333',
  //  },
  //  statusIndicator: {
  //    paddingHorizontal: 8,
  //    paddingVertical: 4,
  //    borderRadius: 12,
  //  },
  //  statusIndicatorText: {
  //    color: '#fff',
  //    fontSize: 10,
  //    fontWeight: 'bold',
  //  },
  //  serviceStatusSubtext: {
  //    fontSize: 12,
  //    color: '#666',
  //    marginBottom: 8,
  //  },
   currentStatusContainer: {
     flexDirection: 'row',
     alignItems: 'center',
     justifyContent: 'space-between',
     paddingTop: 8,
    //  borderTopWidth: 1,
    //  borderTopColor: '#f0f0f0',
   },
   currentStatusText: {
     fontSize: 12,
     color: '#666',
     fontWeight: '500',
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