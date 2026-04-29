import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View, Text, StyleSheet, Image, TouchableOpacity, Alert, ScrollView,
  RefreshControl, StatusBar, Platform, SafeAreaView,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import Geolocation from '@react-native-community/geolocation';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getTodayAttendance, checkOut } from '../services/api'; 
import geofenceService from '../components/BackgroundGeofenceService';
import BackgroundActions from 'react-native-background-actions'; 

// ---- IMAGE IMPORTS ----
const checkInImg = require('../assets/checkInRollio.png');
const checkOutImg = require('../assets/checkOutRollio.png');
import headerTop from '../assets/header_updated.png';
// ----------------------------------------------------

const DEFAULT_HEADER_HEIGHT = 200;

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

const HomeScreen = ({ navigation }) => {
  const [currentTab, setCurrentTab] = useState('Home');
  const [timer, setTimer] = useState({ hours: 0, minutes: 0, seconds: 0 });
  const timerIntervalRef = useRef(null);
  const [attendanceStatus, setAttendanceStatus] = useState(null);
  const [userName, setUserName] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [currentLocation, setCurrentLocation] = useState(null);
  const [isInsideOffice, setIsInsideOffice] = useState(null);
  const [userData, setUserData] = useState(null);
  const [distanceFromOffice, setDistanceFromOffice] = useState(0);
  const [role, setRole] = useState('');
  const [sitefetch, setsitefetch] = useState('');
  const [headerHeight, setHeaderHeight] = useState(DEFAULT_HEADER_HEIGHT);

  const prevInsideRef = useRef(null);
  const autoCheckoutInProgressRef = useRef(false);

  // --- 1. FIXED: Parse Logic ---
  const parseCheckInTime = useCallback((timeString) => {
    if (!timeString) return null;
    // Regex for "DD-MM-YYYY HH:MM AM/PM"
    const parts = timeString.match(/(\d{2})-(\d{2})-(\d{4})\s(\d{1,2}):(\d{2})\s(AM|PM)/i);
    if (!parts) return null;
    let [, day, month, year, hour, minute, ampm] = parts;
    let h = parseInt(hour, 10);
    if (ampm.toLowerCase() === 'pm' && h < 12) h += 12;
    else if (ampm.toLowerCase() === 'am' && h === 12) h = 0; 
    
    // Create Date object
    const dateObj = new Date(year, month - 1, day, h, minute);
    return dateObj;
  }, []);

  const parseTotalHours = useCallback((totalHoursString) => {
    const defaultTime = { hours: 0, minutes: 0, seconds: 0 };
    if (!totalHoursString) return defaultTime;
    const parts = totalHoursString.split(':');
    if (parts.length !== 3) return defaultTime;
    const [hours, minutes, seconds] = parts.map(p => parseInt(p, 10));
    return { hours, minutes, seconds };
  }, []);

  const checkGeofence = useCallback((userLat, userLng, officeLat, officeLng, radius = 100) => {
    const distance = calculateDistance(userLat, userLng, officeLat, officeLng);
    setDistanceFromOffice(distance);
    return distance <= radius;
  }, []);

  const getCurrentLocation = useCallback(async (siteData) => {
    if (!siteData) return;
    try {
      const position = await new Promise((resolve, reject) => {
        Geolocation.getCurrentPosition(
          (pos) => resolve(pos),
          (error) => reject(error),
          { enableHighAccuracy: true, timeout: 5000, maximumAge: 5000 }
        );
      });
      const { latitude, longitude } = position.coords;
      const { latitude: officeLat, longitude: officeLng, geofencingDistance: radius = 20 } = siteData;
      setCurrentLocation({ latitude, longitude });
      const inside = checkGeofence(latitude, longitude, officeLat, officeLng, radius);
      setIsInsideOffice(inside);
if (inside) {
        console.log(`📍 User is INSIDE the geofence of ${siteData.siteName || 'the site'}`);
      }
    } catch (error) {
      console.log('📍 Location update skipped');
    }
  }, [checkGeofence]);

  useEffect(() => {
    const intervalId = setInterval(async () => {
        const currentUserData = userData || await checkStoredData();
        if (currentUserData?.site) {
            getCurrentLocation(currentUserData.site);
        }
    }, 5000); 
    return () => clearInterval(intervalId);
  }, [userData, getCurrentLocation]);

  // --- 2. FIXED: Timer Logic (Prevent Negative Values) ---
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

        // FIX: If elapsed is negative (future time), force 0
        if (elapsedMs < 0) elapsedMs = 0;

        const totalSeconds = Math.floor(elapsedMs / 1000);
        const hours = Math.floor(totalSeconds / 3600);
        const minutes = Math.floor((totalSeconds % 3600) / 60);
        const seconds = totalSeconds % 60;
        console.log(`111111⏱ Timer Update - Elapsed: ${hours}h ${minutes}m ${seconds}s`);
        
        setTimer({ hours, minutes, seconds });
    };

    calculateTime();
    timerIntervalRef.current = setInterval(calculateTime, 1000);
  }, []);

  useEffect(() => {
  console.log("Combined Auto-checkout effect triggered", {
    isInsideOffice,
    currentLocationPresent: !!currentLocation,
    attendanceStatus,
    sitefetch,
    
  });

  

  if (!currentLocation || !attendanceStatus) {
    console.log("Missing currentLocation or attendanceStatus — skipping auto-checkout.");
    // Still initialize prevInsideRef on first mount so transition logic is stable
    if (prevInsideRef.current === null) prevInsideRef.current = isInsideOffice;
    return;
  }

  // Helper to centralize the checkout behaviour
  const doAutoCheckout = async (reason) => {
    if (autoCheckoutInProgressRef.current) {
      console.log("Auto-checkout already in progress — skipping new request.", reason);
      return;
    }

    console.log("📍 Auto-checkout start:", reason);
    autoCheckoutInProgressRef.current = true;

    try {
      await callCheckOutAPI();
      await AsyncStorage.removeItem('uiTimerStartMs');
      Alert.alert('Auto Check Out', reason);
    } catch (err) {
      console.log("Auto checkout failed", err);
    } finally {
      // small delay so any UI transitions don't immediately re-trigger another request
      setTimeout(() => {
        autoCheckoutInProgressRef.current = false;
        console.log("Auto-checkout flag cleared");
      }, 5000);
    }
  


  };

  // --- Continuous condition check (similar to your first effect) ---
  const isUserOutside = !isInsideOffice;
  const isCheckedIn = !!attendanceStatus?.hasCheckedIn;
  const isNotCheckedOut = !attendanceStatus?.hasCheckedOut;
  const isApiFree = !autoCheckoutInProgressRef.current;

  if (isUserOutside && isCheckedIn && isNotCheckedOut && isApiFree) {
    // Compose message like your original alerts
    const reason = `You are outside the site radius (${sitefetch || 'Site'}), so you have been checked out.`;
    console.log("📍 User found OUTSIDE and CHECKED IN - Initiating Auto-Checkout...",isInsideOffice,isNotCheckedOut);
    if((isInsideOffice == false && isInsideOffice != null) ){
    Alert.alert("You are outside the site radius, so you have been checked out.");
       doAutoCheckout(reason);
      

    } else {
      console.log("Auto-checkout already performed previously, skipping repeated checkout.");
    }
  } else {
    console.log("Auto-checkout continuous conditions not met.", {
      isUserOutside,
      isCheckedIn,
      isNotCheckedOut,
      isApiFree,
      autoCheckedOut: attendanceStatus?.autoCheckedOut,
    });
  }

  // --- Transition-based check (Was Inside -> Now Outside) ---
  console.log(prevInsideRef.current, isInsideOffice, " Geofence status (prev -> current).");
  if (prevInsideRef.current === null) {
    // first mount: just record and don't treat as a transition
    prevInsideRef.current = isInsideOffice;
    console.log("Initialized prevInsideRef:", isInsideOffice);
  } else {
    const userJustLeft = prevInsideRef.current === true && isInsideOffice === false;
    console.log(`Geofence Transition: wasInside=${prevInsideRef.current}, nowInside=${isInsideOffice}`);

    // if (userJustLeft && isCheckedIn && isNotCheckedOut && sitefetch && isApiFree) {
    //   const reason = `You left ${sitefetch || 'the site'} radius so you were checked out automatically.`;
    //   console.log("📍 User moved from INSIDE to OUTSIDE - Triggering Auto-Checkout");
    //   if(isInsideOffice === false){
    //   doAutoCheckout(reason);
    //   }
    // }
    prevInsideRef.current = isInsideOffice;
  }

  // we depend on the items that should re-run this effect
}, [isInsideOffice, attendanceStatus?.autoCheckedOut, attendanceStatus?.hasCheckedIn, attendanceStatus?.hasCheckedOut, sitefetch, currentLocation]);


  // --- 5. REFINED: Auto-Checkout Logic (Executes Once on Exit) ---
 // --- 5. FIXED: Auto-Checkout Logic (State Based) ---
//   useEffect(() => {
//     console.log("Auto-checkout effect triggered");
//         if (!currentLocation || !attendanceStatus) return;

    
//     const isUserOutside = !isInsideOffice; 
//     const isCheckedIn = attendanceStatus.hasCheckedIn; 
//     const isNotCheckedOut = !attendanceStatus.hasCheckedOut; 
//     const isApiFree = !autoCheckoutInProgressRef.current; 

//        if (isUserOutside && isCheckedIn && isNotCheckedOut && isApiFree) {
        
//         console.log("📍 User found OUTSIDE and CHECKED IN - Initiating Auto-Checkout...");
//         autoCheckoutInProgressRef.current = true;

//         (async () => {
//           try {
//             await callCheckOutAPI();
            
//             Alert.alert(
//                 'Auto Check Out', 
//                 `You are outside the site radius (${sitefetch || 'Site'}), so you have been checked out.`
//             );
            
           
//             await AsyncStorage.removeItem('uiTimerStartMs'); 
            
//           } catch (err) {
//             console.log("Auto checkout failed", err);
//           } finally {
          
//             setTimeout(() => {
//               autoCheckoutInProgressRef.current = false;
//             }, 5000);
//           }
//         })();
//     }
//    console.log("Auto-checkout conditions not met or already in progress.",isInsideOffice,attendanceStatus?.autoCheckedOut); 
    
//   }, [isInsideOffice,attendanceStatus?.autoCheckedOut, callCheckOutAPI, sitefetch, currentLocation]);
//  useEffect(() => {
//     console.log("Auto-checkout effect triggeredww");

//     console.log(prevInsideRef.current, isInsideOffice," Geofence status changed.");
//     if (prevInsideRef.current === null) {
//       prevInsideRef.current = isInsideOffice;
//       return;
//     }

//     // Logic: Was Inside -> Now Outside
//     const userJustLeft = prevInsideRef.current === true && isInsideOffice === false;
//     console.log(`Geofence Transition: Was Inside: ${prevInsideRef.current}, Now Inside: ${isInsideOffice}`);

//     if (userJustLeft && attendanceStatus?.hasCheckedIn && !attendanceStatus?.hasCheckedOut && sitefetch && (isInsideOffice === false)) {
//         console.log("📍 User moved from INSIDE to OUTSIDE - Triggering Auto-Checkout");
        
//         if (!autoCheckoutInProgressRef.current) {
//           autoCheckoutInProgressRef.current = true;

//           (async () => {
//             try {
//               await callCheckOutAPI();
//               // Also wipe timer here just in case
//               await AsyncStorage.removeItem('uiTimerStartMs'); 
//               Alert.alert('Auto Check Out', `You left ${sitefetch || 'the site'} radius so you were checked out automatically.`);
//             } catch (err) {
//               console.log("Auto checkout failed", err);
//             } finally {
//               setTimeout(() => {
//                 autoCheckoutInProgressRef.current = false;
//               }, 5000);
//             }
//           })();
//         }
//     }
//     prevInsideRef.current = isInsideOffice;
//   }, [isInsideOffice, attendanceStatus, callCheckOutAPI, sitefetch]);
  // --- 3. FIXED: Fetch Attendance (Clear Stale Data) ---
const fetchAttendanceStatus = useCallback(async () => {
  let currentUserData = null;
  try {
    setIsLoading(true);
    currentUserData = await checkStoredData();
    const response = await getTodayAttendance();

    if (response && response.attendance) {
      setAttendanceStatus(response.attendance);
      setsitefetch(response.attendance?.siteName);
      const { hasCheckedIn, hasCheckedOut, checkInTime } = response.attendance;

      if (hasCheckedIn && !hasCheckedOut) {
        // 1) Prefer a recent UI-local timer start if present
        let usedLocalStart = false;
        try {
          const storedUiStart = await AsyncStorage.getItem('uiTimerStartMs');
          if (storedUiStart && !isNaN(parseInt(storedUiStart, 10))) {
            const startTs = parseInt(storedUiStart, 10);
            // sanity: ignore if older than 16 hours (stale)
            if ((Date.now() - startTs) < (16 * 60 * 60 * 1000)) {
              startTimer(startTs);
              usedLocalStart = true;
            } else {
              await AsyncStorage.removeItem('uiTimerStartMs');
            }
          }
        } catch (e) { /* ignore */ }

        if (usedLocalStart) {
          setIsLoading(false);
          return;
        }

        // 2) Check for 'justCheckedIn' flag written by QR/scan flow (very recent)
        try {
          const justCheckedInStr = await AsyncStorage.getItem('justCheckedIn');
          if (justCheckedInStr) {
            const justTs = parseInt(justCheckedInStr, 10);
            const now = Date.now();
            if (!isNaN(justTs) && (now - justTs) < (2 * 60 * 1000)) { // 2 minutes
              // Treat this as authoritative: start timer from now
              await AsyncStorage.setItem('uiTimerStartMs', String(now));
              await AsyncStorage.removeItem('justCheckedIn');
              startTimer(now);
              setIsLoading(false);
              return;
            } else {
              // stale justCheckedIn entry — remove it
              await AsyncStorage.removeItem('justCheckedIn');
            }
          }
        } catch (e) { /* ignore */ }

        // 3) Fallback: use server checkInTime but validate it's from today
        const checkInDate = parseCheckInTime(checkInTime); // may be null
        if (checkInDate && !isNaN(checkInDate.getTime())) {
          // Accept server checkIn only if it's from today (not yesterday)
          const now = new Date();
          const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
          if (checkInDate.getTime() >= startOfToday.getTime()) {
            // valid server time: use it
            const ts = checkInDate.getTime();
            try { await AsyncStorage.setItem('uiTimerStartMs', String(ts)); } catch(e){}
            startTimer(ts);
          } else {
            // server checkInTime is stale (not today) — start from now instead
            const nowMs = Date.now();
            try { await AsyncStorage.setItem('uiTimerStartMs', String(nowMs)); } catch(e){}
            startTimer(nowMs);
          }
        } else {
          // no usable server time — start fresh now
          const nowMs = Date.now();
          try { await AsyncStorage.setItem('uiTimerStartMs', String(nowMs)); } catch(e){}
          startTimer(nowMs);
        }

      } else if (hasCheckedIn && hasCheckedOut) {
        // Checked out: clear timers & show total hours returned by server
        stopTimer();
        try { await AsyncStorage.removeItem('uiTimerStartMs'); await AsyncStorage.removeItem('justCheckedIn'); } catch(e){}
        setTimer(parseTotalHours(response.attendance.totalHours));
      } else {
        // Not checked in at all
        stopTimer();
        try { await AsyncStorage.removeItem('uiTimerStartMs'); await AsyncStorage.removeItem('justCheckedIn'); } catch(e){}
        setTimer({ hours: 0, minutes: 0, seconds: 0 });
      }
    } else {
      // No attendance info
      setAttendanceStatus(null);
      stopTimer();
      try { await AsyncStorage.removeItem('uiTimerStartMs'); await AsyncStorage.removeItem('justCheckedIn'); } catch(e){}
      setTimer({ hours: 0, minutes: 0, seconds: 0 });
    }
  } catch (error) {
    console.error('❌ Error fetching attendance:', error);
  } finally {
    setIsLoading(false);
    if (currentUserData?.site) {
      getCurrentLocation(currentUserData.site);
    }
  }
}, [stopTimer, startTimer, parseCheckInTime, getCurrentLocation, parseTotalHours]);

  const handleAttendanceStatusChange = useCallback((status) => {
      fetchAttendanceStatus();
  }, [fetchAttendanceStatus]);

  // --- 4. FIXED: Check Out API (Clear Timer Immediately) ---
const callCheckOutAPI = useCallback(async () => {
  if (attendanceStatus?.hasCheckedOut) { 
      console.log("User already checked out. Aborting API call.");
      return; 
  }

  const currentData = userData || await checkStoredData();

  const currentLoc = currentLocation || await new Promise(resolve => {
    Geolocation.getCurrentPosition(
      pos => resolve(pos.coords),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 5000 }
    );
  });

  if (!currentData || !currentLoc) {
    Alert.alert('Error', 'User or location data missing. Cannot check out.');
    return;
  }

  try {
    setIsLoading(true);
    const payload = {
      latitude: currentLoc.latitude,
      longitude: currentLoc.longitude,
      shift_id: currentData.shift?.shift_id,
      site_id: currentData.site?.site_id
    };

    const apiResponse = await checkOut(payload);

    if (apiResponse?.status === 'Success' || apiResponse?.message?.includes("Already")) {
      // mark checked out
      await AsyncStorage.setItem('check_status', JSON.stringify('checkedOut'));

      // CRITICAL: remove any stored timer start so next check-in starts fresh
      try {
        await AsyncStorage.removeItem('uiTimerStartMs');
        await AsyncStorage.removeItem('justCheckedIn');
      } catch (e) {}

      Alert.alert('Success', 'Checked Out Successfully!');
      // refresh UI
      fetchAttendanceStatus();
    } else {
      Alert.alert('Error', apiResponse?.message || 'Check-out API failed.');
    }
  } catch (error) {
    Alert.alert('Error', 'Failed to communicate with the server for check-out.');
  } finally {
    setIsLoading(false);
  }
}, [userData, currentLocation, fetchAttendanceStatus, attendanceStatus]);

  // --- 5. FIXED: Auto-Checkout Logic (Transition Only) ---
 

  // ... Rest of the UI code remains the same ...

  const handleAttendanceAction = async () => {
    const currentUserData = userData || await checkStoredData();
    if (!currentUserData?.site) {
        Alert.alert('Error', 'Site data is missing. Please re-login.');
        return;
    }

    const shouldCheckIn = !attendanceStatus?.hasCheckedIn || attendanceStatus?.hasCheckedOut;
    const action = shouldCheckIn ? 'checkin' : 'checkout';

    if (action === 'checkout') {
      if (attendanceStatus?.hasCheckedIn && !isInsideOffice) {
        Alert.alert(
          'Confirm Check Out',
          `You are outside ${sitefetch}'s radius. Do you want to check out now?`,
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Check Out', onPress: callCheckOutAPI, style: 'destructive' }
          ]
        );
        return;
      }
    }
    
    navigation.navigate('QRScanScreen', { 
        action: action,
        geofence: {
          center: { latitude: currentUserData.site.latitude, longitude: currentUserData.site.longitude },
          radius: currentUserData.site.geofencingDistance || 20
        },
        siteName: currentUserData.site.siteName,
        userData: currentUserData
    });
  };

  const checkStoredData = async () => {
    try {
      const userDataString = await AsyncStorage.getItem('userData');
      const data = userDataString ? JSON.parse(userDataString) : null;
      setRole(data?.role || '')
      setUserData(data);
      if (data) setUserName(data.name || 'User');
      return data;
    } catch (error) { return null; }
  };

  useEffect(() => {
    fetchAttendanceStatus();
    geofenceService.setStatusChangeCallback(handleAttendanceStatusChange);
    return () => {
        stopTimer();
        geofenceService.setStatusChangeCallback(null); 
    };
  }, [fetchAttendanceStatus, stopTimer, handleAttendanceStatusChange]);

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      fetchAttendanceStatus();
    });
    return unsubscribe;
  }, [navigation, fetchAttendanceStatus]);

  const formatTime = (num) => String(num).padStart(2, '0');
  const todayFormatted = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' });
  
  const getStatusText = () => {
    if (!attendanceStatus) return 'LOADING...';
    if (attendanceStatus.hasCheckedIn && attendanceStatus.hasCheckedOut) return 'CHECKED OUT';
    if (attendanceStatus.hasCheckedIn && !attendanceStatus.hasCheckedOut) return 'CHECKED IN';
    return 'NOT CHECKED IN';
  };

  const getStatusColor = () => {
    const status = getStatusText();
    if (status === 'CHECKED IN') return '#4CAF50';
    if (status === 'CHECKED OUT') return '#FF6B6B';
    return '#666';
  };

  const getButtonText = () => {
    if (!attendanceStatus) return 'Check In';
    if (attendanceStatus.hasCheckedIn && !attendanceStatus.hasCheckedOut) return 'Check Out';
    return 'Check In';
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar translucent backgroundColor="transparent" barStyle="light-content" />
      <View style={styles.container}>
        <View style={styles.headerWrapper} onLayout={(e) => setHeaderHeight(e.nativeEvent.layout.height)}>
          <View style={styles.headerTop}>
            <Image source={headerTop} style={styles.headerTopImage} resizeMode="cover" />
            <TouchableOpacity style={styles.userInfoNew} onPress={() => navigation.navigate('MyProfile')}>
              <Image source={require('../assets/profile_updated.png')} style={styles.avatarNew} />
              <View>
                <Text style={styles.greetingNew}>Good Morning !!!</Text>
                <Text style={styles.nameNew}>{userName}</Text>
              </View>
            </TouchableOpacity>
            <View style={styles.headerIconsNew}>
              <TouchableOpacity style={styles.iconBubble} onPress={() => navigation.navigate('Notifications')}>
                <Ionicons name="notifications-outline" size={28} color="#ffffffff" />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        <ScrollView 
          style={styles.scrollView} 
          contentContainerStyle={[styles.scrollContent]}
          refreshControl={<RefreshControl refreshing={isLoading} onRefresh={fetchAttendanceStatus} colors={['#073452']} />}
        >
          <View style={styles.statusCard}>
            <Text style={styles.statusTitle}>Current Status</Text>
            <View style={[styles.statusBadge, { backgroundColor: getStatusColor() }]}>
              <Text style={styles.statusBadgeText}>{getStatusText()}</Text>
            </View>
            {sitefetch ? <Text style={styles.siteText}>Site: {sitefetch}</Text> : <Text style={styles.siteErrorText}>Site: Not Available</Text>}
          </View>

          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.sectionTitle}>Today's Attendance</Text>
              <Text style={styles.date}>{todayFormatted}</Text>
            </View>
            <Text style={styles.workLabel}>Working Time</Text>
            {(attendanceStatus?.hasCheckedIn || attendanceStatus?.hasCheckedOut) && (
              <View style={styles.timerRow}>
                  <Text style={styles.timerText}>{formatTime(timer.hours)}</Text>
                  <Text style={styles.timerColon}>:</Text>
                  <Text style={styles.timerText}>{formatTime(timer.minutes)}</Text>
                  <Text style={styles.timerColon}>:</Text>
                  <Text style={styles.timerText}>{formatTime(timer.seconds)}</Text>
              </View>
            )}

            <TouchableOpacity
              style={[ styles.attendanceButton ]}
              onPress={handleAttendanceAction}
              activeOpacity={0.9}
            >
              <Image
                source={ getButtonText() === 'Check In' ? checkInImg : checkOutImg }
                style={styles.actionImageLarge}
                resizeMode="contain"
              />
            </TouchableOpacity>

            <View style={styles.timeInfoContainer}>
                {attendanceStatus?.checkInTime && <Text style={styles.timeInfoText}>Check In: {attendanceStatus.checkInTime}</Text>}
                {attendanceStatus?.checkOutTime && <Text style={styles.timeInfoText}>Check Out: {attendanceStatus.checkOutTime}</Text>}
            </View>

            <View style={styles.locationInfo}>
              {currentLocation && userData?.site && (
                <Text style={styles.distanceText}>
                  Distance: {distanceFromOffice.toFixed(2)}m from {userData.site.siteName} ({isInsideOffice ? 'Inside' : 'Outside'})
                </Text>
              )}
            </View>
          </View>
        </ScrollView>

           {/* Bottom Navigation */}
               {role == "manager" || role == "supervisor" ? (
                 <View style={styles.bottomNav}>
                   {['Home', 'Attendance', 'Report', 'Leave', 'Clocking', 'Points'].map((tab) => (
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
                             ? (tab === 'Home' ? 'home'
                               : tab === 'Attendance' ? 'calendar'
                               : tab === 'Report' ? 'bar-chart'
                               : tab === 'Leave' ? 'document-text'
                               : tab === 'Clocking' ? 'qr-code'
                               : tab === 'Points' ? 'location'
                               : 'location')
                             : (tab === 'Home' ? 'home-outline'
                               : tab === 'Attendance' ? 'calendar-outline'
                               : tab === 'Report' ? 'bar-chart-outline'
                               : tab === 'Leave' ? 'document-text-outline'
                               : tab === 'Clocking' ? 'qr-code-outline'
                               : tab === 'Points' ? 'location-outline'
                               : 'location-outline')
                         }
                         size={24}
                         color={currentTab === tab ? '#073452' : '#888'}
                       />
                       <Text style={[styles.navText, currentTab === tab && styles.navTextActive]}>
                         {tab}
                       </Text>
                     </TouchableOpacity>
                   ))}
                 </View>
               ) : (
                 <View style={styles.bottomNav}>
                   {['Home', 'Attendance', 'Report', 'Leave', 'Clocking'].map((tab) => (
                     <TouchableOpacity
                       key={tab}
                       style={styles.navItem}
                       onPress={() => {
                         setCurrentTab(tab);
                         if (tab === 'Clocking') {
                           navigation.navigate('ClockingListScreen');
                         } else if (tab !== 'Home') {
                           navigation.navigate(tab);
                         }
                       }}
                     >
                       <Ionicons
                         name={
                           currentTab === tab
                             ? (tab === 'Home' ? 'home'
                               : tab === 'Attendance' ? 'calendar'
                               : tab === 'Report' ? 'bar-chart'
                               : tab === 'Leave' ? 'document-text'
                               : tab === 'Clocking' ? 'qr-code'
                               : 'location')
                             : (tab === 'Home' ? 'home-outline'
                               : tab === 'Attendance' ? 'calendar-outline'
                               : tab === 'Report' ? 'bar-chart-outline'
                               : tab === 'Leave' ? 'document-text-outline'
                               : tab === 'Clocking' ? 'qr-code-outline'
                               : 'location-outline')
                         }
                         size={24}
                         color={currentTab === tab ? '#073452' : '#888'}
                       />
                       <Text style={[styles.navText, currentTab === tab && styles.navTextActive]}>
                         {tab}
                       </Text>
                     </TouchableOpacity>
                   ))}
                 </View>
               )}
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#f8f8f8' },
  container: { flex: 1, backgroundColor: '#f8f8f8' },
  headerWrapper: { backgroundColor: 'transparent', zIndex: 20 },
  headerTop: { height: 200, paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight || 24 : 8, paddingHorizontal: 16,  paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    position: 'relative' },
  headerTopImage: { ...StyleSheet.absoluteFillObject, width: undefined, height: undefined },
  userInfoNew: { flexDirection: 'row', alignItems: 'center', zIndex: 30, marginTop: 6 },
  avatarNew: { width: 42, height: 42, borderRadius: 24, marginRight: 10, borderWidth: 2, borderColor: 'rgba(255,255,255,0.15)' },
  greetingNew: { color: '#fff', fontSize: 14, opacity: 0.95 },
  nameNew: { color: '#fff', fontSize: 16, fontWeight: '700' },
  headerIconsNew: { flexDirection: 'row', alignItems: 'center', zIndex: 30, marginTop: 6 },
  iconBubble: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', marginLeft: 10 },
  scrollView: { flex: 1 },
  scrollContent: { paddingBottom: 20 },
  statusCard: { backgroundColor: '#fff', marginHorizontal: 16, marginTop: 8, padding: 20, borderRadius: 16, alignItems: 'center', elevation: 4 },
  statusTitle: { fontSize: 16, fontWeight: 'bold', marginBottom: 12, color: '#333' },
  statusBadge: { paddingHorizontal: 20, paddingVertical: 10, borderRadius: 20, marginBottom: 8 },
  statusBadgeText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  siteText: { fontSize: 12, color: '#4CAF50', marginTop: 4, fontWeight: '500' },
  siteErrorText: { fontSize: 12, color: '#FF6B6B', marginTop: 4, fontWeight: '500' },
  card: { backgroundColor: '#fff', margin: 16, padding: 20, borderRadius: 16, elevation: 4 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  sectionTitle: { fontSize: 18, fontWeight: 'bold', color: '#333' },
  date: { fontSize: 14, color: '#666' },
  workLabel: { textAlign: 'center', fontSize: 16, color: '#666', marginBottom: 20, fontWeight: '500' },
  timerRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  timerText: { backgroundColor: '#ffebe6', paddingHorizontal: 16, paddingVertical: 12, borderRadius: 12, fontSize: 20, fontWeight: 'bold', minWidth: 60, textAlign: 'center', color: '#333' },
  timerColon: { fontSize: 20, fontWeight: 'bold', marginHorizontal: 8, color: '#333' },
  attendanceButton: { alignItems: 'center', justifyContent: 'center', paddingVertical: 8, paddingHorizontal: 16, borderRadius: 12, marginBottom: 16 },
  actionImageLarge: { width: 220, height: 220 },
  timeInfoContainer: { alignItems: 'center', marginBottom: 10, borderBottomWidth: 1, borderBottomColor: '#eee', paddingBottom: 10 },
  timeInfoText: { fontSize: 12, color: '#666', marginTop: 2 },
  locationInfo: { alignItems: 'center' },
  distanceText: { textAlign: 'center', fontSize: 12, color: '#999' },
  bottomNav: { flexDirection: 'row', backgroundColor: '#fff', paddingVertical: 12, borderTopWidth: 1, borderTopColor: '#ddd', elevation: 8 },
  navItem: { alignItems: 'center', flex: 1 },
  navText: { fontSize: 12, marginTop: 4, color: '#888', fontWeight: '500' },
  navTextActive: { color: '#073452', fontWeight: 'bold' }
});

export default HomeScreen;