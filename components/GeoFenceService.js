// // src/services/GeofenceService.js
// import BackgroundGeolocation from 'react-native-background-geolocation';
// import AsyncStorage from '@react-native-async-storage/async-storage';
// // Assume your API functions are here
// // import { recordAttendance } from './api'; 

// const GEOFENCE_IDENTIFIER = 'OfficeGeofence';
// const TAG = 'GeofenceService:';

// /**
//  * Executes an attendance action (checkin or checkout) via API and updates flags.
//  * This runs in the background/headless state.
//  * @param {string} action 'auto_checkin' or 'auto_checkout'
//  */
// const triggerAttendanceAction = async (action) => {
//     try {
//         console.log(`${TAG} Attendance API call simulated for: ${action}`);
        
//         // 1. *** YOUR ACTUAL API CALL GOES HERE ***
//         // Example: await recordAttendance(action);

//         // 2. Set/Clear flags for HomeScreen UI to sync immediately on next focus/refresh
//         if (action === 'auto_checkin') {
//              // Flag for the UI to start the timer from the current moment
//             await AsyncStorage.setItem('justCheckedIn', String(Date.now()));
//         } else {
//             // Clear timer flags on checkout
//             await AsyncStorage.removeItem('justCheckedIn');
//             await AsyncStorage.removeItem('uiTimerStartMs');
//         }
        
//         // 3. Force HomeScreen to refresh its state by setting a trigger flag
//         await AsyncStorage.setItem('attendance_refresh_trigger', Date.now().toString());

//     } catch (error) {
//         console.error(`${TAG} Error triggering attendance action ${action}:`, error);
//         // Add error logging or notification logic
//     }
// };

// /**
//  * Listener for Geofence events (ENTRY or EXIT).
//  */
// const onGeofence = async (event) => {
//     // This is the core background event handler
//     const { identifier, action } = event; 
    
//     if (identifier === GEOFENCE_IDENTIFIER) {
//         console.log(`${TAG} Geofence Event: ${identifier} -> ${action}`);

//         if (action === 'ENTER') {
//             await triggerAttendanceAction('auto_checkin');
//         } else if (action === 'EXIT') {
//             await triggerAttendanceAction('auto_checkout');
//         }
        
//         // Important: Tell the plugin that your handler is finished
//         BackgroundGeolocation.logger.debug('[onGeofence] FINISH');
//     }
// };

// /**
//  * Initializes and starts the background geolocation service and adds the geofence.
//  * @param {object} siteData Office location data.
//  */
// export const startGeofenceMonitoring = async (siteData) => {
//     if (!siteData) {
//         console.error(`${TAG} Cannot start monitoring: Site data is missing.`);
//         return;
//     }
    
//     // Convert geofencingDistance to a number, defaulting to 50m
//     const radius = Number(siteData.geofencingDistance) || 50; 

//     try {
//         // --- 1. Configure the BackgroundGeolocation SDK ---
//         await BackgroundGeolocation.ready({
//             // license: 'YOUR_LICENSE_KEY', // Recommended for production
            
//             desiredAccuracy: BackgroundGeolocation.DESIRED_ACCURACY_HIGH,
//             // Only search for geofences within 1km (adjust as needed)
//             geofenceProximityRadius: 1000, 
//             geofenceInitialTriggerEntry: true, // Check if inside on app start
            
//             // Background Operation & Persistence
//             stopOnTerminate: false, 
//             startOnBoot: true,      
            
//             debug: false, 
//             logLevel: BackgroundGeolocation.LOG_LEVEL_WARNING,
//             locationAuthorizationRequest: 'Always', // CRITICAL for geofencing
//         });

//         // --- 2. Add Event Listener ---
//         // Register the geofence transition listener
//         BackgroundGeolocation.onGeofence(onGeofence);
//         console.log(`${TAG} Geofence listener added.`);

//         // --- 3. Remove existing geofences and add the new one ---
//         await BackgroundGeolocation.removeGeofences();

//         await BackgroundGeolocation.addGeofence({
//             identifier: GEOFENCE_IDENTIFIER,
//             latitude: siteData.latitude,
//             longitude: siteData.longitude,
//             radius: radius, 
//             notifyOnEntry: true,
//             notifyOnExit: true,
//             extras: { siteName: siteData.siteName } // Store extra data if needed
//         });

//         console.log(`${TAG} Office Geofence added: ${siteData.siteName} (${radius}m).`);

//         // --- 4. Start the service ---
//         await BackgroundGeolocation.startGeofences();
//         console.log(`${TAG} Geofence monitoring started.`);

//     } catch (error) {
//         console.error(`${TAG} Failed to start geofence monitoring:`, error);
//         // You can notify the user if permissions are denied
//     }
// };

// /**
//  * Stops the background geolocation service and removes listeners.
//  */
// export const stopGeofenceMonitoring = async () => {
//     try {
//         BackgroundGeolocation.removeListeners();
//         await BackgroundGeolocation.removeGeofences();
//         await BackgroundGeolocation.stop();
//         console.log(`${TAG} Geofence monitoring stopped and cleaned up.`);
//     } catch (error) {
//         console.error(`${TAG} Failed to stop geofence monitoring:`, error);
//     }
// };

// // --- Function to fetch the current location (for HomeScreen display) ---
// export const getGeofenceStatus = async (siteData) => {
//     if (!siteData) return { distance: 0, isInside: false };

//     try {
//         const state = await BackgroundGeolocation.getState();
//         if (!state.enabled) {
//             console.warn(`${TAG} Geolocation is not enabled, attempting to force location.`);
//         }

//         const location = await BackgroundGeolocation.getCurrentPosition({
//             timeout: 5000,
//             samples: 1,
//             desiredAccuracy: BackgroundGeolocation.DESIRED_ACCURACY_HIGH,
//         });

//         const distance = calculateDistance(
//             location.coords.latitude, 
//             location.coords.longitude, 
//             siteData.latitude, 
//             siteData.longitude
//         );
//         const radius = Number(siteData.geofencingDistance) || 50;
//         const isInside = distance <= radius;

//         return {
//             distance: distance,
//             isInside: isInside,
//             currentLocation: { 
//                 latitude: location.coords.latitude, 
//                 longitude: location.coords.longitude 
//             }
//         };

//     } catch (error) {
//         console.error(`${TAG} Error fetching current status:`, error);
//         return { distance: 0, isInside: false, currentLocation: null };
//     }
// };

// // Utility function (needed here for status check)
// const calculateDistance = (lat1, lon1, lat2, lon2) => {
//     const R = 6371e3; 
//     const φ1 = (lat1 * Math.PI) / 180;
//     const φ2 = (lat2 * Math.PI) / 180;
//     const Δφ = ((lat2 - lat1) * Math.PI) / 180;
//     const Δλ = ((lon2 - lon1) * Math.PI) / 180;
//     const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
//               Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
//     const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
//     return R * c;
// };

import { View, Text } from 'react-native'
import React from 'react'

export default function geoFenceService() {
  return (
    <View>
      <Text>geoFenceService</Text>
    </View>
  )
}