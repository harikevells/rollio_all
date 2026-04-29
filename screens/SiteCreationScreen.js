import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  SafeAreaView,
  Dimensions,
  Alert,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation, useRoute } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import geofenceService from '../components/BackgroundGeofenceService';

// --- Import the shared components ---
import Header from '../components/Header'; // Adjust path as necessary
import Footer from '../components/Footer'; // Adjust path as necessary

// --- Import the actual API service functions ---
import { createSite, updateSite, fetchUserProfile } from '../services/api'; // <--- ASSUMING YOUR API FUNCTIONS ARE IN THIS FILE

// Constants derived from Footer styles (must be approximated if styles are complex)
const FOOTER_HEIGHT_APPROX = 65;
const HEADER_HEIGHT_APPROX = 120; // Based on the provided Header styling/padding

// Initial boundary state structure
const initialBoundary = { lat: '', long: '', id: Date.now() };

const SiteCreationScreen = () => {
  const navigation = useNavigation();
  const route = useRoute();

  const siteToEdit = route.params?.siteToEdit;

  // --- STATE INITIALIZATION ---
  const [siteId, setSiteId] = useState(siteToEdit?.id || null);
  const [siteName, setSiteName] = useState(siteToEdit?.name || '');
  const [latitude, setLatitude] = useState(siteToEdit?.lat || '');
  const [longitude, setLongitude] = useState(siteToEdit?.long || '');
  const [radius, setRadius] = useState(String(siteToEdit?.radius || 30));
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [boundaries, setBoundaries] = useState(
    (siteToEdit?.boundaries && siteToEdit.boundaries.length > 0)
      ? siteToEdit.boundaries.map(b => ({ ...b, id: b.id || Date.now() + Math.random() }))
      : [initialBoundary]
  );

  const headerTitle = siteToEdit ? "Edit Site" : "New Site Creation";

  // --- UNIVERSAL CALLBACK FROM MAP SCREEN ---

  const handleSaveLocationFromMap = ({ mode, lat, lng, rad, boundaryId }) => {
    if (mode === 'main') {
      // Update main site coordinates
      setLatitude(lat);
      setLongitude(lng);
      setRadius(String(rad));
    } else if (mode === 'boundary') {
      // Update a specific boundary coordinate
      setBoundaries(boundaries.map(boundary =>
        boundary.id === boundaryId ? { ...boundary, lat: lat, long: lng } : boundary
      ));
    }
  };

  // --- HANDLERS ---

  const handleGetLocation = () => {
    navigation.navigate('SiteMapLocation', {
      mode: 'main',
      siteName: siteName || 'New Site',
      initialLatitude: latitude,
      initialLongitude: longitude,
      initialRadius: radius,
      onSave: handleSaveLocationFromMap,
    });
  };

  const handleEditBoundaryLocation = (boundary) => {
    navigation.navigate('SiteMapLocation', {
      mode: 'boundary',
      siteName: siteName || 'New Site',
      boundaryId: boundary.id,
      initialLatitude: boundary.lat,
      initialLongitude: boundary.long,
      onSave: handleSaveLocationFromMap,
    });
  };

  const handleAddBoundary = () => {
    setBoundaries([...boundaries, { lat: '', long: '', id: Date.now() }]);
  };

  const handleRemoveBoundary = (id) => {
    // We filter the boundary out
    const updatedBoundaries = boundaries.filter(b => b.id !== id);

    // Check if the array is now empty. If so, re-add a single initial boundary 
    // to maintain a consistent state for the input UI.
    if (updatedBoundaries.length === 0) {
      setBoundaries([initialBoundary]);
    } else {
      setBoundaries(updatedBoundaries);
    }
  };

  const handleBoundaryInputChange = (id, field, value) => {
    setBoundaries(boundaries.map(boundary =>
      boundary.id === id ? { ...boundary, [field]: value } : boundary
    ));
  };

  const handleSubmit = async () => {
    if (isSubmitting) return;

    if (!siteName || !latitude || !longitude || !radius) {
      Alert.alert('Validation Error', 'Site Name, Latitude, Longitude, and Radius are required.');
      return;
    }

    setIsSubmitting(true);

    const apiBoundaries = boundaries
      .filter(b => b.lat && b.long)
      .map(b => ({
        latitude: parseFloat(b.lat),
        longitude: parseFloat(b.long),
      }));

    const payload = {
      siteName: siteName,
      latitude: parseFloat(latitude),
      longitude: parseFloat(longitude),
      geofencingDistance: parseInt(radius, 10),
      boundary: apiBoundaries,
    };

    try {
      if (siteId) {
        console.log('Updating site with ID:', siteId);
        await updateSite(siteId, payload);
        Alert.alert('Success', 'Site updated successfully!');
      } else {
        await createSite(payload);
        Alert.alert('Success', 'New site created successfully!');
      }

      // --- AUTO REFRESH LOGIC ---
      try {
        console.log('Refreshing user profile to update geofence data...');
        const updatedProfile = await fetchUserProfile();
        if (updatedProfile) {
          const oldUserDataStr = await AsyncStorage.getItem('userData');
          const oldUserData = oldUserDataStr ? JSON.parse(oldUserDataStr) : {};

          // Merge updated profile into existing userData (preserving token etc)
          const newUserData = { ...oldUserData, ...updatedProfile };

          await AsyncStorage.setItem('userData', JSON.stringify(newUserData));

          // Reload service with new data
          await geofenceService.loadUserData();
          console.log('✅ Geofence data reloaded successfully.');
        }
      } catch (refreshErr) {
        console.warn('⚠️ Auto-refresh failed, user may need to re-login:', refreshErr);
      }

      navigation.goBack();
    } catch (error) {
      const errorMessage = error?.message || 'An unknown error occurred during submission.';
      Alert.alert('Submission Failed', errorMessage);
    } finally {
      setIsSubmitting(false);
    }
  }

  // Custom component for rendering a single boundary coordinate pair 
  const BoundaryInput = ({ boundary, index, onChange, onEditLocation, onRemove }) => (
    <View style={styles.boundaryContainer} key={boundary.id}>
      <Text style={styles.coordinateLabel}>Boundary Point {index + 1}</Text>
      <View style={styles.row}>
        <View style={styles.halfInput}>
          <Text style={styles.label}>Latitude</Text>
          <TextInput
            style={styles.inputBoundary}
            value={boundary.lat}
            onChangeText={(value) => onChange(boundary.id, 'lat', value)}
            keyboardType="numeric"
            placeholder="0.000000"
          />
        </View>
        <View style={[styles.halfInput, styles.boundaryRow]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Longitude</Text>
            <TextInput
              style={styles.inputBoundary}
              value={boundary.long}
              onChangeText={(value) => onChange(boundary.id, 'long', value)}
              keyboardType="numeric"
              placeholder="0.000000"
            />
          </View>

          {/* Get Boundary Location Button */}
          <TouchableOpacity
            style={styles.targetIcon}
            onPress={() => onEditLocation(boundary)}
          >
            <Icon name="crosshairs-gps" size={24} color="#2c3e50" />
          </TouchableOpacity>

          {/* Remove Button - NOW SHOWN UNCONDITIONALLY */}
          <TouchableOpacity
            style={styles.removeIcon}
            onPress={() => onRemove(boundary.id)}
          >
            <Icon name="close-circle-outline" size={24} color="red" />
          </TouchableOpacity>

        </View>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>

      {/* 1. Header Integration */}
      <Header title={headerTitle} />

      <View style={styles.contentWrapper}>
        <ScrollView contentContainerStyle={styles.content}>

          {/* Form Content... */}
          <Text style={styles.label}>Site Name</Text>
          <TextInput
            style={styles.inputMain}
            value={siteName}
            onChangeText={setSiteName}
            placeholder="Enter Site Name"
            editable={!isSubmitting}
          />

          <Text style={styles.label}>Main Location (Latitude/Longitude/Radius)</Text>
          <View style={styles.row}>
            <View style={styles.thirdInput}>
              <Text style={styles.labelSmall}>Latitude</Text>
              <TextInput
                style={styles.inputMainSmall}
                value={latitude}
                onChangeText={setLatitude}
                keyboardType="numeric"
                placeholder="0.000000"
                editable={!isSubmitting}
              />
            </View>
            <View style={styles.thirdInput}>
              <Text style={styles.labelSmall}>Longitude</Text>
              <TextInput
                style={styles.inputMainSmall}
                value={longitude}
                onChangeText={setLongitude}
                keyboardType="numeric"
                placeholder="0.000000"
                editable={!isSubmitting}
              />
            </View>
            <View style={styles.thirdInput}>
              <Text style={styles.labelSmall}>Radius (m)</Text>
              <TextInput
                style={styles.inputMainSmall}
                value={String(radius)}
                onChangeText={(val) => setRadius(val.replace(/[^0-9]/g, ''))}
                keyboardType="numeric"
                placeholder="30"
                editable={!isSubmitting}
              />
            </View>
          </View>

          <View style={styles.getLocationContainer}>
            <TouchableOpacity
              style={styles.getLocationButton}
              onPress={handleGetLocation}
              disabled={isSubmitting}
            >
              <Text style={styles.getLocationText}>Get Main Location</Text>
            </TouchableOpacity>
          </View>

          <Text style={[styles.label, styles.sectionTitle]}>Boundary Coordinates ({boundaries.length} points)</Text>

          {boundaries.map((boundary, index) => (
            <BoundaryInput
              key={boundary.id}
              boundary={boundary}
              index={index}
              onChange={handleBoundaryInputChange}
              onEditLocation={handleEditBoundaryLocation}
              onRemove={handleRemoveBoundary}
            />
          ))}

          <TouchableOpacity
            style={styles.addMoreButton}
            onPress={handleAddBoundary}
            disabled={isSubmitting}
          >
            <Text style={styles.addMoreText}>+ Add More Boundary Point</Text>
          </TouchableOpacity>

          <View style={styles.submitContainer}>
            <TouchableOpacity
              style={[styles.submitButton, isSubmitting && styles.submitButtonDisabled]}
              onPress={handleSubmit}
              disabled={isSubmitting}
            >
              <Text style={styles.submitButtonText}>
                {isSubmitting ? 'Processing...' : (siteToEdit ? 'Save Changes' : 'Submit Site')}
              </Text>
            </TouchableOpacity>
          </View>

        </ScrollView>
      </View>

      {/* 2. Footer Integration */}
      <Footer />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f6fa' },
  contentWrapper: {
    flex: 1,
    // Ensure content is not hidden behind the footer
    paddingBottom: FOOTER_HEIGHT_APPROX,
  },
  content: { padding: 20, paddingBottom: 100 },
  label: { fontSize: 16, fontWeight: '600', color: '#333', marginBottom: 8 },
  labelSmall: { fontSize: 12, fontWeight: '600', color: '#333', marginBottom: 5 },

  inputMain: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    color: '#333',
    marginBottom: 20,
    backgroundColor: '#fff',
  },
  inputMainSmall: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 10,
    fontSize: 14,
    color: '#333',
    backgroundColor: '#fff',
  },

  inputBoundary: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 10,
    fontSize: 14,
    color: '#333',
    backgroundColor: '#fff',
  },

  boundaryContainer: {
    marginBottom: 15,
    padding: 10,
    backgroundColor: '#fff',
    borderRadius: 8,
    borderLeftWidth: 4,
    borderLeftColor: '#F8970A',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 1,
    elevation: 1,
  },
  coordinateLabel: {
    fontSize: 15,
    fontWeight: 'bold',
    marginBottom: 10,
    color: '#2c3e50',
  },

  row: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  halfInput: { width: '48%' },
  thirdInput: { width: '31%' },

  getLocationContainer: { alignItems: 'flex-end', marginBottom: 20 },
  getLocationButton: {
    backgroundColor: '#00a800',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 4,
  },
  getLocationText: { color: '#fff', fontSize: 12, fontWeight: 'bold' },
  sectionTitle: { marginTop: 10, fontSize: 18, color: '#2c3e50', marginBottom: 20 },

  boundaryRow: { flexDirection: 'row', alignItems: 'center' },
  targetIcon: { marginLeft: 10, alignSelf: 'center', marginBottom: 0 },
  removeIcon: { marginLeft: 10, alignSelf: 'center', marginBottom: 0 },

  addMoreButton: { alignSelf: 'flex-start', marginTop: 5, marginBottom: 30 },
  addMoreText: { color: '#2c3e50', fontWeight: 'bold', fontSize: 16 },

  submitContainer: {
    paddingVertical: 10,
    borderTopWidth: 1,
    borderColor: '#eee',
    marginTop: 20,
  },
  submitButton: {
    backgroundColor: '#2c3e50',
    padding: 15,
    borderRadius: 8,
    alignItems: 'center',
  },
  submitButtonDisabled: {
    backgroundColor: '#95a5a6',
  },
  submitButtonText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
});

export default SiteCreationScreen;