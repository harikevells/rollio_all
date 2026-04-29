import BackgroundService from 'react-native-background-actions';
import geofenceService from '../components/BackgroundGeofenceService';

const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

// Options for the notification and service type
const options = {
  taskName: 'RollioGeoService',
  taskTitle: 'Rollio Active',
  taskDesc: 'Initializing location...',
  taskIcon: {
    name: 'ic_launcher',
    type: 'mipmap',
  },
  color: '#073452',
  linkingURI: 'rollio://app',
  parameters: {
    delay: 3000,
  },
  // CRITICAL: Required for Android 14+ to prevent crashes
  type: 'location',
  // Adds a progress bar to show the service is alive
  // progressBar: {
  //   max: 100,
  //   value: 0,
  //   indeterminate: true,
  // },
};

/**
 * The infinite loop that runs in the background
 */
const backgroundTask = async (taskData) => {
  const delay = (taskData && taskData.delay) || 3000;
  
  try {
    // Ensure service is ready
    await geofenceService.initializeAfterLogin();
    console.log('[ForegroundTask] Service Started');

    while (BackgroundService.isRunning()) {
      // 1. Force GPS Read
      await geofenceService.performLocationCheck();
      
      // 2. Get Data
      const status = geofenceService.getLatestStatus();

      // 3. Update Notification
      if (status) {
        const distStr = status.distance < 1000 
          ? `${status.distance.toFixed(0)}m` 
          : `${(status.distance / 1000).toFixed(2)}km`;
          
        const locationState = status.isInside ? 'Inside' : 'Outside';

        await BackgroundService.updateNotification({
          taskTitle: `Rollio: ${status.siteName}`,
          // taskDesc: `Distance: ${distStr} | Status: ${locationState}`,
        //   progressBar: {
        //     max: 100,
        //     value: 0,
        //     indeterminate: true,
        //   }
        });
      }
      
      await sleep(delay);
    }
  } catch (e) {
    console.error('[ForegroundTask] Error:', e);
  }
};

export const startForegroundGeoService = async (delayMs = 3000) => {
  try {
    if (BackgroundService.isRunning()) {
      console.log('[ForegroundTask] Already running');
      return;
    }
    
    // Update delay in options
    const taskOptions = { ...options, parameters: { delay: delayMs } };
    
    await BackgroundService.start(backgroundTask, taskOptions);
    console.log('[ForegroundTask] Started successfully');
  } catch (err) {
    console.error('[ForegroundTask] Failed to start:', err);
  }
};

export const stopForegroundGeoService = async () => {
  if (BackgroundService.isRunning()) {
    await BackgroundService.stop();
    console.log('[ForegroundTask] Stopped');
  }
};

export const isForegroundServiceRunning = () => BackgroundService.isRunning();