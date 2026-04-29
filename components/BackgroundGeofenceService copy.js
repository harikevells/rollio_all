import Geolocation from '@react-native-community/geolocation';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { checkIn, checkOut } from '../services/api';

class BackgroundGeofenceService {
  constructor() {
    this.isRunning = false;
    this.watchId = null;
    this.intervalId = null;
    this.lastLocation = null;
    this.autoMode = true; // Default to true
    this.checkInterval = 10000; // Increased to 10 seconds for better battery
    this.onStatusChange = null;
    this.userData = null;
    this.geofence = null;
    this.isChecking = false; // Prevent multiple simultaneous checks
  }

  // Load user data and geofence from storage
  loadUserData = async () => {
    try {
      const userDataString = await AsyncStorage.getItem('userData');
      if (userDataString) {
        this.userData = JSON.parse(userDataString);
        console.log('✅ User data loaded for auto-check:', {
          shiftId: this.userData?.shiftId,
          siteId: this.userData?.siteId
        });
        
        // Load geofence data
        const geofenceData = await AsyncStorage.getItem('geofence_data');
        if (geofenceData) {
          this.geofence = JSON.parse(geofenceData);
          console.log('✅ Geofence data loaded:', this.geofence);
        }
        
        return true;
      } else {
        console.warn('❌ No user data found in storage');
        return false;
      }
    } catch (error) {
      console.warn('Error loading user data:', error);
      return false;
    }
  };

  // Initialize service after login
  initializeAfterLogin = async () => {
    try {
      console.log('🔄 Initializing background service after login...');
      
      // Reset service state first
      this.isRunning = false;
      this.autoMode = true; // Force auto mode to true after login
      
      // Load user data
      const userDataLoaded = await this.loadUserData();
      
      if (!userDataLoaded) {
        console.warn('❌ Cannot initialize service: No user data');
        return false;
      }

      console.log(`🔄 Auto mode after login: ${this.autoMode}`);
      
      // Start service immediately after login
      if (this.autoMode) {
        console.log('🚀 Auto mode enabled, starting service immediately...');
        await this.startBackgroundService();
        return true;
      }
      
      return false;
    } catch (error) {
      console.error('Error initializing after login:', error);
      return false;
    }
  };

  // Start background location tracking
  startBackgroundService = async () => {
    if (this.isRunning) {
      console.log('ℹ️ Background service already running');
      return;
    }

    try {
      console.log('🚀 Starting background geofence service...');
      console.log(`🔧 Auto mode: ${this.autoMode}, Is running: ${this.isRunning}`);
      
      // Load user data first
      const userDataLoaded = await this.loadUserData();
      if (!userDataLoaded) {
        console.warn('❌ Cannot start service: No user data');
        return;
      }
      
      this.isRunning = true;

      // Start periodic checking every 10 seconds (better battery)
      this.intervalId = setInterval(() => {
        this.performLocationCheck();
      }, this.checkInterval);

      // Also start watching position for continuous updates (lower frequency)
      this.watchId = Geolocation.watchPosition(
        (position) => {
          const { latitude, longitude, accuracy } = position.coords;
          this.lastLocation = { latitude, longitude, accuracy };
          console.log('📍 Background location updated:', { 
            latitude, 
            longitude, 
            accuracy: accuracy ? `${accuracy.toFixed(1)}m` : 'Unknown' 
          });
          
          // Use watch position for immediate checks when accuracy is good
          if (accuracy && accuracy < 50) { // Only use if accuracy is better than 50m
            this.handleAutoCheck(this.lastLocation);
          }
        },
        (error) => {
          console.log('Background location error:', error);
        },
        {
          enableHighAccuracy: false,
          distanceFilter: 10, // Increased to 10 meters for battery
          interval: 15000, // 15 seconds
          fastestInterval: 10000,
        }
      );

      console.log('✅ Background service started successfully');
      console.log(`🔧 Service status - Auto: ${this.autoMode}, Running: ${this.isRunning}`);
    } catch (error) {
      console.error('Failed to start background service:', error);
      this.stopBackgroundService();
    }
  };

  // Perform location check with debouncing
  performLocationCheck = async () => {
    console.log(`🔧 performLocationCheck - Auto: ${this.autoMode}, Running: ${this.isRunning}`);
    
    if (!this.autoMode) {
      console.log('🔄 Auto mode disabled, skipping location check');
      return;
    }
    
    if (!this.isRunning) {
      console.log('🔄 Service not running, skipping location check');
      return;
    }

    if (this.isChecking) {
      console.log('🔄 Already checking location, skipping duplicate check');
      return;
    }

    this.isChecking = true;

    try {
      console.log('🕒 Performing scheduled location check...');
      
      // Get current location with better accuracy for checks
      const position = await new Promise((resolve, reject) => {
        Geolocation.getCurrentPosition(
          resolve,
          reject,
          { 
            enableHighAccuracy: true, // Better accuracy for checks
            timeout: 10000, 
            maximumAge: 30000 // Accept locations up to 30 seconds old
          }
        );
      });

      const coords = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy
      };

      this.lastLocation = coords;
      
      // Only proceed if accuracy is reasonable
      if (coords.accuracy && coords.accuracy < 100) {
        await this.handleAutoCheck(coords);
      } else {
        console.warn(`📍 Poor accuracy (${coords.accuracy}m), skipping auto-check`);
      }
      
    } catch (error) {
      console.warn('Location check failed:', error);
      // Use last known location if available and recent
      if (this.lastLocation && this.isLocationRecent()) {
        console.log('🔄 Using last known location for auto-check');
        await this.handleAutoCheck(this.lastLocation);
      }
    } finally {
      this.isChecking = false;
    }
  };

  // Check if last location is recent (within 2 minutes)
  isLocationRecent = () => {
    if (!this.lastLocation?.timestamp) return false;
    return (Date.now() - this.lastLocation.timestamp) < 120000; // 2 minutes
  };

  // Enhanced auto check logic with better geofence handling
  handleAutoCheck = async (coords) => {
    console.log(`🔧 handleAutoCheck - Auto: ${this.autoMode}`);
    
    if (!this.autoMode) {
      console.log('🔄 Auto mode disabled, skipping auto-check');
      return;
    }

    try {
      // Use cached geofence or load from storage
      if (!this.geofence) {
        const geofenceData = await AsyncStorage.getItem('geofence_data');
        if (!geofenceData) {
          console.log('❌ No geofence data found');
          return;
        }
        this.geofence = JSON.parse(geofenceData);
      }

      const currentStatus = await this.getCurrentStatus();
      
      const distance = this.getDistance(coords, this.geofence.center);
      const inside = distance <= this.geofence.radius;

      console.log(`📍 Auto-check: ${distance.toFixed(2)}m from center - Inside: ${inside}, Status: ${currentStatus}`);

      // Add buffer zone to prevent rapid toggling (5 meter buffer)
      const buffer = 5;
      const effectiveInside = distance <= (this.geofence.radius + buffer);

      // Auto Check-in logic
      if (effectiveInside && currentStatus !== 'checkedIn') {
        console.log('✅ Inside geofence - Attempting auto check-in...');
        await this.autoCheckIn(coords);
      } 
      // Auto Check-out logic
      else if (!effectiveInside && currentStatus === 'checkedIn') {
        console.log('🛑 Outside geofence - Attempting auto check-out...');
        await this.autoCheckOut(coords);
      } else {
        console.log('ℹ️ No action needed - Status matches location');
      }

    } catch (error) {
      console.warn('Auto-check error:', error);
    }
  };

  // Get current attendance status with better error handling
  getCurrentStatus = async () => {
    try {
      const status = await AsyncStorage.getItem('check_status');
      const parsedStatus = status ? JSON.parse(status) : 'checkedOut';
      console.log('📊 Current status from storage:', parsedStatus);
      return parsedStatus;
    } catch (error) {
      console.warn('Error getting check status:', error);
      return 'checkedOut';
    }
  };

  // Enhanced auto check-in with retry logic
  autoCheckIn = async (coords) => {
    try {
      console.log('✅ Auto check-in triggered');
      
      // Check if already checked in to avoid duplicate API calls
      const currentStatus = await this.getCurrentStatus();
      if (currentStatus === 'checkedIn') {
        console.log('ℹ️ Already checked in, skipping auto check-in');
        return;
      }

      // Ensure user data is loaded
      if (!this.userData) {
        await this.loadUserData();
      }

      if (!this.userData?.shiftId || !this.userData?.siteId) {
        console.warn('❌ Missing shiftId or siteId in user data');
        return;
      }

      console.log('📤 Sending check-in with parameters:', {
        latitude: coords.latitude,
        longitude: coords.longitude,
        shift_id: this.userData.shiftId,
        site_id: this.userData.siteId
      });

      const response = await checkIn({ 
        latitude: coords.latitude, 
        longitude: coords.longitude,
        shift_id: this.userData.shiftId,
        site_id: this.userData.siteId
      });

      console.log('📡 Check-in API response:', response);

      if (response.status !== "Already Checked-In") {
        await AsyncStorage.setItem('check_status', JSON.stringify("checkedIn"));
        await AsyncStorage.setItem('timerStart', JSON.stringify(Date.now()));
        await AsyncStorage.setItem('lastAutoCheck', JSON.stringify(Date.now()));
        console.log('✅ Auto check-in successful');
        
        // Update last location with timestamp
        this.lastLocation = { ...coords, timestamp: Date.now() };
        
        // Trigger UI update with proper timing
        this.notifyStatusChange('checkedIn');
        
      } else {
        console.log('ℹ️ Already checked in (API response)');
        await AsyncStorage.setItem('check_status', JSON.stringify("checkedIn"));
        
        // Trigger UI update even for "Already Checked-In"
        this.notifyStatusChange('checkedIn');
      }
    } catch (error) {
      console.warn('❌ Auto check-in failed:', error.message);
      if (error.response) {
        console.warn('❌ API Error Details:', {
          status: error.response.status,
          data: error.response.data
        });
      }
      
      // Retry logic for network errors
      if (error.message.includes('Network') || error.message.includes('timeout')) {
        console.log('🔄 Network error, will retry on next check');
      }
    }
  };

  // Enhanced auto check-out with retry logic
  autoCheckOut = async (coords) => {
    try {
      console.log('🛑 Auto check-out triggered');
      
      // Check if already checked out to avoid duplicate API calls
      const currentStatus = await this.getCurrentStatus();
      if (currentStatus === 'checkedOut') {
        console.log('ℹ️ Already checked out, skipping auto check-out');
        return;
      }

      // Ensure user data is loaded
      if (!this.userData) {
        await this.loadUserData();
      }

      if (!this.userData?.shiftId || !this.userData?.siteId) {
        console.warn('❌ Missing shiftId or siteId in user data');
        return;
      }

      console.log('📤 Sending check-out with parameters:', {
        latitude: coords.latitude,
        longitude: coords.longitude,
        shift_id: this.userData.shiftId,
        site_id: this.userData.siteId
      });

      const response = await checkOut({ 
        latitude: coords.latitude, 
        longitude: coords.longitude,
        shift_id: this.userData.shiftId,
        site_id: this.userData.siteId
      });

      console.log('📡 Check-out API response:', response);

      if (response.status !== "Already Checked-Out") {
        await AsyncStorage.setItem('check_status', JSON.stringify("checkedOut"));
        await AsyncStorage.removeItem('timerStart');
        await AsyncStorage.setItem('lastAutoCheck', JSON.stringify(Date.now()));
        console.log('✅ Auto check-out successful');
        
        // Update last location with timestamp
        this.lastLocation = { ...coords, timestamp: Date.now() };
        
        // Trigger UI update
        this.notifyStatusChange('checkedOut');
        
      } else {
        console.log('ℹ️ Already checked out (API response)');
        await AsyncStorage.setItem('check_status', JSON.stringify("checkedOut"));
        
        // Trigger UI update even for "Already Checked-Out"
        this.notifyStatusChange('checkedOut');
      }
    } catch (error) {
      console.warn('❌ Auto check-out failed:', error.message);
      if (error.response) {
        console.warn('❌ API Error Details:', {
          status: error.response.status,
          data: error.response.data
        });
      }
      
      // Retry logic for network errors
      if (error.message.includes('Network') || error.message.includes('timeout')) {
        console.log('🔄 Network error, will retry on next check');
      }
    }
  };

  // Distance calculation (Haversine formula)
  getDistance = (coords1, coords2) => {
    const toRad = (x) => (x * Math.PI) / 180;
    const R = 6371000; // Earth's radius in meters
    const dLat = toRad(coords2.latitude - coords1.latitude);
    const dLon = toRad(coords2.longitude - coords1.longitude);
    const lat1 = toRad(coords1.latitude);
    const lat2 = toRad(coords2.latitude);
    
    const a = Math.sin(dLat / 2) ** 2 + 
              Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    const distance = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    
    console.log(`📏 Distance calculated: ${distance.toFixed(2)} meters`);
    return distance;
  };

  // Status change notification (for UI updates)
  notifyStatusChange = (status) => {
    console.log('🔄 Notifying status change:', status);
    if (this.onStatusChange && typeof this.onStatusChange === 'function') {
      // Use setTimeout to ensure UI thread isn't blocked
      setTimeout(() => {
        this.onStatusChange(status);
      }, 0);
    }
  };

  // Set status change callback
  setStatusChangeCallback = (callback) => {
    this.onStatusChange = callback;
    console.log('✅ Status change callback set');
  };

  // Toggle auto mode
  setAutoMode = async (enabled) => {
    console.log(`🔄 Setting auto mode to: ${enabled}`);
    this.autoMode = enabled;
    
    console.log(`🔧 Auto mode after set: ${this.autoMode}, Service running: ${this.isRunning}`);
    
    if (enabled && !this.isRunning) {
      console.log('🚀 Auto mode enabled, starting service...');
      await this.startBackgroundService();
    } else if (!enabled && this.isRunning) {
      console.log('🛑 Auto mode disabled, stopping service...');
      this.stopBackgroundService();
    }
  };

  // Stop background service
  stopBackgroundService = () => {
    console.log('🛑 Stopping background service...');
    
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
      console.log('🛑 Cleared interval');
    }
    if (this.watchId) {
      Geolocation.clearWatch(this.watchId);
      this.watchId = null;
      console.log('🛑 Cleared location watch');
    }
    this.isRunning = false;
    this.isChecking = false;
    console.log('🛑 Background service stopped');
  };

  // Get service status
  getServiceStatus = () => {
    const status = {
      isRunning: this.isRunning,
      autoMode: this.autoMode,
      lastLocation: this.lastLocation,
      userDataLoaded: !!this.userData,
      geofenceLoaded: !!this.geofence
    };
    console.log('🔧 Current service status:', status);
    return status;
  };

  // Refresh user data (call this when user data might have changed)
  refreshUserData = async () => {
    await this.loadUserData();
  };

  // Update geofence data
  updateGeofence = async (newGeofence) => {
    this.geofence = newGeofence;
    await AsyncStorage.setItem('geofence_data', JSON.stringify(newGeofence));
    console.log('✅ Geofence updated:', newGeofence);
  };

  // Reset service state (for logout)
  resetServiceState = () => {
    console.log('🔄 Resetting background service state...');
    this.stopBackgroundService();
    this.autoMode = false; // Set to false only for logout
    this.userData = null;
    this.geofence = null;
    this.lastLocation = null;
    this.isChecking = false;
    console.log('✅ Background service state reset');
    console.log(`🔧 After reset - Auto: ${this.autoMode}, Running: ${this.isRunning}`);
  };

  // Force start service (for debugging)
  forceStartService = async () => {
    console.log('🔧 Force starting service...');
    this.autoMode = true;
    await this.startBackgroundService();
  };

  // Manual trigger for testing
  manualLocationCheck = async () => {
    console.log('🔧 Manual location check triggered');
    await this.performLocationCheck();
  };
}

// Create singleton instance
const geofenceService = new BackgroundGeofenceService();

export default geofenceService;