// AddClockingScreen.js (FIXED with stable site selection)

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  TextInput,
  Alert,
  ScrollView,
  ActivityIndicator,
  Modal, 
  FlatList,
  Keyboard,
  Dimensions,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useNavigation, useRoute, useFocusEffect } from '@react-navigation/native';

// Import API functions
import { createClockingPoint, getSitesAndPointsList, updateClockingPoint } from '../services/api'; 
import CommonHeader from "../components/CommonHeader"; 

const { height } = Dimensions.get('window');

const AddClockingScreen = () => {
  const navigation = useNavigation();
  const route = useRoute();
  
  const [availableSites, setAvailableSites] = useState([]);
  const [isLoadingSites, setIsLoadingSites] = useState(true);

  // State for form fields
  const [selectedSite, setSelectedSite] = useState(null); 
  const [pointName, setPointName] = useState(''); 
  
  // Location state
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [radius, setRadius] = useState('');
  
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isModalVisible, setIsModalVisible] = useState(false);

  // Check if we're in edit mode
  const isEditMode = !!route.params?.pointId;
  const pointId = route.params?.pointId;

  // 🎯 FIX: Initialize state from route params in a separate effect
  useEffect(() => {
    console.log('Initializing from route params:', route.params);
    
    if (route.params?.pointName) {
      setPointName(route.params.pointName);
    }
    if (route.params?.latitude) {
      setLatitude(String(route.params.latitude));
    }
    if (route.params?.longitude) {
      setLongitude(String(route.params.longitude));
    }
    if (route.params?.radius) {
      setRadius(String(route.params.radius));
    }
    // 🎯 CRITICAL: Don't set selectedSite here - wait for fetchSites to complete
  }, [route.params]);

  // 🎯 API INTEGRATION: Use the real getSitesAndPointsList function
  const fetchSites = useCallback(async () => {
    setIsLoadingSites(true);
    try {
      const list = await getSitesAndPointsList(); 
      
      const uniqueSites = list.reduce((acc, current) => {
        const currentSiteId = current.site_id; 
        if (!currentSiteId || !current.siteName) return acc;

        const existing = acc.find(site => site.siteId === currentSiteId);
        if (!existing) {
          acc.push({ siteId: currentSiteId, siteName: current.siteName });
        }
        return acc;
      }, []);

      setAvailableSites(uniqueSites);
      console.log('Fetched and processed sites:', uniqueSites);
      
      // 🎯 CRITICAL FIX: Handle site selection AFTER sites are loaded
      if (isEditMode && route.params?.selectedSite) {
        // Find the exact site from available sites that matches the one from params
        const matchedSite = uniqueSites.find(site => 
          site.siteId === route.params.selectedSite.siteId
        );
        if (matchedSite) {
          console.log('Matched site for edit mode:', matchedSite);
          setSelectedSite(matchedSite);
        } else {
          console.log('No matching site found, using first available');
          setSelectedSite(uniqueSites[0]);
        }
      } 
      // Auto-select first site only if not in edit mode and no site selected
      else if (!selectedSite && uniqueSites.length > 0 && !isEditMode) {
        setSelectedSite(uniqueSites[0]);
      }

    } catch (error) {
      Alert.alert('API Error', 'Failed to fetch sites list.');
      setAvailableSites([]); 
    } finally {
      setIsLoadingSites(false);
    }
  }, [isEditMode, route.params]); // 🎯 REMOVED selectedSite from dependencies

  useFocusEffect(
    useCallback(() => {
      fetchSites();
    }, [fetchSites])
  );

  // Effect to capture location data passed back from the Map screen
  useEffect(() => {
    console.log('Route params received:', route.params);
    
    if (route.params) {
      // Update location data if provided
      if (route.params.latitude && route.params.longitude && route.params.radius) {
        setLatitude(String(route.params.latitude));
        setLongitude(String(route.params.longitude));
        setRadius(String(route.params.radius));
      }
      
      // Restore selectedSite and pointName if they were passed back
      if (route.params.selectedSite) {
        setSelectedSite(route.params.selectedSite);
      }
      if (route.params.pointName !== undefined) {
        setPointName(route.params.pointName);
      }
    }
  }, [route.params]);

  const handleOpenModal = () => {
    Keyboard.dismiss(); 
    setIsModalVisible(true);
  };

  const handleSelectSite = (site) => {
    setSelectedSite(site);
    setIsModalVisible(false);
  };

  const handleGetLocation = () => {
    if (!selectedSite) {
        Alert.alert('Missing Site', 'Please select a Site Name before getting the location.');
        return;
    }
    
    // Navigate to MapLocation with current data
    navigation.navigate('MapLocation', { 
      siteName: selectedSite.siteName,
      pointName: pointName || 'New Point',
      currentLat: latitude,
      currentLon: longitude,
      currentRadius: radius,
      // Pass current form data for restoration
      selectedSite: selectedSite,
      pointName: pointName,
      // Pass edit mode info to MapLocation
      isEditMode: isEditMode,
      pointId: pointId,
    });
  };

  // 🎯 HANDLE SUBMIT - SUPPORTS BOTH CREATE AND UPDATE
  const handleSubmit = async () => {
    if (!selectedSite?.siteId || !pointName || !latitude || !longitude || !radius) {
      Alert.alert('Validation Error', 'Please complete all fields (Site Name, Point Name, Location, and Radius).');
      return;
    }
    
    setIsSubmitting(true);

    const payload = {
      pointName: pointName,
      siteName: selectedSite.siteName,
      siteId: selectedSite.siteId,
      latitude: parseFloat(latitude), // Convert to number as per API
      longitude: parseFloat(longitude), // Convert to number as per API
      geofencingDistance: parseInt(radius), // Convert to number as per API
    };

    try {
      let response;
      
      if (isEditMode) {
        // 🌟 UPDATE EXISTING CLOCKING POINT
        console.log('Updating clocking point with ID:', pointId, 'Payload:', payload);
        response = await updateClockingPoint(pointId, payload);
        
        Alert.alert(
          'Success', 
          response.message || 'Clocking point updated successfully.'
        );
      } else {
        // 🌟 CREATE NEW CLOCKING POINT
        response = await createClockingPoint(payload);
        Alert.alert(
          'Success', 
          response.message || 'Clocking point created successfully.'
        );
      }
      
      // Navigate back to list after success
      navigation.navigate('ClockingScreenList'); 
      
    } catch (error) {
      const errorMessage = error.message || `Failed to ${isEditMode ? 'update' : 'create'} clocking point. Check console for details.`;
      Alert.alert('API Error', errorMessage);
    } finally {
      setIsSubmitting(false);
    }
  };

  // --- Site Selection Modal Component ---
  const SiteSelectionModal = () => (
    <Modal
      visible={isModalVisible}
      animationType="slide"
      transparent={true}
      onRequestClose={() => setIsModalVisible(false)}
    >
        <View style={styles.modalBackdrop}>
            <View style={styles.modalContainer}>
                <Text style={styles.modalTitle}>Select Site</Text>
                
                <Text style={styles.siteCountText}>
                  {availableSites.length} site{availableSites.length !== 1 ? 's' : ''} available
                </Text>
                
                {isLoadingSites ? (
                    <ActivityIndicator size="large" color="#1D2448" style={{ padding: 20 }} />
                ) : (
                    <>
                        <View style={styles.listWrapper}>
                            {availableSites.length > 0 ? (
                                <FlatList
                                    data={availableSites}
                                    scrollEnabled={true}
                                    keyExtractor={(item) => item.siteId}
                                    renderItem={({ item }) => (
                                        <TouchableOpacity 
                                            style={[
                                                styles.siteItem,
                                                selectedSite?.siteId === item.siteId && styles.selectedSiteItem
                                            ]} 
                                            onPress={() => handleSelectSite(item)} 
                                        >
                                            <Text style={styles.siteItemText}>{item.siteName}</Text>
                                            {selectedSite?.siteId === item.siteId && (
                                                <Ionicons name="checkmark" size={20} color="#1D2448" />
                                            )}
                                        </TouchableOpacity>
                                    )}
                                    showsVerticalScrollIndicator={true}
                                />
                            ) : (
                                <View style={styles.emptyList}>
                                    <Text style={styles.emptyListText}>No sites available.</Text>
                                    <TouchableOpacity onPress={fetchSites} style={styles.retryButton}>
                                        <Text style={styles.retryButtonText}>Retry Fetch</Text>
                                    </TouchableOpacity>
                                </View>
                            )}
                        </View>
                        <TouchableOpacity 
                            style={styles.modalCloseButton} 
                            onPress={() => setIsModalVisible(false)}
                        >
                            <Text style={styles.modalCloseText}>Close</Text>
                        </TouchableOpacity>
                    </>
                )}
            </View>
        </View>
    </Modal>
  );

  // 🎯 FIX: Show loading state while sites are being fetched
  if (isLoadingSites && isEditMode) {
    return (
      <View style={styles.container}>
        <CommonHeader title={isEditMode ? "Update clocking" : "Add clocking"} />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#1D2448" />
          <Text style={styles.loadingText}>Loading sites...</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
       {/* DYNAMIC HEADER TITLE BASED ON MODE */}
       <CommonHeader title={isEditMode ? "Update clocking" : "Add clocking"} />
      <SiteSelectionModal />
      
      <ScrollView contentContainerStyle={styles.content}>
        
        {/* Site Name */}
        <Text style={styles.label}>Site Name</Text>
        <TouchableOpacity 
            style={styles.dropdown} 
            onPress={handleOpenModal} 
            disabled={isLoadingSites}
        >
            <Text style={[styles.dropdownText, !selectedSite && styles.placeholderText]}>
                {isLoadingSites ? "Loading Sites..." : selectedSite ? selectedSite.siteName : "Select Site"}
            </Text>
            <Ionicons name="chevron-down" size={20} color="#333" />
        </TouchableOpacity>
        
        {/* Point Name Input */}
        <Text style={styles.label}>Point name</Text>
        <TextInput 
          style={styles.input}
          value={pointName}
          onChangeText={setPointName}
          placeholder="Enter Point Name"
          editable={!isSubmitting}
        />

        {/* Location Box */}
        <View style={styles.locationBox}>
          <View style={styles.coordRow}>
            <Text style={styles.coordLabel}>Latitude : </Text>
            <Text style={styles.coordValue}>{latitude || '—'}</Text>
            <Text style={styles.coordLabel}>Longtitude : </Text>
            <Text style={styles.coordValue}>{longitude || '—'}</Text>
          </View>
          <Text style={styles.radiusText}>Radius : {radius || '—'}</Text>

          <TouchableOpacity 
            style={styles.getLocationBtn} 
            onPress={handleGetLocation} 
            disabled={isSubmitting || !selectedSite}
          >
            <Text style={styles.getLocationText}>
              {isEditMode ? "Update Location" : "Get Location"}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Submit/Update Button */}
        <TouchableOpacity 
            style={[styles.submitBtn, 
                    (!selectedSite?.siteId || !pointName || !latitude || !longitude || !radius || isSubmitting) && styles.disabledBtn
            ]} 
            onPress={handleSubmit} 
            disabled={isSubmitting || !selectedSite?.siteId || !pointName || !latitude || !longitude || !radius}
        >
          {isSubmitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.submitText}>
              {isEditMode ? "Update" : "Submit"}
            </Text>
          )}
        </TouchableOpacity>

      </ScrollView>
    </View>
  );
};

// --- UPDATED STYLES ---
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#fff', },
    content: { padding: 20, paddingBottom: 50, },
    loadingContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
    },
    loadingText: {
      marginTop: 12,
      fontSize: 16,
      color: '#666',
    },
    label: { fontSize: 14, fontWeight: '600', color: '#333', marginTop: 15, marginBottom: 5, },
     input: { height: 50, borderColor: '#ccc', borderWidth: 1, borderRadius: 8, paddingHorizontal: 15, backgroundColor: '#fff', fontSize: 16, color: '#333' },
      dropdown: { flexDirection: 'row', alignItems: 'center', height: 50, borderColor: '#ccc', borderWidth: 1, borderRadius: 8, paddingHorizontal: 15, backgroundColor: '#fff', justifyContent: 'space-between', zIndex: 1, },
    dropdownText: { fontSize: 16, color: '#333', flex: 1, },
    placeholderText: { color: '#999', },
    locationBox: { marginTop: 25, padding: 20, backgroundColor: '#F5F5F5', borderRadius: 10, borderWidth: 1, borderColor: '#E0E0E0', },
    coordRow: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 10, },
    coordLabel: { fontSize: 14, fontWeight: '600', color: '#555', },
    coordValue: { fontSize: 14, fontWeight: '700', color: '#1D2448', marginRight: 10, },
    radiusText: { fontSize: 14, fontWeight: '600', color: '#555', marginBottom: 15, },
    getLocationBtn: { backgroundColor: '#4CAF50', padding: 12, borderRadius: 8, alignItems: 'center', marginTop: 10, },
    getLocationText: { color: '#fff', fontWeight: '700', fontSize: 16, },
    submitBtn: { backgroundColor: '#1D2448', padding: 15, borderRadius: 8, alignItems: 'center', marginTop: 30, minHeight: 50, },
    disabledBtn: { opacity: 0.5, },
    submitText: { color: '#fff', fontWeight: '700', fontSize: 16, },
    
    // MODAL STYLES
    modalBackdrop: { 
        flex: 1, 
        justifyContent: 'center', 
        alignItems: 'center', 
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
    },
    modalContainer: { 
        width: '85%', 
        height: '40%', 
        backgroundColor: 'white', 
        borderRadius: 12, 
        padding: 20,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 3.84,
        elevation: 5,
    },
    modalTitle: { 
        fontSize: 20, 
        fontWeight: 'bold', 
        marginBottom: 10, 
        color: '#1D2448', 
        textAlign: 'center',
    },
    siteCountText: {
        fontSize: 14,
        color: '#666',
        textAlign: 'center',
        marginBottom: 15,
    },
    listWrapper: { 
        flex: 1,
        marginVertical: 10,
        borderWidth: 1,
        borderColor: '#E0E0E0',
        borderRadius: 8,
        backgroundColor: '#FAFAFA',
    },
    siteItem: { 
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 15, 
        paddingHorizontal: 15,
        borderBottomWidth: 1, 
        borderBottomColor: '#E8E8E8',
    },
    selectedSiteItem: {
        backgroundColor: '#E8EDFF',
    },
    siteItemText: { 
        fontSize: 16, 
        color: '#333',
        flex: 1,
    },
    emptyList: { 
        padding: 30, 
        alignItems: 'center', 
        justifyContent: 'center',
    },
    emptyListText: { 
        textAlign: 'center', 
        color: '#888', 
        marginBottom: 15,
        fontSize: 16,
    },
    retryButton: { 
        backgroundColor: '#1D2448', 
        paddingVertical: 10, 
        paddingHorizontal: 20, 
        borderRadius: 6,
    },
    retryButtonText: { 
        color: '#fff', 
        fontWeight: '600',
        fontSize: 14,
    },
    modalCloseButton: { 
        marginTop: 15, 
        backgroundColor: '#1D2448', 
        padding: 12, 
        borderRadius: 8, 
        alignItems: 'center',
    },
    modalCloseText: { 
        fontWeight: '600', 
        color: '#fff',
        fontSize: 16,
    }
});

export default AddClockingScreen;