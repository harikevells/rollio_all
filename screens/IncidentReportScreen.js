import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Share,
  ActivityIndicator,
  Alert,
  Linking, // Added for potential real-world download action
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import Header from '../components/Header';
import Footer from '../components/Footer';
import AddIncidentModal from '../components/AddIncidentModel';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import RNBlobUtil from 'react-native-blob-util';
import { getUserIncidents,downloadIncidentReportPdf } from '../services/api'; // adjust if needed

import { PermissionsAndroid, Platform } from 'react-native';

const IncidentReportScreen = () => {
  const [data, setData] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [downloadStatus, setDownloadStatus] = useState(null); // State for the status message text
  const [showStatus, setShowStatus] = useState(false); // State to show/hide the status message

  
  const fetchIncidents = async () => {
    const response = await getUserIncidents();
      console.log('Fetched incidents all:', response);

    try {
      const response = await getUserIncidents();
      const today = new Date().setHours(0, 0, 0, 0);

      console.log('Fetched incidents all:', response);

      // Extract count data (optional, based on your use case)
      const { totalIncidents, pendingCount, approvedCount, rejectedCount, data } = response;

      // You can store these counts in state if needed
      // setCounts({ totalIncidents, pendingCount, approvedCount, rejectedCount });
      console.log('Total Incidentsdata:', data);
      console.log('Pending Count:', pendingCount);
      console.log('Approved Count:', approvedCount);
      console.log('Rejected Count:', rejectedCount);

      // Filter and sort incidents
      const filteredSorted = data
      .sort((a, b) => {
        if (a.type === 'Full Day' && b.type !== 'Full Day') return -1;
        if (a.type !== 'Full Day' && b.type === 'Full Day') return 1;
        return 0;
      })
        .map(item => ({
          id: item._id,
          code: item._id.slice(-6).toUpperCase(),
          title: item.title,
          description: item.description,
          incidentDate: item.incidentDate?.split('T')[0] || 'N/A',
          proposal: item.proposal,
          reportedTo: item.reportedTo?.join(', ') || 'N/A',
          reportedDate: item.reportedDate?.split('T')[0] || 'N/A',
          status: item.status || 'Pending',
          approvedBy: item.approvedBy || null,
          type: item.type || '',
          isNew: true
        }));

      setData(filteredSorted);
      console.log('Filtered & Sorted Incidents:', filteredSorted);
    } catch (error) {
      console.error('Error fetching incidents:', error?.response?.data || error.message);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Handles the download action, saves the file internally (simulated),
   * and displays a status message instead of a standard alert.
   */
const requestStoragePermission = async () => {
  if (Platform.OS !== 'android') return true;

  try {
    // request READ & WRITE for backward compatibility
    const perms = [
      PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE,
      PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE,
    ];

    const result = await PermissionsAndroid.requestMultiple(perms);

    const read = result[PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE] === PermissionsAndroid.RESULTS.GRANTED;
    const write = result[PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE] === PermissionsAndroid.RESULTS.GRANTED;

    if (read || write) return true;

    // user denied both
    return false;
  } catch (err) {
    console.warn('requestStoragePermission error', err);
    return false;
  }
};

const openAppSettings = () => {
  Linking.openSettings().catch(() => {
    Alert.alert('Open Settings', 'Please open settings and grant storage permission.');
  });
};

const handleDownload = async (item) => {
  try {
    // 1) Request permission on Android
    if (Platform.OS === 'android') {
      const granted = await requestStoragePermission();
      if (!granted) {
        Alert.alert(
          'Permission required',
          'Storage permission is required to save the report. Open app settings to grant permission?',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Open Settings', onPress: openAppSettings },
          ],
        );
        return;
      }
    }

    // 2) show status
    setDownloadStatus('Downloading...');
    setShowStatus(true);

    // 3) Use the download wrapper (which uses react-native-blob-util)
    const result = await downloadIncidentReportPdf(item.id);

    if (result.success) {
      console.log('✅ File saved to:', result.path);
      setDownloadStatus('Download successful! Saved to Downloads.');
    } else {
      console.warn('❌ Download failed:', result.message);
      setDownloadStatus(`Download failed: ${result.message}`);
    }

    setTimeout(() => {
      setShowStatus(false);
      setDownloadStatus(null);
    }, 3500);
  } catch (err) {
    console.error('handleDownload unexpected error:', err);
    setDownloadStatus('Download failed. Try again.');
    setShowStatus(true);
    setTimeout(() => {
      setShowStatus(false);
      setDownloadStatus(null);
    }, 3500);
  }
};

  

  useEffect(() => {
    fetchIncidents();
  }, []);

  const handleAddIncident = (newIncident) => {
    const newItem = {
      id: Date.now().toString(),
      code: 'Auto' + Math.floor(Math.random() * 1000000),
      isNew: true,
      ...newIncident,
    };
    console.log('New Incident Added:', newItem);
    setData([newItem, ...data]);
   fetchIncidents(); // re-fetch from server to maintain consistency
  // setShowModal(false);
    setShowModal(false);
  };

  const handleShare = async (item) => {
    try {
      const message = `Incident Report\n\nTitle: ${item.title}\nDescription: ${item.description}\nIncident Date: ${item.incidentDate}\nProposal: ${item.proposal}\nReported to: ${item.reportedTo}\nReported Date: ${item.reportedDate}`;
      await Share.share({ message });
    } catch (error) {
      console.log('Share error:', error);
    }
  };
  const getStatusBadgeStyle = (status) => {
  switch (status?.toLowerCase()) {
    case 'approved':
      return { backgroundColor: 'green' };
    case 'pending':
      return { backgroundColor: 'orange' };
    case 'rejected':
      return { backgroundColor: 'red' };
    default:
      return { backgroundColor: 'gray' };
  }
};

 const renderCard = (item) => (
  <View key={item.id} style={styles.card}>
    <View style={styles.cardHeader}>
      <Text style={styles.code}>{item.code}</Text>
      <View style={[styles.badge, getStatusBadgeStyle(item.status)]}>
        <Text style={styles.badgeText}>{item.status}</Text>
      </View>
    </View>
{console.log('Rendering item:', item)}
    <Text style={styles.label}>Title: <Text style={styles.value}>{item.title}</Text></Text>
    <Text style={styles.label}>Description: <Text style={styles.value}>{item.description}</Text></Text>
    <Text style={styles.label}>Incident Date: <Text style={styles.value}>{item.incidentDate}</Text></Text>
    {/* <Text style={styles.label}>Proposal: <Text style={styles.value}>{item.proposal}</Text></Text> */}
    <Text style={styles.label}>Reported to: <Text style={styles.value}>{item.reportedTo}</Text></Text>
    <Text style={styles.label}>Reported Date: <Text style={styles.value}>{item.reportedDate}</Text></Text>

   {item.status?.toLowerCase() === 'approved' && item.approvedBy?.role && (
  <Text style={styles.label}>
    Approved by: <Text style={styles.value}>{item.approvedBy.role}</Text>
  </Text>
)}

{item.status?.toLowerCase() === 'rejected' && item.approvedBy?.role && (
  <Text style={styles.label}>
    Rejected by: <Text style={styles.value}>{item.approvedBy.role}</Text>
  </Text>
)}

    {item.type && (
      <Text style={styles.label}>Type: <Text style={styles.value}>{item.type}</Text></Text>
    )}

    {/* Share Button (commented out in original) */}
    {/* <TouchableOpacity style={styles.shareBtn} onPress={() => handleShare(item)}>
      <Text style={styles.shareText}>Share</Text>
    </TouchableOpacity> */}
    
    {/* NEW Download Button */}
    <TouchableOpacity style={styles.downloadBtn} onPress={() => handleDownload(item)}>
      <Ionicons name="download-outline" size={16} color="#fff" style={{ marginRight: 5 }} />
      <Text style={styles.downloadText}>Download</Text>
    </TouchableOpacity>
  </View>
);


  return (
    <>
      {showStatus && (
        <View style={
          downloadStatus?.includes('successful') 
            ? styles.statusMessageSuccess 
            : styles.statusMessageError
        }>
          <Text style={styles.statusText}>{downloadStatus}</Text>
        </View>
      )}
      <View style={styles.container}>
        <TouchableOpacity style={styles.addButton} onPress={() => setShowModal(true)}>
          <Ionicons name="add-circle-outline" size={24} color="#073452" />
          <Text style={styles.addButtonText}>Add Incident</Text>
        </TouchableOpacity>

        {loading ? (
          <ActivityIndicator size="large" color="#073452" />
        ) : data.length === 0 ? (
          <Text style={{ textAlign: 'center', marginTop: 50 }}>No upcoming incidents found.</Text>
        ) : (
          <ScrollView contentContainerStyle={{ paddingBottom: 130 }}>
            {data.map(renderCard)}
          </ScrollView>
        )}
      </View>
<View style={{ marginBottom: 5 }}> 
      <Footer />
</View>
      <AddIncidentModal
        visible={showModal}
        onClose={() => setShowModal(false)}
        onSubmit={handleAddIncident}
      />
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
    backgroundColor: '#fff',
      color: '#333',
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  addButtonText: {
    marginLeft: 6,
    fontSize: 16,
    fontWeight: '600',
    color: '#073452',
  },
  card: {
    backgroundColor: '#fff',
    padding: 14,
    borderRadius: 10,
    marginBottom: 16,
    elevation: 2,
    borderWidth: 0.5,
    borderColor: '#eee',
      color: '#333',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  code: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#333',
  },
  badge: {
    backgroundColor: 'green',
    paddingVertical: 3,
    paddingHorizontal: 10,
    borderRadius: 6,
  },
  badgeText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '600',
  },
  label: {
    fontSize: 13,
    fontWeight: 'bold',
    marginTop: 6,
    color: '#333',
  },
  value: {
    fontWeight: 'normal',
    color: '#333',

  },
  // Reusing the style idea from shareBtn for the new download button
  downloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#073452', // Dark background color
    marginTop: 12,
    paddingVertical: 6, // Decreased size from 8
    paddingHorizontal: 14, // Decreased size from 18
    alignSelf: 'flex-end', // Aligns to the right
    borderRadius: 6, // Decreased size from 8
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 1.41,
    elevation: 2,
  },
  downloadText: {
    color: '#fff',
    fontSize: 13, // Decreased size from 14
    fontWeight: '600',
  },
  // Original shareBtn style (kept for reference, though not used in renderCard)
  shareBtn: {
    backgroundColor: '#073452',
    marginTop: 12,
    paddingVertical: 6,
    paddingHorizontal: 18,
    alignSelf: 'flex-end',
    borderRadius: 6,
  },
  shareText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
  },
  // New styles for the status message (simulated pop-up/toast)
  statusMessageSuccess: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: '#4CAF50', // Green for success
    padding: 10,
    zIndex: 10,
    alignItems: 'center',
  },
  statusMessageError: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: '#F44336', // Red for error
    padding: 10,
    zIndex: 10,
    alignItems: 'center',
  },
  statusText: {
    color: '#fff',
    fontWeight: 'bold',
  },
});

export default IncidentReportScreen;
