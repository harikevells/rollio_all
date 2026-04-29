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

const { width, height } = Dimensions.get('window');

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
  const scrollViewRef = useRef(null);
  const insets = useSafeAreaInsets();

  // ... (keep all your existing functions like requestLocationPermission, getCurrentLocation, etc.)

  // 🔘 Manual Check-In
  const handleCheckIn = async () => {
    // ... (keep your existing handleCheckIn code)
  };

  // 🔴 Manual Check-Out
  const handleCheckout = async () => {
    // ... (keep your existing handleCheckout code)
  };

  // ... (keep all your existing useEffect hooks and other functions)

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
          {/* Service Status Indicator */}
          <View style={styles.serviceStatusContainer}>
            <View style={styles.statusRow}>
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
            </Text>
            
            {/* Current Status Indicator */}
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
              data={attendanceSummary?.workingHistory?.slice(0, 5) ?? []} // Show only last 5 records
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
          {__DEV__ && (
            <View style={styles.debugPanel}>
              <Text style={styles.debugTitle}>Debug Information</Text>
              <Text style={styles.debugText}>Auto Mode: {autoMode ? 'ON' : 'OFF'}</Text>
              <Text style={styles.debugText}>Service Status: {serviceStatus}</Text>
              <Text style={styles.debugText}>Check Status: {checkStatus}</Text>
              <Text style={styles.debugText}>Location: {location.latitude.toFixed(6)}, {location.longitude.toFixed(6)}</Text>
              <Text style={styles.debugText}>Timer: {formatTime(timer.hours)}:{formatTime(timer.minutes)}:{formatTime(timer.seconds)}</Text>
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
    marginTop: 10,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 5,
  },
  serviceStatusText: {
    fontWeight: '600',
    fontSize: 14,
    color: '#333',
  },
  statusIndicator: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusIndicatorText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: 'bold',
  },
  serviceStatusSubtext: {
    fontSize: 12,
    color: '#666',
    marginBottom: 8,
  },
  currentStatusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
  },
  currentStatusText: {
    fontSize: 12,
    color: '#666',
    fontWeight: '500',
  },
  
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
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
    padding: 16,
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
    marginTop: 24,
    marginBottom: 20,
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