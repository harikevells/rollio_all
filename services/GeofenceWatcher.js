import React, { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import Geolocation from '@react-native-community/geolocation';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { checkInAPI, checkOutAPI } from '../services/api';

// Example geofence config
const GEOFENCE = {
  latitude: 9.935205,   // your site latitude
  longitude: 78.131367, // your site longitude
  radius: 100           // in meters
};

// Haversine formula to check distance between 2 coordinates
function getDistance(lat1, lon1, lat2, lon2) {
  const R = 6371e3; // metres
  const φ1 = lat1 * Math.PI/180;
  const φ2 = lat2 * Math.PI/180;
  const Δφ = (lat2-lat1) * Math.PI/180;
  const Δλ = (lon2-lon1) * Math.PI/180;

  const a = Math.sin(Δφ/2) * Math.sin(Δφ/2) +
            Math.cos(φ1) * Math.cos(φ2) *
            Math.sin(Δλ/2) * Math.sin(Δλ/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));

  return R * c; // in metres
}

function isInsideGeofence(coords, fence) {
  const distance = getDistance(
    coords.latitude,
    coords.longitude,
    fence.latitude,
    fence.longitude
  );
  return distance <= fence.radius;
}

export default function useGeofenceWatcher() {
  const [isInsideGeofence, setIsInsideGeofence] = useState(false);
  const [watchId, setWatchId] = useState(null);

  useEffect(() => {
    const id = Geolocation.watchPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        const inside = isInsideGeofence(pos.coords, GEOFENCE);

        if (inside && !isInsideGeofence) {
          console.log('📍 Entered geofence → Auto Check-in');
          await autoCheckIn({ latitude, longitude });
          setIsInsideGeofence(true);
        } else if (!inside && isInsideGeofence) {
          console.log('📍 Exited geofence → Auto Check-out');
          await autoCheckOut({ latitude, longitude });
          setIsInsideGeofence(false);
        } else {
          console.log('ℹ️ No geofence state change');
        }
      },
      (error) => {
        console.log('Location error:', error);
      },
      { enableHighAccuracy: true, distanceFilter: 10, interval: 10000 }
    );

    setWatchId(id);

    return () => {
      if (watchId !== null) {
        Geolocation.clearWatch(watchId);
      }
    };
  }, [isInsideGeofence]);

  return null;
}

async function autoCheckIn(location) {
  try {
    const user = await AsyncStorage.getItem('user');
    if (!user) return;
    const { employeeId, siteId, shiftId } = JSON.parse(user);

    const payload = {
      employeeId,
      siteId,
      shiftId,
      latitude: location.latitude,
      longitude: location.longitude,
      type: 'checkin'
    };

    const res = await checkInAPI(payload);
    console.log('✅ Auto Check-in success', res.data);
  } catch (err) {
    console.log('❌ Auto Check-in failed', err.message);
  }
}

async function autoCheckOut(location) {
  try {
    const user = await AsyncStorage.getItem('user');
    if (!user) return;
    const { employeeId, siteId, shiftId } = JSON.parse(user);

    const payload = {
      employeeId,
      siteId,
      shiftId,
      latitude: location.latitude,
      longitude: location.longitude,
      type: 'checkout'
    };

    const res = await checkOutAPI(payload);
    console.log('✅ Auto Check-out success', res.data);
  } catch (err) {
    console.log('❌ Auto Check-out failed', err.message);
  }
}
