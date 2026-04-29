import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  Alert,
  ScrollView,
  ActivityIndicator,
  Linking,
  RefreshControl
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import Geolocation from '@react-native-community/geolocation';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getTodayAttendance } from '../services/api';

const HomeScreen = ({ navigation }) => {
  const [currentTab, setCurrentTab] = useState('Home');
  const [timer, setTimer] = useState({ hours: 0, minutes: 0, seconds: 0 });
  const timerIntervalRef = useRef(null); // Ref to hold the interval ID
  const [attendanceStatus, setAttendanceStatus] = useState(null);
  const [userName, setUserName] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [currentLocation, setCurrentLocation] = useState(null);
  const [isInsideOffice, setIsInsideOffice] = useState(false);
  const [userData, setUserData] = useState(null);
  const [distanceFromOffice, setDistanceFromOffice] = useState(0);
  const [role, setRole] = useState('')

  // Helper to parse date string "DD-MM-YYYY HH:mm A" into a Date object
  const parseCheckInTime = useCallback((timeString) => {
    if (!timeString) return null;
    
    const parts = timeString.match(/(\d{2})-(\d{2})-(\d{4})\s(\d{1,2}):(\d{2})\s(AM|PM)/i);
    if (!parts) {
        console.warn("Could not parse time string:", timeString);
        return null;
    }
    
    let [, day, month, year, hour, minute, ampm] = parts;
    
    let h = parseInt(hour, 10);
    if (ampm.toLowerCase() === 'pm' && h < 12) {
        h += 12;
    } else if (ampm.toLowerCase() === 'am' && h === 12) {
        h = 0; 
    }
    
    // Date constructor: new Date(year, monthIndex, day, hours, minutes)
    return new Date(year, month - 1, day, h, minute);
  }, []);

  // 🚀 NEW HELPER FUNCTION: Parses "HH:mm:ss" into timer object
  const parseTotalHours = useCallback((totalHoursString) => {
    const defaultTime = { hours: 0, minutes: 0, seconds: 0 };
    if (!totalHoursString) return defaultTime;
    
    const parts = totalHoursString.split(':');
    if (parts.length !== 3) {
      console.warn("Invalid totalHours format:", totalHoursString);
      return defaultTime;
    }
    
    const [hours, minutes, seconds] = parts.map(p => parseInt(p, 10));
    
    if (isNaN(hours) || isNaN(minutes) || isNaN(seconds)) {
      return defaultTime;
    }

    return { hours, minutes, seconds };
  }, []);
  // -----------------------------------------------------------

  // Calculate distance between two coordinates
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

  // Check if user is inside geofence
  const checkGeofence = useCallback((userLat, userLng, officeLat, officeLng, radius = 100) => {
    const distance = calculateDistance(userLat, userLng, officeLat, officeLng);
    setDistanceFromOffice(distance);
    return distance <= radius;
  }, []);

  // Get current location - UPDATED CONFIGURATION FOR ROBUSTNESS
  const getCurrentLocation = useCallback(() => {
    return new Promise((resolve, reject) => {
      Geolocation.getCurrentPosition(
        (position) => {
          const { latitude, longitude, accuracy } = position.coords;
          console.log('📍 Location obtained:', { latitude, longitude, accuracy });
          resolve({ latitude, longitude, accuracy });
        },
        (error) => {
          console.error('📍 Location error:', error);
          reject(error);
        },
        { 
          enableHighAccuracy: true, 
          // INCREASE TIMEOUT for better chance of success
          timeout: 30000, 
          // Set maximumAge to allow a recent cached location
          maximumAge: 60000 
        }
      );
    });
  }, []);

  // Timer functions - Uses real time elapsed since startTimeMs
  const stopTimer = useCallback(() => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    // Crucially, reset the display timer state when stopping
    setTimer({ hours: 0, minutes: 0, seconds: 0 }); 
  }, []);

 const startTimer = useCallback((startTimeMs) => {
    // 1. Clear any existing timer before starting a new one
    if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
    }

    // 🚩 Defensive: If startTimeMs is not a valid number, reset timer and return
    if (!startTimeMs || isNaN(startTimeMs)) {
        console.warn('⏱️ Invalid startTimeMs for timer:', startTimeMs);
        setTimer({ hours: 0, minutes: 0, seconds: 0 });
        return;
    }

    const calculateTime = () => {
        const now = Date.now();
        const elapsedMs = now - startTimeMs;

        if (elapsedMs < 0) return setTimer({ hours: 0, minutes: 0, seconds: 0 });

        const totalSeconds = Math.floor(elapsedMs / 1000);
        const hours = Math.floor(totalSeconds / 3600);
        const minutes = Math.floor((totalSeconds % 3600) / 60);
        const seconds = totalSeconds % 60;

        setTimer({ hours, minutes, seconds });
    };

    calculateTime(); // Set initial time immediately

    timerIntervalRef.current = setInterval(calculateTime, 1000);
}, []);

  // Fetch attendance status (Updated for robustness)
// Fetch attendance status (Updated for robustness + "start from 0" fix)
const fetchAttendanceStatus = useCallback(async () => {
  stopTimer();
  try {
    setIsLoading(true);
    const response = await getTodayAttendance();
    console.log('📊 Today attendance response:', response);

    if (response.attendance) {
      setAttendanceStatus(response.attendance);

      const { hasCheckedIn, hasCheckedOut, checkInTime, totalHours } = response.attendance;

      if (hasCheckedIn && !hasCheckedOut) {
        // 1) Try to resume from UI-saved start time first
        try {
          const storedUiStart = await AsyncStorage.getItem('uiTimerStartMs');
          if (storedUiStart) {
            const uiStartMs = parseInt(storedUiStart, 10);
            if (!isNaN(uiStartMs)) {
              console.log('⏱️ Resuming timer from stored uiTimerStartMs:', new Date(uiStartMs).toISOString());
              startTimer(uiStartMs);
              return; // we've started timer from UI timestamp; done
            } else {
              // corrupt value -> remove
              await AsyncStorage.removeItem('uiTimerStartMs');
            }
          }
        } catch (err) {
          console.warn('Error reading uiTimerStartMs:', err);
        }

        // 2) If no uiTimerStartMs, check one-time flag (set immediately after QR check-in)
        let usedOneTimeFlag = false;
        try {
          const justCheckedInStr = await AsyncStorage.getItem('justCheckedIn');
          if (justCheckedInStr) {
            const justCheckedInTs = parseInt(justCheckedInStr, 10);
            const nowMs = Date.now();
            const age = nowMs - justCheckedInTs;
            const FLAG_VALID_MS = 2 * 60 * 1000; // 2 minutes

            if (!isNaN(justCheckedInTs) && age >= 0 && age <= FLAG_VALID_MS) {
              // Use now so UI starts from 00:00:00
              await AsyncStorage.setItem('uiTimerStartMs', String(nowMs));
              startTimer(nowMs);
              usedOneTimeFlag = true;
              console.log('⏱️ Using justCheckedIn flag -> start timer from 0.');
            }

            // consume the flag
            await AsyncStorage.removeItem('justCheckedIn');
          }
        } catch (flagErr) {
          console.warn('Flag check error:', flagErr);
        }

        if (usedOneTimeFlag) return;

        // 3) Fallback: use server time (parse checkInTime)
        const checkInDate = parseCheckInTime(checkInTime);
        if (checkInDate && !isNaN(checkInDate.getTime())) {
          const serverStartMs = checkInDate.getTime();
          // Persist serverStartMs so subsequent resumes use same baseline
          try {
            await AsyncStorage.setItem('uiTimerStartMs', String(serverStartMs));
          } catch (err) {
            console.warn('Could not persist serverStartMs as uiTimerStartMs:', err);
          }
          startTimer(serverStartMs);
          console.log('⏱️ Starting timer from server time:', checkInDate.toISOString());
        } else {
          console.warn('⏱️ Could not parse checkInTime. No timer started.', checkInTime);
          setTimer({ hours: 0, minutes: 0, seconds: 0 });
        }

      } else if (hasCheckedIn && hasCheckedOut) {
        // Checked out -> show fixed totalHours and cleanup UI start timestamp
        try {
          await AsyncStorage.removeItem('uiTimerStartMs');
          await AsyncStorage.removeItem('justCheckedIn');
        } catch (err) { /* ignore */ }

        // If server returns totalHours string "HH:mm:ss", you already parse and display it
        setTimer(parseTotalHours(response.attendance.totalHours));
      } else {
        // Not checked in
        setTimer({ hours: 0, minutes: 0, seconds: 0 });
        try {
          await AsyncStorage.removeItem('uiTimerStartMs');
          await AsyncStorage.removeItem('justCheckedIn');
        } catch (err) {}
      }

    } else {
      setAttendanceStatus(null);
      setTimer({ hours: 0, minutes: 0, seconds: 0 });
      try {
        await AsyncStorage.removeItem('uiTimerStartMs');
        await AsyncStorage.removeItem('justCheckedIn');
      } catch (err) {}
    }
  } catch (error) {
    console.error('❌ Error fetching attendance:', error);
    setAttendanceStatus(null);
    setTimer({ hours: 0, minutes: 0, seconds: 0 });
  } finally {
    setIsLoading(false);
  }
}, [stopTimer, startTimer, parseCheckInTime]);




  // Handle Check In/Out (Logic remains the same)
  const handleAttendanceAction = async () => {
    try {
      setIsLoading(true);
      const location = await getCurrentLocation();
      setCurrentLocation(location);
      // console.log('Current location for attendance action:', location);
      
      const currentUserData = userData || await checkStoredData();
            console.log('Current location for attendance action:', currentUserData);

      
      if (!currentUserData?.site) {
        Alert.alert(
          'Site Information Issue', 
          'Site data is missing. Please re-login or check your account setup.',
          [{ text: 'OK', style: 'cancel' }]
        );
        return;
      }

      const officeLat = currentUserData.site.latitude;
      const officeLng = currentUserData.site.longitude;
      const geofenceRadius = currentUserData.site.geofencingDistance || 20;
      
      const inside = checkGeofence(
        location.latitude, 
        location.longitude, 
        officeLat, 
        officeLng, 
        geofenceRadius
      );
      
      setIsInsideOffice(inside);

      const shouldCheckIn = !attendanceStatus?.hasCheckedIn || attendanceStatus?.hasCheckedOut;
      const action = shouldCheckIn ? 'checkin' : 'checkout';

      if (!inside && action === 'checkin') {
        Alert.alert(
          'Cannot Check In', 
          `You must be inside the office radius (${geofenceRadius}m) to check in.\n\nCurrent distance: ${distanceFromOffice.toFixed(2)}m\nSite: ${currentUserData.site.siteName}`
        );
        return;
      }

      navigation.navigate('QRScanScreen', { 
        action: action,
        currentLocation: location,
        geofence: {
          center: { latitude: officeLat, longitude: officeLng },
          radius: geofenceRadius
        },
        siteName: currentUserData.site.siteName,
        userData: currentUserData
      });

    } catch (error) {
      console.error('❌ Location error in handleAttendanceAction:', error);
      if (error.code === 1) {
        Alert.alert(
          'Location Permission Required',
          'Please enable location services to check in/out.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Settings', onPress: () => Linking.openSettings() }
          ]
        );
      } else {
        Alert.alert('Error', 'Failed to perform attendance action. Check console for details.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const checkStoredData = async () => {
    try {
      const userDataString = await AsyncStorage.getItem('userData');
      const userData = userDataString ? JSON.parse(userDataString) : null;
      setRole(userData?.role || '')
      
      setUserData(userData);
      if (userData) {
        setUserName(userData.name || 'User');
      }
      return userData;
    } catch (error) {
      console.error('❌ Debug data error:', error);
      return null;
    }
  };

  const forceRefreshUserData = async () => {
    try {
      await AsyncStorage.clear();
      Alert.alert(
        'Storage Cleared',
        'Please log in again to refresh your data.',
        [
          { 
            text: 'OK', 
            onPress: () => navigation.navigate('Login')
          }
        ]
      );
    } catch (error) {
      console.error('Clear storage error:', error);
    }
  };

  // Load data effects (Remain the same)
  useEffect(() => {
    checkStoredData();
    fetchAttendanceStatus();
    return () => stopTimer();
  }, [fetchAttendanceStatus, stopTimer]); // Added stopTimer to dependency array

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      // 🚀 Re-fetch attendance status and restart timer on screen focus (return from QRScan)
      fetchAttendanceStatus();
      checkStoredData();
    });
    return unsubscribe;
  }, [navigation, fetchAttendanceStatus]);

  const formatTime = (num) => String(num).padStart(2, '0');
  const todayFormatted = new Date().toLocaleDateString('en-GB', { 
    day: '2-digit', 
    month: 'long', 
    year: 'numeric' 
  });

  const getStatusText = () => {
    if (!attendanceStatus) return 'LOADING...';
    
    if (attendanceStatus.hasCheckedIn && attendanceStatus.hasCheckedOut) {
      return 'CHECKED OUT';
    } else if (attendanceStatus.hasCheckedIn && !attendanceStatus.hasCheckedOut) {
      return 'CHECKED IN';
    } else {
      return 'NOT CHECKED IN';
    }
  };

  const getButtonText = () => {
    if (!attendanceStatus) return 'Check In';
    
    if (attendanceStatus.hasCheckedIn && !attendanceStatus.hasCheckedOut) {
      return 'Check Out';
    } else {
      return 'Check In';
    }
  };

  const getButtonColor = () => {
    if (!attendanceStatus) return '#4CAF50';
    
    if (attendanceStatus.hasCheckedIn && !attendanceStatus.hasCheckedOut) {
      return '#FF6B6B';
    } else {
      return '#4CAF50';
    }
  };

  const getStatusColor = () => {
    const status = getStatusText();
    if (status === 'CHECKED IN') return '#4CAF50';
    if (status === 'CHECKED OUT') return '#FF6B6B';
    return '#666';
  };
  
  // 🚀 Logic to determine which time (live or static) to display
 const displayTime = (() => {
  if (!attendanceStatus) return null;

  if (attendanceStatus.hasCheckedIn && attendanceStatus.hasCheckedOut) {
    // Display fixed totalHours when checked out
    return parseTotalHours(attendanceStatus.totalHours);
  } else if (attendanceStatus.hasCheckedIn && !attendanceStatus.hasCheckedOut) {
    // Display live timer when checked in
    return timer;
  } else {
    // Don't show timer if not checked in
    return null;
  }
})();
  // ------------------------------------------

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.userInfo} onPress={() => navigation.navigate('MyProfile')}>
          <Image source={require('../assets/profileuser.png')} style={styles.avatar} />
          <View>
            <Text style={styles.greeting}>Good Morning!</Text>
            <Text style={styles.name}>{userName}</Text>
            {/* <Text style={styles.employeeId}>{userData?.employeeId || ''}</Text> */}
          </View>
        </TouchableOpacity>
        <View style={styles.headerIcons}>
          {/* <TouchableOpacity onPress={() => navigation.navigate('MyShift')} style={styles.iconSpacing}>
            <Ionicons name="calendar-outline" size={24} color="#fff" />
          </TouchableOpacity> */}
          <TouchableOpacity onPress={() => navigation.navigate('Notifications')}>
            <Ionicons name="notifications-outline" size={24} color="#fff" />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView 
        style={styles.scrollView} 
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isLoading}
            onRefresh={() => {
              fetchAttendanceStatus();
              checkStoredData();
            }}
            colors={['#073452']}
          />
        }
      >
        {/* Current Status */}
        <View style={styles.statusCard}>
          <Text style={styles.statusTitle}>Current Status</Text>
          <View style={[styles.statusBadge, { backgroundColor: getStatusColor() }]}>
            <Text style={styles.statusBadgeText}>{getStatusText()}</Text>
          </View>
          {userData?.site ? (
            <Text style={styles.siteText}>Site: {userData.site.siteName}</Text>
          ) : (
            <Text style={styles.siteErrorText}>Site: Not Available</Text>
          )}
        </View>

        {/* Today's Attendance Card */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.sectionTitle}>Today's Attendance</Text>
            <Text style={styles.date}>{todayFormatted}</Text>
          </View>

          <Text style={styles.workLabel}>Working Time</Text>
          
          {/* 🚀 UNIFIED TIMER DISPLAY 🚀 */}
          {/* {console.log('⏱️ Display Time:', displayTime)} */}
         {displayTime && (
  <View style={styles.timerRow}>
    <Text style={styles.timerText}>{formatTime(displayTime.hours)}</Text>
    <Text style={styles.timerColon}>:</Text>
    <Text style={styles.timerText}>{formatTime(displayTime.minutes)}</Text>
    <Text style={styles.timerColon}>:</Text>
    <Text style={styles.timerText}>{formatTime(displayTime.seconds)}</Text>
  </View>
)}
          {/* ------------------------------------------ */}

          <TouchableOpacity
            style={[
              styles.attendanceButton,
              { backgroundColor: getButtonColor() }
            ]}
            onPress={handleAttendanceAction}
            disabled={isLoading}
          >
            {isLoading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Ionicons 
                  name={getButtonText() === 'Check In' ? "log-in-outline" : "log-out-outline"} 
                  size={20} 
                  color="#fff" 
                  style={styles.buttonIcon} 
                />
                <Text style={styles.buttonText}>{getButtonText()}</Text>
              </>
            )}
          </TouchableOpacity>
          
          {/* Display Check In/Out Times */}
          <View style={styles.timeInfoContainer}>
              {attendanceStatus?.checkInTime && (
                  <Text style={styles.timeInfoText}>
                      Check In: {attendanceStatus.checkInTime}
                  </Text>
              )}
              {attendanceStatus?.checkOutTime && (
                  <Text style={styles.timeInfoText}>
                      Check Out: {attendanceStatus.checkOutTime}
                  </Text>
              )}
          </View>

          <View style={styles.locationInfo}>
            {/* <Text style={styles.locationText}>
              Location: {isInsideOffice ? 'Inside office' : 'Outside office'}
            </Text> */}
            {currentLocation && userData?.site && (
              <Text style={styles.distanceText}>
                Distance: {distanceFromOffice.toFixed(2)}m from {userData.site.siteName}
              </Text>
            )}
          </View>
        </View>

        {/* Debug Information */}
        <View style={styles.debugCard}>
          <Text style={styles.debugTitle}>Debug Information</Text>
          <Text style={styles.debugText}>
            Attendance Status: {attendanceStatus ? JSON.stringify(attendanceStatus, null, 2) : 'Loading...'}
          </Text>
          <Text style={styles.debugText}>
            Site Name: {userData?.site?.siteName || 'Not available'}
          </Text>
          <Text style={styles.debugText}>
            Timer Running: {!!timerIntervalRef.current ? '✅ Yes' : '❌ No'}
          </Text>
          
          <View style={styles.debugButtons}>
            <TouchableOpacity 
              style={styles.debugButton}
              onPress={checkStoredData}
            >
              <Text style={styles.debugButtonText}>Refresh Data</Text>
            </TouchableOpacity>
            
            <TouchableOpacity 
              style={[styles.debugButton, styles.debugButtonDanger]}
              onPress={forceRefreshUserData}
            >
              <Text style={styles.debugButtonText}>Clear Storage & Re-login</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>

      {/* Bottom Navigation */}
     {role == "manager" || role == "supervisor"? <View style={styles.bottomNav}>
        {['Home', 'Attendance', 'Report', 'Leave', 'Clocking','Points'].map((tab) => (
          <TouchableOpacity 
            key={tab} 
            style={styles.navItem} 
            onPress={() => {
              setCurrentTab(tab);
              if (tab === 'Clocking') {
          navigation.navigate('ClockingScreenList');
        }  else if (tab === 'Points') {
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
              : tab === 'Points' ? 'location' // active icon for Points
              : 'location')
            : (tab === 'Home' ? 'home-outline'
              : tab === 'Attendance' ? 'calendar-outline'
              : tab === 'Report' ? 'bar-chart-outline'
              : tab === 'Leave' ? 'document-text-outline'
              : tab === 'Clocking' ? 'qr-code-outline'
              : tab === 'Points' ? 'location-outline' // outline icon for Points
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
      </View>:<View style={styles.bottomNav}>
        {['Home', 'Attendance', 'Report', 'Leave','Points'].map((tab) => (
          <TouchableOpacity 
            key={tab} 
            style={styles.navItem} 
            onPress={() => {
              setCurrentTab(tab);
              if (tab === 'Points') {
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
              : tab === 'Points' ? 'location' // active icon for Points
              : 'location')
            : (tab === 'Home' ? 'home-outline'
              : tab === 'Attendance' ? 'calendar-outline'
              : tab === 'Report' ? 'bar-chart-outline'
              : tab === 'Leave' ? 'document-text-outline'
              : tab === 'Points' ? 'location-outline' // outline icon for Points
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
      </View>}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#073452' },
  header: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    padding: 20, 
    paddingTop: 50 
  },
  userInfo: { flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 50, height: 50, borderRadius: 25, marginRight: 12 },
  greeting: { color: '#fff', fontSize: 14, opacity: 0.8 },
  name: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  employeeId: { color: '#fff', fontSize: 12, opacity: 0.7 },
  headerIcons: { flexDirection: 'row', alignItems: 'center' },
  iconSpacing: { marginRight: 16 },
  
  scrollView: { flex: 1, backgroundColor: '#f8f8f8' },
  scrollContent: { paddingBottom: 20 },
  
  statusCard: { 
    backgroundColor: '#fff', 
    margin: 16, 
    padding: 20, 
    borderRadius: 16, 
    alignItems: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  statusTitle: { fontSize: 16, fontWeight: 'bold', marginBottom: 12, color: '#333' },
  statusBadge: { paddingHorizontal: 20, paddingVertical: 10, borderRadius: 20, marginBottom: 8 },
  statusBadgeText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  siteText: { fontSize: 12, color: '#4CAF50', marginTop: 4, fontWeight: '500' },
  siteErrorText: { fontSize: 12, color: '#FF6B6B', marginTop: 4, fontWeight: '500' },
  
  card: { 
    backgroundColor: '#fff', 
    margin: 16, 
    padding: 20, 
    borderRadius: 16,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  cardHeader: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center',
    marginBottom: 20 
  },
  sectionTitle: { fontSize: 18, fontWeight: 'bold', color: '#333' },
  date: { fontSize: 14, color: '#666' },
  workLabel: { textAlign: 'center', fontSize: 16, color: '#666', marginBottom: 20, fontWeight: '500' },
  timerRow: { 
    flexDirection: 'row', 
    justifyContent: 'center', 
    alignItems: 'center',
    marginBottom: 16 
  },
  timerText: { 
    backgroundColor: '#ffebe6', 
    paddingHorizontal: 16, 
    paddingVertical: 12, 
    borderRadius: 12,
    fontSize: 20,
    fontWeight: 'bold',
    minWidth: 60,
    textAlign: 'center',
    color: '#333'
  },
  timerColon: { fontSize: 20, fontWeight: 'bold', marginHorizontal: 8, color: '#333' },
  
  attendanceButton: { 
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    borderRadius: 12,
    marginBottom: 16
  },
  buttonIcon: { marginRight: 8 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  
  timeInfoContainer: { 
    alignItems: 'center', 
    marginBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
    paddingBottom: 10
  },
  timeInfoText: {
      fontSize: 12,
      color: '#666',
      marginTop: 2,
  },
  
  locationInfo: { alignItems: 'center' },
  locationText: { textAlign: 'center', fontSize: 14, color: '#666', marginBottom: 4 },
  distanceText: { textAlign: 'center', fontSize: 12, color: '#999' },
  
  debugCard: {
    backgroundColor: '#fff',
    margin: 16,
    padding: 16,
    borderRadius: 12,
    borderColor: '#ff6b6b',
    borderWidth: 1,
  },
  debugTitle: { fontSize: 14, fontWeight: 'bold', color: '#ff6b6b', marginBottom: 8 },
  debugText: { fontSize: 10, color: '#666', marginBottom: 4 },
  debugButtons: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  debugButton: {
    backgroundColor: '#073452',
    padding: 8,
    borderRadius: 6,
    flex: 1,
    marginHorizontal: 4,
    alignItems: 'center'
  },
  debugButtonDanger: {
    backgroundColor: '#ff6b6b',
  },
  debugButtonText: { color: '#fff', fontSize: 10, fontWeight: '500' },
  
  bottomNav: { 
    flexDirection: 'row', 
    backgroundColor: '#fff', 
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#ddd',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  navItem: { alignItems: 'center', flex: 1 },
  navText: { fontSize: 12, marginTop: 4, color: '#888', fontWeight: '500' },
  navTextActive: { color: '#073452', fontWeight: 'bold' }
});

export default HomeScreen;