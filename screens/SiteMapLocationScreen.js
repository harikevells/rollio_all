import React, { useRef, useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  TextInput,
  Dimensions,
  Platform,
  PermissionsAndroid,
  Alert,
  Animated,
  Keyboard,
  PanResponder,
} from 'react-native';
import MapView, { Marker, Polygon, PROVIDER_GOOGLE } from 'react-native-maps';
import Icon from 'react-native-vector-icons/Ionicons';
import Geolocation from 'react-native-geolocation-service';
import { useNavigation, useRoute } from '@react-navigation/native';

// --- Shared Components ---
import Header from '../components/Header';
import Footer from '../components/Footer';

const { width, height } = Dimensions.get('window');

const MAX_ACCURACY = 50; 
const HEADER_HEIGHT_APPROX = 120;
const FOOTER_HEIGHT_APPROX = 65; 

// Slider constants
const MIN_RADIUS = 10;
const MAX_RADIUS = 1000;
const BUBBLE_WIDTH = 50; 
const TRACK_HEIGHT = 6;

const CUSTOM_MAP_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#f5f5f5' }] },
  { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#ffffff' }] },
  { featureType: 'poi', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#c9c9c9' }] },
];

const SiteCreationMapScreen = () => {
  const navigation = useNavigation();
  const route = useRoute();
  
  const { 
      onSave, 
      mode, 
      initialLatitude, 
      initialLongitude, 
      initialRadius, 
      boundaryId,
      siteName,
  } = route.params || {}; 

  const mapRef = useRef(null);
  const trackWidth = useRef(0);
  const dragX = useRef(new Animated.Value(0)).current;

  /* ---------------- STATE ---------------- */
  const [center, setCenter] = useState({
    latitude: parseFloat(initialLatitude) || 9.9252,
    longitude: parseFloat(initialLongitude) || 78.1198
  });

  const [region, setRegion] = useState({
    latitude: parseFloat(initialLatitude) || 9.9252,
    longitude: parseFloat(initialLongitude) || 78.1198,
    latitudeDelta: 0.01,
    longitudeDelta: 0.01,
  });

  const [radius, setRadius] = useState(parseInt(initialRadius) || MIN_RADIUS);
  const [polygon, setPolygon] = useState([]);
  const [latInput, setLatInput] = useState("");
  const [lngInput, setLngInput] = useState("");

  /* ---------------- AUTO-GPS ON FIRST ENTRY ---------------- */
  useEffect(() => {
    // Only auto-locate if we don't have initial data (creating new)
    if (!initialLatitude || !initialLongitude) {
        getMyLocation();
    }
  }, []);

  /* ---------------- REAL-TIME SYNC ---------------- */
  useEffect(() => {
    // Update inputs whenever the 'center' state changes (by tap, drag, or GPS)
    setLatInput(center.latitude.toFixed(6));
    setLngInput(center.longitude.toFixed(6));
    
    if (mode === 'main') {
        setPolygon(generatePolygon(center, radius));
        updateDragHandlePosition(radius); 
    }
  }, [center, radius]); 

  /* ---------------- HANDLERS ---------------- */

  // 1. CLICK ANYWHERE TO MARK
  const handleMapPress = (e) => {
    const coords = e.nativeEvent.coordinate;
    setCenter(coords);
    // Smoothly focus map on where you just clicked
    mapRef.current?.animateToRegion({
        ...coords,
        latitudeDelta: region.latitudeDelta,
        longitudeDelta: region.longitudeDelta,
    }, 400);
  };

  // 2. DRAG MARKER TO FINE TUNE
  const handleMarkerDragEnd = (e) => {
    setCenter(e.nativeEvent.coordinate);
  };

  // 3. MANUAL TEXT INPUT CHANGE
  const handleCoordInputBlur = (field) => {
      Keyboard.dismiss();
      const val = field === 'lat' ? latInput : lngInput;
      const numericVal = parseFloat(val);

      if (!isNaN(numericVal)) {
          const newCenter = {
              ...center,
              [field === 'lat' ? 'latitude' : 'longitude']: numericVal
          };
          setCenter(newCenter);
          mapRef.current?.animateToRegion({
              ...newCenter,
              latitudeDelta: region.latitudeDelta,
              longitudeDelta: region.longitudeDelta,
          }, 600);
      }
  };

  /* ---------------- RADIUS LOGIC ---------------- */
  const updateDragHandlePosition = (newRadius) => {
      if (!trackWidth.current) return;
      const ratio = (newRadius - MIN_RADIUS) / (MAX_RADIUS - MIN_RADIUS);
      dragX.setValue(ratio * trackWidth.current);
  };

  const handleTrackLayout = (e) => {
    trackWidth.current = e.nativeEvent.layout.width - BUBBLE_WIDTH; 
    updateDragHandlePosition(radius); 
  };
  
  const handlePanResponderMove = (_, gestureState) => {
      const newX = dragX._value + gestureState.dx;
      const clampedX = Math.max(0, Math.min(newX, trackWidth.current));
      dragX.setValue(clampedX);

      const newRadiusVal = MIN_RADIUS + (clampedX / trackWidth.current) * (MAX_RADIUS - MIN_RADIUS);
      setRadius(Math.round(newRadiusVal / 5) * 5);
  };

  const panResponder = useMemo(() => PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderMove: handlePanResponderMove,
  }), [radius]);

  /* ---------------- UTILS ---------------- */
  const getMyLocation = async () => {
    const ok = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
    if (ok !== PermissionsAndroid.RESULTS.GRANTED) return;

    Geolocation.getCurrentPosition(
      (pos) => {
        const coord = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
        setCenter(coord);
        mapRef.current?.animateToRegion({ ...coord, latitudeDelta: 0.005, longitudeDelta: 0.005 }, 800);
      },
      (err) => Alert.alert("GPS Error", "Couldn't fetch location automatically."),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const generatePolygon = (center, radius) => {
    const points = [];
    const earthRadius = 6371000; 
    for (let i = 0; i < 12; i++) {
      const angle = (i * 30 * Math.PI) / 180; 
      const lat = center.latitude + ((radius * Math.sin(angle)) / earthRadius) * (180 / Math.PI);
      const lng = center.longitude + ((radius * Math.cos(angle)) / earthRadius) * (180 / Math.PI) / Math.cos((center.latitude * Math.PI) / 180);
      points.push({ latitude: lat, longitude: lng });
    }
    return points;
  };

  const saveSite = () => {
    if (onSave) {
        onSave({ mode, lat: center.latitude.toFixed(6), lng: center.longitude.toFixed(6), rad: radius, boundaryId });
    }
    navigation.goBack();
  };

  return (
    <SafeAreaView style={styles.container}>
      <Header title={`Manual Point: ${siteName || ''}`} />

      <View style={styles.mapContainer}>
        <MapView
          ref={mapRef}
          provider={PROVIDER_GOOGLE}
          style={StyleSheet.absoluteFill}
          initialRegion={region}
          onRegionChangeComplete={(r) => setRegion(r)}
          onPress={handleMapPress} // Tap anywhere to point
          customMapStyle={CUSTOM_MAP_STYLE}
        >
          <Marker 
            coordinate={center} 
            pinColor={mode === 'main' ? '#e74c3c' : '#3498db'} 
            draggable // Drag the pin for precision
            onDragEnd={handleMarkerDragEnd}
          />

          {mode === 'main' && (
             <Polygon
                coordinates={polygon}
                fillColor="rgba(248, 151, 10, 0.2)"
                strokeColor="#F8970A"
                strokeWidth={2}
             />
          )}
        </MapView>
        
        {/* Helper Visual Guide */}
        <View style={styles.crosshair} pointerEvents="none">
            <Icon name="add" size={40} color="rgba(0,0,0,0.2)" />
        </View>

        <TouchableOpacity style={styles.myLocationBtn} onPress={getMyLocation}>
          <Icon name="locate" size={22} color="#000" />
        </TouchableOpacity>
      </View>

      <View style={styles.bottomSheet}>
        <View style={styles.row}>
          <View style={styles.inputBox}>
             <Text style={styles.label}>Latitude</Text>
             <TextInput
                style={styles.input}
                value={latInput}
                onChangeText={setLatInput}
                onBlur={() => handleCoordInputBlur('lat')}
                keyboardType="numbers-and-punctuation"
             />
          </View>
          <View style={styles.inputBox}>
             <Text style={styles.label}>Longitude</Text>
             <TextInput
                style={styles.input}
                value={lngInput}
                onChangeText={setLngInput}
                onBlur={() => handleCoordInputBlur('long')}
                keyboardType="numbers-and-punctuation"
             />
          </View>
        </View>

        {mode === 'main' && (
            <>
                <Text style={styles.radiusLabel}>Radius: {radius} m</Text>
                <View style={styles.sliderContainer} onLayout={handleTrackLayout}>
                    <View style={styles.sliderTrack} />
                    <Animated.View
                        style={[styles.dragBubbleWrap, { transform: [{ translateX: dragX }] }]}
                        {...panResponder.panHandlers}
                    >
                        <View style={styles.dragBubble}>
                            <Text style={styles.bubbleText}>{radius}m</Text>
                        </View>
                    </Animated.View>
                </View>
            </>
        )}

        <TouchableOpacity style={styles.proceedBtn} onPress={saveSite}>
          <Text style={styles.proceedText}>Confirm This Location</Text>
        </TouchableOpacity>
      </View>
      <Footer />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  mapContainer: { height: height * 0.55 - HEADER_HEIGHT_APPROX, position: 'relative' },
  crosshair: { position: 'absolute', top: '50%', left: '50%', marginLeft: -20, marginTop: -20, zIndex: 5 },
  myLocationBtn: { position: 'absolute', right: 15, bottom: 20, width: 46, height: 46, borderRadius: 23, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', elevation: 6 },
  bottomSheet: { backgroundColor: '#fff', padding: 20, paddingBottom: FOOTER_HEIGHT_APPROX + 10, borderTopLeftRadius: 25, borderTopRightRadius: 25, elevation: 20, flex: 1, zIndex: 10, marginTop: -25 },
  row: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 15 },
  inputBox: { width: '48%' },
  label: { fontWeight: '700', marginBottom: 6, color: '#073452', fontSize: 13 },
  input: { borderWidth: 1, borderColor: '#eee', borderRadius: 10, height: 45, paddingHorizontal: 15, backgroundColor: '#f9f9f9', color: '#1e1e3f' },
  radiusLabel: { marginTop: 5, fontWeight: '700', fontSize: 14, color: '#073452' },
  sliderContainer: { height: 60, justifyContent: 'center', width: '100%' },
  sliderTrack: { height: 4, backgroundColor: '#eee', borderRadius: 2, position: 'absolute', left: 25, right: 25 },
  dragBubbleWrap: { position: 'absolute', width: 50, height: 50, alignItems: 'center', justifyContent: 'center' },
  dragBubble: { width: 45, height: 45, borderRadius: 22.5, backgroundColor: '#F8970A', alignItems: 'center', justifyContent: 'center', elevation: 5 },
  bubbleText: { color: '#fff', fontWeight: 'bold', fontSize: 11 },
  proceedBtn: { marginTop: 20, backgroundColor: '#073452', paddingVertical: 16, borderRadius: 12, alignItems: 'center', elevation: 2 },
  proceedText: { color: '#fff', fontSize: 15, fontWeight: '700' },
});

export default SiteCreationMapScreen;