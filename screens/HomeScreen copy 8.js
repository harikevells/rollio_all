// HomeScreen.js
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
  RefreshControl,
  StatusBar,
  Platform,
  SafeAreaView,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import Geolocation from '@react-native-community/geolocation';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getTodayAttendance } from '../services/api';

// ---- IMAGE IMPORTS ----
// Put these two images in your project's ../assets/ folder
const checkInImg = require('../assets/checkInRollio.png');   // green check-in image
const checkOutImg = require('../assets/checkOutRollio.png');  // red check-out image

// existing header/app images (adjust if your filenames differ)
import headerTop from '../assets/header_updated.png';
// import appLogo from '../assets/applogo.png';
// ----------------------------------------------------

const DEFAULT_HEADER_HEIGHT = 200;

const HomeScreen = ({ navigation }) => {
  const [currentTab, setCurrentTab] = useState('Home');
  const [timer, setTimer] = useState({ hours: 0, minutes: 0, seconds: 0 });
  const timerIntervalRef = useRef(null);
  const [attendanceStatus, setAttendanceStatus] = useState(null);
  const [userName, setUserName] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [currentLocation, setCurrentLocation] = useState(null);
  const [isInsideOffice, setIsInsideOffice] = useState(false);
  const [userData, setUserData] = useState(null);
  const [distanceFromOffice, setDistanceFromOffice] = useState(0);
  const [role, setRole] = useState('');
  const [sitefetch, setsitefetch] = useState('');
  const [headerHeight, setHeaderHeight] = useState(DEFAULT_HEADER_HEIGHT);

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
    return new Date(year, month - 1, day, h, minute);
  }, []);

  const parseTotalHours = useCallback((totalHoursString) => {
    const defaultTime = { hours: 0, minutes: 0, seconds: 0 };
    if (!totalHoursString) return defaultTime;
    const parts = totalHoursString.split(':');
    if (parts.length !== 3) {
      console.warn("Invalid totalHours format:", totalHoursString);
      return defaultTime;
    }
    const [hours, minutes, seconds] = parts.map(p => parseInt(p, 10));
    if (isNaN(hours) || isNaN(minutes) || isNaN(seconds)) return defaultTime;
    return { hours, minutes, seconds };
  }, []);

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

  const checkGeofence = useCallback((userLat, userLng, officeLat, officeLng, radius = 100) => {
    console.log(`📍 Checking geofence: User(${userLat}, ${userLng}) Office(${officeLat}, ${officeLng}) Radius: ${radius}m`);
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
          { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
        );
      });
      const { latitude, longitude } = position.coords;
      const { latitude: officeLat, longitude: officeLng, geofencingDistance: radius = 20 } = siteData;
      setCurrentLocation({ latitude, longitude });
      const inside = checkGeofence(latitude, longitude, officeLat, officeLng, radius);
      setIsInsideOffice(inside);
    } catch (error) {
      console.error('📍 Location error on screen load:', error);
    }
  }, [checkGeofence]);

  const stopTimer = useCallback(() => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    setTimer({ hours: 0, minutes: 0, seconds: 0 });
  }, []);

  const startTimer = useCallback((startTimeMs) => {
    if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
    }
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
    calculateTime();
    timerIntervalRef.current = setInterval(calculateTime, 1000);
  }, []);

  const fetchAttendanceStatus = useCallback(async () => {
    stopTimer();
    let currentUserData = null;
    try {
      setIsLoading(true);
      currentUserData = await checkStoredData();
      const response = await getTodayAttendance();
      console.log('📊 Today attendance response:', response);

      if (response.attendance) {
        setAttendanceStatus(response.attendance);
        console.log('🏢 Site Name:', response.attendance);
        setsitefetch(response.attendance?.siteName);
        const { hasCheckedIn, hasCheckedOut, checkInTime } = response.attendance;

        if (hasCheckedIn && !hasCheckedOut) {
          try {
            const storedUiStart = await AsyncStorage.getItem('uiTimerStartMs');
            if (storedUiStart) {
              const uiStartMs = parseInt(storedUiStart, 10);
              if (!isNaN(uiStartMs)) {
                console.log('⏱️ Resuming timer from stored uiTimerStartMs:', new Date(uiStartMs).toISOString());
                startTimer(uiStartMs);
                return;
              } else {
                await AsyncStorage.removeItem('uiTimerStartMs');
              }
            }
          } catch (err) {
            console.warn('Error reading uiTimerStartMs:', err);
          }

          let usedOneTimeFlag = false;
          try {
            const justCheckedInStr = await AsyncStorage.getItem('justCheckedIn');
            if (justCheckedInStr) {
              const justCheckedInTs = parseInt(justCheckedInStr, 10);
              const nowMs = Date.now();
              const age = nowMs - justCheckedInTs;
              const FLAG_VALID_MS = 2 * 60 * 1000;
              if (!isNaN(justCheckedInTs) && age >= 0 && age <= FLAG_VALID_MS) {
                await AsyncStorage.setItem('uiTimerStartMs', String(nowMs));
                startTimer(nowMs);
                usedOneTimeFlag = true;
                console.log('⏱️ Using justCheckedIn flag -> start timer from 0.');
              }
              await AsyncStorage.removeItem('justCheckedIn');
            }
          } catch (flagErr) {
            console.warn('Flag check error:', flagErr);
          }

          if (usedOneTimeFlag) return;

          const checkInDate = parseCheckInTime(checkInTime);
          if (checkInDate && !isNaN(checkInDate.getTime())) {
            const serverStartMs = checkInDate.getTime();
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
          try {
            await AsyncStorage.removeItem('uiTimerStartMs');
            await AsyncStorage.removeItem('justCheckedIn');
          } catch (err) { /* ignore */ }
          setTimer(parseTotalHours(response.attendance.totalHours));
        } else {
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
      if (currentUserData?.site) {
          getCurrentLocation(currentUserData.site);
      }
    }
  }, [stopTimer, startTimer, parseCheckInTime, getCurrentLocation, parseTotalHours]);

  const handleAttendanceAction = async () => {
    try {
      const currentUserData = userData || await checkStoredData();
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
      const shouldCheckIn = !attendanceStatus?.hasCheckedIn || attendanceStatus?.hasCheckedOut;
      const action = shouldCheckIn ? 'checkin' : 'checkout';
      navigation.navigate('QRScanScreen', { 
        action: action,
        geofence: {
          center: { latitude: officeLat, longitude: officeLng },
          radius: geofenceRadius
        },
        siteName: currentUserData.site.siteName,
        userData: currentUserData
      });
    } catch (error) {
      console.error('❌ Error preparing attendance action:', error);
      Alert.alert('Error', 'Failed to perform attendance action. Check console for details.');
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

  useEffect(() => {
    fetchAttendanceStatus();
    return () => stopTimer();
  }, [fetchAttendanceStatus, stopTimer]);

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

  const getButtonText = () => {
    if (!attendanceStatus) return 'Check In';
    if (attendanceStatus.hasCheckedIn && !attendanceStatus.hasCheckedOut) return 'Check Out';
    return 'Check In';
  };

  const getButtonColor = () => {
    if (!attendanceStatus) return '#4CAF50';
    if (attendanceStatus.hasCheckedIn && !attendanceStatus.hasCheckedOut) return '#FF6B6B';
    return '#4CAF50';
  };

  const getStatusColor = () => {
    const status = getStatusText();
    if (status === 'CHECKED IN') return '#4CAF50';
    if (status === 'CHECKED OUT') return '#FF6B6B';
    return '#666';
  };

  const displayTime = (() => {
    if (!attendanceStatus) return null;
    if (attendanceStatus.hasCheckedIn && attendanceStatus.hasCheckedOut) {
      return parseTotalHours(attendanceStatus.totalHours);
    } else if (attendanceStatus.hasCheckedIn && !attendanceStatus.hasCheckedOut) {
      return timer;
    } else {
      return null;
    }
  })();

  // measure header so we can offset scroll content below curve
  const onHeaderLayout = (e) => {
    const h = e.nativeEvent.layout.height;
    if (h && h > 0) setHeaderHeight(h);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar translucent backgroundColor="transparent" barStyle="light-content" />
      <View style={styles.container}>
        {/* ------------------ New Header (uses 2 images) ------------------ */}
        <View style={styles.headerWrapper} onLayout={onHeaderLayout}>
          <View style={styles.headerTop}>
            <Image source={headerTop} style={styles.headerTopImage} resizeMode="cover" />
            {/* Left: profile + greeting */}
            <TouchableOpacity style={styles.userInfoNew} onPress={() => navigation.navigate('MyProfile')}>
              <Image source={require('../assets/profile_updated.png')} style={styles.avatarNew} />
              <View>
                <Text style={styles.greetingNew}>Good Morning !!!</Text>
                <Text style={styles.nameNew}>{userName}</Text>
              </View>
            </TouchableOpacity>

            {/* Right: small round action icons */}
            <View style={styles.headerIconsNew}>
              <TouchableOpacity style={styles.iconBubble} onPress={() => navigation.navigate('Notifications')}>
                <Ionicons name="notifications-outline" size={28} color="#ffffffff" />
              </TouchableOpacity>
            </View>
          </View>

          {/* Center circular logo overlapping the header */}
          {/* <View style={styles.logoWrap}>
            <Image source={appLogo} style={styles.logoImage} />
          </View> */}
        </View>
        {/* ---------------- end header ---------------- */}

        <ScrollView 
          style={styles.scrollView} 
          contentContainerStyle={[styles.scrollContent]}
          refreshControl={
            <RefreshControl
              refreshing={isLoading}
              onRefresh={fetchAttendanceStatus}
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
            {sitefetch ? (
              <Text style={styles.siteText}>Site: {sitefetch}</Text>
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
            
           {displayTime && (
              <View style={styles.timerRow}>
                  <Text style={styles.timerText}>{formatTime(displayTime.hours)}</Text>
                  <Text style={styles.timerColon}>:</Text>
                  <Text style={styles.timerText}>{formatTime(displayTime.minutes)}</Text>
                  <Text style={styles.timerColon}>:</Text>
                  <Text style={styles.timerText}>{formatTime(displayTime.seconds)}</Text>
              </View>
            )}

            {/* ======= IMAGE-BASED ATTENDANCE BUTTON ======= */}
            <TouchableOpacity
              style={[ styles.attendanceButton ]}
              onPress={handleAttendanceAction}
              accessibilityLabel={getButtonText() === 'Check In' ? 'Check In' : 'Check Out'}
              activeOpacity={0.9}
            >
              <Image
                source={ getButtonText() === 'Check In' ? checkInImg : checkOutImg }
                style={styles.actionImageLarge}
                resizeMode="contain"
              />
            </TouchableOpacity>
            {/* ======= end image button ======= */}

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
              {currentLocation && userData?.site && (
                <Text style={styles.distanceText}>
                  Distance: {distanceFromOffice.toFixed(2)}m from {userData.site.siteName} ({isInsideOffice ? 'Inside' : 'Outside'} radius)
                </Text>
              )}
            </View>
          </View>

          {/* Debug Information */}
          {/* <View style={styles.debugCard}>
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
          </View> */}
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

  /* ---------------- header styles ---------------- */
  headerWrapper: {
    backgroundColor: 'transparent',
    zIndex: 20,
  },
  headerTop: {
    height: DEFAULT_HEADER_HEIGHT,
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight || 24 : 8,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    position: 'relative',
  },
  headerTopImage: {
    ...StyleSheet.absoluteFillObject,
    width: undefined,
    height: undefined,
  },
  userInfoNew: {
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 30,
    marginTop: 6,
  },
  avatarNew: {
    width: 42,
    height: 42,
    borderRadius: 24,
    marginRight: 10,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  greetingNew: { color: '#fff', fontSize: 14, opacity: 0.95 },
  nameNew: { color: '#fff', fontSize: 16, fontWeight: '700' },

  headerIconsNew: {
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 30,
    marginTop: 6,
  },
  iconBubble: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
  },

  logoWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    top: DEFAULT_HEADER_HEIGHT - 90,
    zIndex: 40,
  },
  logoImage: {
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 6,
    borderColor: '#073452',
    backgroundColor: '#fff',
    overflow: 'hidden',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
  },
  /* ---------------- end header styles ---------------- */

  scrollView: { flex: 1 },
  scrollContent: { paddingBottom: 20 },

  statusCard: { 
    backgroundColor: '#fff', 
    marginHorizontal: 16,
    marginTop: 8,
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
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 12,
    marginBottom: 16,
    backgroundColor: 'transparent'
  },

  /* new image style for the circular badge */
  actionImageLarge: {
    width: 220,   // adjust to taste (180-220)
    height: 220,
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

