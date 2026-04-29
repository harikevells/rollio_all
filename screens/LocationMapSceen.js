// MapLocationScreen.js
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
} from 'react-native';
import MapView, { Marker, Circle, Polyline, PROVIDER_GOOGLE } from 'react-native-maps'; 
import Slider from '@react-native-community/slider';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useNavigation, useRoute } from '@react-navigation/native';
import Geolocation from '@react-native-community/geolocation';
import CommonHeader from '../components/CommonHeader';

const { height, width } = Dimensions.get('window');

// --- Helper Components (LocationMarker) ---

const LocationMarker = React.memo(({ coordinate, isSelected }) => {
  if (!coordinate || coordinate.latitude === 0) return null;
  return (
    <Marker coordinate={coordinate} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false} draggable onDragEnd={() => {}}>
      <View style={styles.markerContainer}>
        <View style={[styles.pulseRing, { backgroundColor: 'rgba(40, 167, 69, 0.4)' }]} />
        <View style={[styles.marker, { backgroundColor: '#28A745' }]}>
          <Ionicons name="location" size={20} color="#FFFFFF" />
        </View>
      </View>
    </Marker>
  );
});


// --- Main Component ---

export default function MapLocationScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  
  // Params initialized from the previous screen
  const siteName = route.params?.siteName ?? 'Unknown Site'; 
  const PointName = route.params?.pointName ?? 'Clocking 1';
  const initialLat = route.params?.currentLat ? parseFloat(route.params.currentLat) : 0;
  const initialLon = route.params?.currentLon ? parseFloat(route.params.currentLon) : 0;
  const initialRadius = route.params?.currentRadius ? parseInt(route.params.currentRadius) : 30;

  const mapRef = useRef(null);
  const isMounted = useRef(true);

  // Default to a known area if no coordinates are passed
  const DEFAULT_COORDS = { latitude: 11.00000000, longitude: 78.10000000 }; 
  const initialCoords = (initialLat !== 0 && initialLon !== 0) ? { latitude: initialLat, longitude: initialLon } : DEFAULT_COORDS;

  const [marker, setMarker] = useState(initialCoords);
  const [radius, setRadius] = useState(initialRadius);
  const [mapReady, setMapReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [gettingLocation, setGettingLocation] = useState(false);
  const [provider, setProvider] = useState(Platform.OS === 'android' ? PROVIDER_GOOGLE : null);

  const [mapRegion, setMapRegion] = useState({
    ...initialCoords,
    latitudeDelta: 0.002,
    longitudeDelta: 0.002,
  });

  // --- Location Functions ---
  
  const requestLocationPermission = useCallback(async () => {
    if (Platform.OS === 'ios') {
      return new Promise((resolve) => Geolocation.requestAuthorization(resolve));
    }

    try {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        {
          title: 'Location Permission',
          message: 'This app needs access to your location to set the clocking point.',
          buttonNeutral: 'Ask Me Later',
          buttonNegative: 'Cancel',
          buttonPositive: 'OK',
        },
      );
      
      if (granted === PermissionsAndroid.RESULTS.GRANTED) {
        console.log('Location permission granted.');
        return true;
      } else if (granted === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) {
        Alert.alert(
          'Permission Required',
          'Location access is permanently denied. Please enable it in your phone settings.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Open Settings', onPress: () => Linking.openSettings() },
          ]
        );
        return false;
      } else {
        console.log('Location permission denied.');
        return false;
      }
    } catch (err) {
      console.warn(err);
      return false;
    }
  }, []);
  
  const centerMapOnMarker = useCallback(() => {
    if (mapRef.current && marker.latitude !== 0) {
        mapRef.current.animateToRegion({
            ...marker,
            latitudeDelta: 0.002,
            longitudeDelta: 0.002,
        }, 1000);
    }
  }, [marker]);

  const getCurrentLocation = useCallback(async (animate = true) => {
    const ok = await requestLocationPermission();
    if (!ok) { return; } 

    setGettingLocation(true);
    try {
      const pos = await new Promise((resolve, reject) => {
        // Timeout set to 30s
        Geolocation.getCurrentPosition(resolve, reject, { 
            enableHighAccuracy: true, 
            timeout: 30000, 
            maximumAge: 60000 
        });
      });

      if (!isMounted.current) return;
      const { latitude, longitude } = pos.coords;
      const newLoc = { latitude, longitude };
      setMarker(newLoc);
      if (animate && mapRef.current) {
        mapRef.current.animateToRegion({ ...newLoc, latitudeDelta: 0.002, longitudeDelta: 0.002 }, 1000);
      }
    } catch (err) {
      console.error("Location Fetch Error:", err);
      if (err.code === 1) { 
        Alert.alert(
          'Location Permission Needed', 
          'Permission was denied. Please go to your app settings to grant location access.',
          [{ text: 'OK' }]
        );
      } else if (err.code === 2) { 
        Alert.alert('Location Error', 'Location is unavailable. Check if GPS is enabled on your device.');
      } else if (err.code === 3) { 
        Alert.alert(
          'Location Timeout', 
          'Failed to get a precise location within the allowed time. Try moving outdoors or increasing the timeout setting.',
          [{ text: 'OK' }]
        );
      } else {
         Alert.alert('Location Error', 'Failed to get current location. Check GPS settings and try again.');
      }
    } finally {
      if (isMounted.current) setGettingLocation(false);
    }
  }, [requestLocationPermission]);


  const onMapPress = useCallback((e) => {
    const { coordinate } = e.nativeEvent;
    setMarker(coordinate);
    if (mapRef.current) {
      mapRef.current.animateToRegion({ ...coordinate, latitudeDelta: 0.002, longitudeDelta: 0.002 }, 300);
    }
  }, []);

  const onMarkerDragEnd = useCallback((e) => {
    setMarker(e.nativeEvent.coordinate);
  }, []);
  
  // --- Navigation & Data Passing ---

const onProceed = async () => {
  if (marker.latitude === 0 && marker.longitude === 0) {
    Alert.alert('No Location', 'Please select a location before proceeding.');
    return;
  }
  
  setSaving(true);
  
  try {
    navigation.navigate('AddClocking', {
      latitude: marker.latitude.toFixed(8),
      longitude: marker.longitude.toFixed(8),
      radius: String(radius),
      selectedSite: route.params?.selectedSite,
      pointName: route.params?.pointName,
      ...(route.params?.isEditMode && {
        pointId: route.params.pointId,
        isEditMode: true
      })
    });
    
  } catch (err) {
    Alert.alert('Error', 'Failed to save location or navigate back.');
  } finally {
    setSaving(false);
  }
};

  // --- Effects ---

  useEffect(() => {
    isMounted.current = true;
    
    if (initialLat === 0 && initialLon === 0) {
        getCurrentLocation(true);
    } 

    return () => {
      isMounted.current = false;
    };
  }, [initialLat, initialLon, getCurrentLocation]);
  
  // **NEW EFFECT: Fallback for stuck "loading map" overlay**
  useEffect(() => {
      let timer;
      if (!mapReady) {
          // Set a fallback timer (e.g., 5 seconds). If the map takes longer,
          // we assume it's loaded but didn't trigger onMapReady, so we hide the loader.
          timer = setTimeout(() => {
              if (isMounted.current) {
                  console.warn("Map Ready fallback triggered. Hiding loader.");
                  setMapReady(true);
              }
          }, 5000); // 5 second fallback
      }
      
      return () => {
          if (timer) {
              clearTimeout(timer);
          }
      };
  }, [mapReady]);


  return (
    <SafeAreaView style={styles.safe}>
      {/* Updated Header for MapLocationScreen */}
<CommonHeader title="Select Location" onBack={() => navigation.goBack()} />


      <View style={styles.mapContainer}>
        <MapView
          ref={mapRef}
          provider={provider}
          style={styles.map}
          initialRegion={mapRegion}
          onRegionChangeComplete={(r) => setMapRegion(r)} 
          onPress={onMapPress}
          // Set mapReady to true when the MapView fires its event
          onMapReady={() => setMapReady(true)} 
          showsUserLocation={true} 
          showsMyLocationButton={false}
          zoomEnabled
          scrollEnabled
        >
          <LocationMarker coordinate={marker} isSelected /> 
          {/* Circle renders only if marker is not (0,0) */}
          {marker.latitude !== 0 && (
            <Circle center={marker} radius={radius} strokeWidth={2} strokeColor="#2A3750" fillColor="rgba(40,167,69,0.12)" />
          )}
        </MapView>

        {/* Overlay controls */}
        <View style={styles.mapControls}>
          <TouchableOpacity style={styles.mapControlButton} onPress={() => getCurrentLocation(true)} disabled={gettingLocation}>
            {gettingLocation ? <ActivityIndicator size="small" color="#fff" /> : <Ionicons name="locate" size={20} color="#fff" />}
          </TouchableOpacity>

          <TouchableOpacity style={styles.mapControlButton} onPress={centerMapOnMarker}>
            <Ionicons name="navigate" size={20} color="#fff" />
          </TouchableOpacity>
        </View>

        {/* Loader is now controlled by mapReady (which has a timeout fallback) */}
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
              <Text style={styles.proceedButtonText}>{saving ? 'Processing…' : 'Proceed'}</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

// --- Styles (Kept as before) ---
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#fff' },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: '#2A3750' },
  backButton: { padding: 8 },
  topTitle: { fontWeight: '800', fontSize: 18, color: '#fff' },
  headerRight: { width: 40 },

  mapContainer: { flex: 1, backgroundColor: '#eee' },
  map: { flex: 1 },

  markerContainer: { justifyContent: 'center', alignItems: 'center', position: 'relative' },
  pulseRing: { position: 'absolute', width: 40, height: 40, borderRadius: 20, opacity: 0.6, backgroundColor: 'rgba(40, 167, 69, 0.4)' },
  marker: { width: 32, height: 32, borderRadius: 16, justifyContent: 'center', alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.3, shadowRadius: 3, elevation: 5 },

  mapControls: { position: 'absolute', top: 12, right: 16, zIndex: 10, gap: 8 },
  mapControlButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#28A745', justifyContent: 'center', alignItems: 'center', elevation: 4, marginBottom: 8 },

  loadingOverlay: { 
    position: 'absolute', 
    top: 0, 
    left: 0, 
    right: 0, 
    bottom: 0, 
    backgroundColor: 'rgba(255, 255, 255, 0.8)', // Semi-transparent background
    alignItems: 'center', 
    justifyContent: 'center',
    zIndex: 20 // Ensure it's above the map
  },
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