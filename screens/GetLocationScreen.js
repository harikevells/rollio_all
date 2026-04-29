// GetLocationScreen.js
import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  Dimensions,
  ActivityIndicator,
  Platform,
  PermissionsAndroid,
  Alert,
  ScrollView,
  Linking,
  Modal,
} from 'react-native';
import MapView, { Marker, Circle, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import Slider from '@react-native-community/slider';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useNavigation, useRoute } from '@react-navigation/native';
import Geolocation from '@react-native-community/geolocation';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { setBlockAt, getBlocks, waitForWrites } from '../stores/locationStore';
import LocationDisclosureScreen from '../components/LocationDisclosureScreen';

const { height, width } = Dimensions.get('window');

const LocationMarker = React.memo(({ coordinate, isSelected }) => {
  return (
    <Marker coordinate={coordinate} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
      <View style={styles.markerContainer}>
        <View style={[
          styles.pulseRing,
          { backgroundColor: isSelected ? 'rgba(40, 167, 69, 0.28)' : 'rgba(33, 150, 243, 0.28)' }
        ]} />
        <View style={[
          styles.pulseRing,
          { backgroundColor: isSelected ? 'rgba(40, 167, 69, 0.5)' : 'rgba(33, 150, 243, 0.5)', transform: [{ scale: 0.7 }] }
        ]} />
        <View style={[styles.marker, { backgroundColor: isSelected ? '#28A745' : '#2196F3' }]}>
          <Ionicons name="location" size={20} color="#FFFFFF" />
        </View>
      </View>
    </Marker>
  );
});

export default function GetLocationScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const blockIndex = route.params?.blockIndex ?? 0;
  const siteName = route.params?.siteName ?? '';
  const taskName = route.params?.taskName ?? '';

  const mapRef = useRef(null);
  const locationWatchId = useRef(null);
  const isMounted = useRef(true);

  const [marker, setMarker] = useState({ latitude: 0, longitude: 0 });
  const [radius, setRadius] = useState(30);
  const [mapReady, setMapReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [gettingLocation, setGettingLocation] = useState(false);
  const [isTracking, setIsTracking] = useState(false);
  const [locationAccuracy, setLocationAccuracy] = useState(null);
  const [lastUpdateTime, setLastUpdateTime] = useState(null);
  const [locationError, setLocationError] = useState(null);
  const [path, setPath] = useState([]);
  const [provider, setProvider] = useState(Platform.OS === 'android' ? PROVIDER_GOOGLE : null);

  const DEFAULT_REGION = {
    latitude: 11.0,
    longitude: 78.1,
    latitudeDelta: 0.02,
    longitudeDelta: 0.02,
  };

  const [mapRegion, setMapRegion] = useState(DEFAULT_REGION);
  const [showLocationDisclosure, setShowLocationDisclosure] = useState(false);
  const [pendingAction, setPendingAction] = useState(null); // 'getLocation' | 'startTracking'

  // request permission (Android) with Prominent Disclosure
  const requestLocationPermission = async (action = 'getLocation') => {
    if (Platform.OS === 'android') {
      try {
        // Check if already granted
        const fine = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
        const coarse = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION);
        
        if (fine || coarse) {
          return true;
        }

        // Check if user previously declined
        const hasDeclined = await AsyncStorage.getItem('locationDeclinedPermissionGetLocation');
        if (hasDeclined === 'true') {
          Alert.alert(
            'Location Permission Required',
            'Please enable location permission in settings to use this feature.'
          );
          return false;
        }

        // Show disclosure
        setPendingAction(action);
        setShowLocationDisclosure(true);
        return false; // Return false, will retry after disclosure
      } catch (err) {
        console.warn('Permission check error', err);
        return false;
      }
    }
    return true;
  };

  // Handle disclosure acceptance
  const handleDisclosureAccept = async () => {
    setShowLocationDisclosure(false);
    if (Platform.OS === 'android') {
      try {
        const granted = await PermissionsAndroid.requestMultiple([
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
          PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
        ]);
        
        const isGranted = (
          granted['android.permission.ACCESS_FINE_LOCATION'] === PermissionsAndroid.RESULTS.GRANTED ||
          granted['android.permission.ACCESS_COARSE_LOCATION'] === PermissionsAndroid.RESULTS.GRANTED
        );

        if (isGranted) {
          // Execute pending action
          if (pendingAction === 'getLocation') {
            executeGetCurrentLocation();
          } else if (pendingAction === 'startTracking') {
            executeToggleTracking();
          }
        } else {
          await AsyncStorage.setItem('locationDeclinedPermissionGetLocation', 'true');
          Alert.alert('Permission Denied', 'Location permission not granted');
        }
      } catch (err) {
        console.warn('Permission request error', err);
      }
    }
    setPendingAction(null);
  };

  // Handle disclosure denial
  const handleDisclosureDeny = async () => {
    setShowLocationDisclosure(false);
    await AsyncStorage.setItem('locationDeclinedPermissionGetLocation', 'true');
    setPendingAction(null);
    Alert.alert('Location Permission Required', 'Please enable location permission in settings to use this feature.');
  };

  const stopLocationTracking = useCallback(() => {
    if (locationWatchId.current) {
      Geolocation.clearWatch(locationWatchId.current);
      locationWatchId.current = null;
    }
    if (isMounted.current) {
      setIsTracking(false);
      setGettingLocation(false);
    }
  }, []);

  // Actual location fetching (internal)
  const executeGetCurrentLocation = useCallback(async (animate = true) => {
    setGettingLocation(true);
    setLocationError(null);
    try {
      const pos = await new Promise((resolve, reject) => {
        Geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
      });
      if (!isMounted.current) return;
      const { latitude, longitude, accuracy } = pos.coords;
      const newLoc = { latitude, longitude };
      setMarker(newLoc);
      setLocationAccuracy(accuracy);
      setLastUpdateTime(new Date().toLocaleTimeString());
      if (animate && mapRef.current) {
        mapRef.current.animateToRegion({ ...newLoc, latitudeDelta: 0.002, longitudeDelta: 0.002 }, 1000);
      }
      setPath(prev => [...prev.slice(-49), newLoc]);
    } catch (err) {
      console.error('getCurrentLocation error', err);
      let msg = 'Failed to get location';
      if (err?.code === 1) msg = 'Location permission denied';
      if (err?.code === 2) msg = 'Location unavailable';
      if (err?.code === 3) msg = 'Location timeout';
      setLocationError(msg);
      Alert.alert('Location Error', msg);
    } finally {
      if (isMounted.current) setGettingLocation(false);
    }
  }, []);

  // Wrapper for getting current location (with permission check)
  const getCurrentLocation = useCallback(async (animate = true) => {
    const ok = await requestLocationPermission('getLocation');
    if (!ok) {
      return; // User declined or needs to accept disclosure
    }
    executeGetCurrentLocation(animate);
  }, []);

  // Actual tracking execution (internal)
  const executeToggleTracking = useCallback(async () => {
    if (isTracking) {
      stopLocationTracking();
      return;
    }
    setIsTracking(true);
    setGettingLocation(true);
    setLocationError(null);

    // get initial then watch
    try {
      const pos = await new Promise((resolve, reject) =>
        Geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 })
      );
      if (!isMounted.current) return;
      const { latitude, longitude, accuracy } = pos.coords;
      const loc = { latitude, longitude };
      setMarker(loc);
      setLocationAccuracy(accuracy);
      setLastUpdateTime(new Date().toLocaleTimeString());
      if (mapRef.current) mapRef.current.animateToRegion({ ...loc, latitudeDelta: 0.002, longitudeDelta: 0.002 }, 1000);
      setPath(prev => [...prev.slice(-49), loc]);
    } catch (err) {
      console.warn('tracking init error', err);
    } finally {
      setGettingLocation(false);
    }

    locationWatchId.current = Geolocation.watchPosition(
      (position) => {
        if (!isMounted.current) return;
        const { latitude, longitude, accuracy } = position.coords;
        const newLocation = { latitude, longitude };
        setMarker(newLocation);
        setLocationAccuracy(accuracy);
        setLastUpdateTime(new Date().toLocaleTimeString());
        setPath(prev => [...prev.slice(-49), newLocation]);
        if (mapRef.current) {
          mapRef.current.animateToRegion({ ...newLocation, latitudeDelta: 0.002, longitudeDelta: 0.002 }, 1000);
        }
      },
      (error) => {
        console.error('watchPosition error', error);
        setLocationError('Tracking error');
        setIsTracking(false);
        setGettingLocation(false);
      },
      { enableHighAccuracy: true, distanceFilter: 5, interval: 5000, fastestInterval: 2000 }
    );
  }, [isTracking, stopLocationTracking]);

  // Wrapper for toggle tracking (with permission check)
  const toggleTracking = useCallback(async () => {
    if (isTracking) {
      stopLocationTracking();
      return;
    }
    const ok = await requestLocationPermission('startTracking');
    if (!ok) {
      return; // User declined or needs to accept disclosure
    }
    executeToggleTracking();
  }, [isTracking, requestLocationPermission, stopLocationTracking, executeToggleTracking]);

  // center map on marker
  const centerMapOnMarker = useCallback(() => {
    if (mapRef.current && marker.latitude !== 0 && marker.longitude !== 0) {
      mapRef.current.animateToRegion({ ...marker, latitudeDelta: 0.002, longitudeDelta: 0.002 }, 600);
    } else {
      Alert.alert('No Location', 'Please select or get a location first.');
    }
  }, [marker]);

  // handle map press
  const onMapPress = useCallback((e) => {
    const { coordinate } = e.nativeEvent;
    setMarker(coordinate);
    if (isTracking) stopLocationTracking();
    setPath(prev => [...prev.slice(-49), coordinate]);
    if (mapRef.current) {
      mapRef.current.animateToRegion({ ...coordinate, latitudeDelta: 0.002, longitudeDelta: 0.002 }, 300);
    }
  }, [isTracking, stopLocationTracking]);

  // marker drag end
  const onMarkerDragEnd = useCallback((e) => {
    const coordinate = e.nativeEvent.coordinate;
    setMarker(coordinate);
    if (isTracking) stopLocationTracking();
  }, [isTracking, stopLocationTracking]);

  // Save the selected location into the store
  const onProceed = async () => {
    if (!marker || marker.latitude === 0 || marker.longitude === 0) {
      Alert.alert('No Location', 'Please select a location before proceeding.');
      return;
    }
    setSaving(true);
    try {
      await waitForWrites();
      const location = { lat: Number(marker.latitude), lng: Number(marker.longitude), radius };
      await setBlockAt(blockIndex, location);
      Alert.alert('Success', 'Location saved successfully!');
      navigation.goBack();
    } catch (err) {
      console.error('Save location error', err);
      Alert.alert('Error', 'Failed to save location. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const clearPath = () => setPath([]);

  // On mount: read any existing block from store and set marker & radius
  useEffect(() => {
    isMounted.current = true;

    (async () => {
      try {
        await waitForWrites();
        const all = await getBlocks();
        const b = Array.isArray(all) && all[blockIndex] ? all[blockIndex] : null;
        if (b && b.lat != null && b.lng != null) {
          const coord = { latitude: Number(b.lat), longitude: Number(b.lng) };
          setMarker(coord);
          setRadius(b.radius ?? 30);
          setMapRegion({ ...coord, latitudeDelta: 0.0025, longitudeDelta: 0.0025 });
          if (mapRef.current) {
            mapRef.current.animateToRegion({ ...coord, latitudeDelta: 0.0025, longitudeDelta: 0.0025 }, 600);
          }
        } else {
          // No existing block: attempt to fetch current location for convenience (non-blocking)
          // We won't await it here to avoid blocking UI.
        }
      } catch (err) {
        console.warn('GetLocationScreen init read error', err);
      }
    })();

    return () => {
      isMounted.current = false;
      stopLocationTracking();
    };
  }, [blockIndex, stopLocationTracking]);

  return (
    <>
      {/* Location Disclosure Modal (Google Play Compliance) */}
      <Modal
        visible={showLocationDisclosure}
        transparent={false}
        animationType="slide"
        onRequestClose={() => handleDisclosureDeny()}
      >
        <LocationDisclosureScreen
          onAccept={handleDisclosureAccept}
          onDeny={handleDisclosureDeny}
        />
      </Modal>

      <SafeAreaView style={styles.safe}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={22} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Select Location</Text>
        <View style={styles.headerRight} />
      </View>

      <View style={styles.mapContainer}>
        <MapView
          ref={mapRef}
          provider={provider}
          style={styles.map}
          initialRegion={DEFAULT_REGION}
          region={mapRegion}
          onPress={onMapPress}
          onMapReady={() => setMapReady(true)}
          showsUserLocation={false}
          showsMyLocationButton={false}
          zoomEnabled
          scrollEnabled
        >
          <LocationMarker coordinate={marker} isSelected />
          <Circle center={marker} radius={radius} strokeWidth={2} strokeColor="#2A3750" fillColor="rgba(40,167,69,0.12)" />
          {path.length > 1 && <Polyline coordinates={path} strokeColor="#FF6B35" strokeWidth={3} />}
        </MapView>

        {/* Overlay controls */}
        <View style={styles.mapControls}>
          <TouchableOpacity style={[styles.mapControlButton, { backgroundColor: isTracking ? '#FF6B6B' : '#28A745' }]} onPress={toggleTracking} disabled={gettingLocation}>
            <Ionicons name={isTracking ? 'pause' : 'play'} size={20} color="#fff" />
          </TouchableOpacity>

          <TouchableOpacity style={styles.mapControlButton} onPress={() => getCurrentLocation(true)} disabled={gettingLocation}>
            {gettingLocation ? <ActivityIndicator size="small" color="#fff" /> : <Ionicons name="locate" size={20} color="#fff" />}
          </TouchableOpacity>

          <TouchableOpacity style={styles.mapControlButton} onPress={centerMapOnMarker}>
            <Ionicons name="navigate" size={20} color="#fff" />
          </TouchableOpacity>

          <TouchableOpacity style={styles.mapControlButton} onPress={clearPath}>
            <Ionicons name="trash-outline" size={20} color="#fff" />
          </TouchableOpacity>
        </View>

        {!mapReady && (
          <View style={styles.loadingOverlay}>
            <ActivityIndicator size="large" color="#2A3750" />
            <Text style={styles.loadingText}>Loading map…</Text>
          </View>
        )}
      </View>

      <View style={styles.bottomSheet}>
        <ScrollView contentContainerStyle={styles.bottomScrollContent} showsVerticalScrollIndicator={false}>
          <View style={styles.coordsRow}>
            <View style={styles.coordCard}>
              <Text style={styles.coordLabel}>Latitude</Text>
              <Text style={styles.coordNum}>{marker.latitude ? marker.latitude.toFixed(8) : '--'}</Text>
            </View>

            <View style={styles.coordCard}>
              <Text style={styles.coordLabel}>Longitude</Text>
              <Text style={styles.coordNum}>{marker.longitude ? marker.longitude.toFixed(8) : '--'}</Text>
            </View>
          </View>

          <View style={styles.radiusSection}>
            <Text style={styles.radiusLabel}>Geofence Radius: {radius} meters</Text>
            <View style={styles.sliderRow}>
              <Slider style={{ flex: 1 }} minimumValue={10} maximumValue={500} value={radius} onValueChange={(v) => setRadius(Math.round(v))} minimumTrackTintColor="#28A745" maximumTrackTintColor="#eee" thumbTintColor="#28A745" />
              <View style={styles.radiusBox}><Text style={styles.radiusText}>{radius}m</Text></View>
            </View>
            <Text style={styles.radiusHint}>Adjust the circle size to define your work area</Text>
          </View>

          <View style={styles.actionButtons}>
            <TouchableOpacity style={[styles.actionButton, styles.cancelButton]} onPress={() => navigation.goBack()} disabled={saving}>
              <Ionicons name="close" size={20} color="#666" />
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity style={[styles.actionButton, styles.proceedButton, (marker.latitude === 0 && marker.longitude === 0) && styles.disabledButton]} onPress={onProceed} disabled={saving || (marker.latitude === 0 && marker.longitude === 0)}>
              {saving ? <ActivityIndicator color="#fff" size="small" /> : <Ionicons name="checkmark" size={20} color="#fff" />}
              <Text style={styles.proceedButtonText}>{saving ? 'Saving…' : 'Save Location'}</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    </SafeAreaView>
    </>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#fff' },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: '#2A3750' },
  backButton: { padding: 8 },
  topTitle: { fontWeight: '800', fontSize: 18, color: '#fff' },
  headerRight: { width: 40 },

  mapContainer: { flex: 1, backgroundColor: '#eee' },
  map: { flex: 1 },

  markerContainer: { justifyContent: 'center', alignItems: 'center', position: 'relative' },
  pulseRing: { position: 'absolute', width: 40, height: 40, borderRadius: 20, opacity: 0.6 },
  marker: { width: 32, height: 32, borderRadius: 16, justifyContent: 'center', alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.3, shadowRadius: 3, elevation: 5 },

  mapControls: { position: 'absolute', top: 12, right: 16, zIndex: 10, gap: 8 },
  mapControlButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#28A745', justifyContent: 'center', alignItems: 'center', elevation: 4, marginBottom: 8 },

  loadingOverlay: { position: 'absolute', top: '45%', left: 0, right: 0, alignItems: 'center' },
  loadingText: { marginTop: 8, color: '#2A3750' },

  bottomSheet: { height: height * 0.35, backgroundColor: '#fff', borderTopLeftRadius: 16, borderTopRightRadius: 16, elevation: 8 },
  bottomScrollContent: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 20 },

  coordsRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16 },
  coordCard: { flex: 1, backgroundColor: '#f8f9fa', paddingVertical: 12, paddingHorizontal: 12, borderRadius: 8, marginHorizontal: 6, alignItems: 'center', borderWidth: 1, borderColor: '#e9ecef' },
  coordLabel: { fontWeight: '600', color: '#2A3750', fontSize: 12 },
  coordNum: { fontWeight: '700', fontSize: 16, marginTop: 4, color: '#28A745' },

  radiusSection: { marginBottom: 16 },
  radiusLabel: { fontWeight: '600', color: '#2A3750', marginBottom: 8, fontSize: 14 },
  sliderRow: { flexDirection: 'row', alignItems: 'center' },
  radiusBox: { width: 50, height: 50, borderRadius: 10, backgroundColor: '#fff', borderWidth: 1, borderColor: '#ddd', justifyContent: 'center', alignItems: 'center', marginLeft: 10 },
  radiusText: { fontWeight: '700', color: '#1D2433', fontSize: 12 },
  radiusHint: { fontSize: 11, color: '#666', marginTop: 4, textAlign: 'center' },

  actionButtons: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16, gap: 12 },
  actionButton: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 14, borderRadius: 10, elevation: 2, gap: 8 },
  cancelButton: { backgroundColor: '#f8f9fa', borderWidth: 1, borderColor: '#dee2e6' },
  proceedButton: { backgroundColor: '#28A745' },
  disabledButton: { backgroundColor: '#ccc', opacity: 0.6 },
  cancelButtonText: { color: '#666', fontWeight: '600', fontSize: 16 },
  proceedButtonText: { color: '#fff', fontWeight: '600', fontSize: 16 },
});
