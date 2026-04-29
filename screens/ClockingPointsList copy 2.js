// ClockingPointListScreen.js
import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  FlatList,
  Dimensions,
  SafeAreaView,
  ActivityIndicator,
  RefreshControl,
  Modal,
  Image,
  Share,
  Alert,
  Clipboard,
  Platform,
  ScrollView,
  TextInput,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';

// Import the API function
import { getClockingPointsList } from '../services/api'; // ⚠️ ADJUST PATH: Make sure this path is correct for your project structure
// Import the CommonHeader component
import CommonHeader from '../components/CommonHeader'; // ⚠️ ADJUST PATH: Make sure this path is correct

const { width, height } = Dimensions.get('window');

// Placeholder QR code URI for the modal since the API response often doesn't contain the full image data
const PLACEHOLDER_QR_CODE_URI =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAASwAAAEsAQAAAACnL7qHAAABh0lEQVR42u3awU3DQBBFUVjJgBHYASzABm7ABmIHt8AEjoAEToAEbgA2WpZ8G7x3G+4b3g92jU38v/v+/Tf+v29+Q4iI/4/d70/yR0xMREX+b79N32T0iIiI/9b970/1j0hERH6j79tHjIjo1bV3g6f+ERARERF0/X+3j0hERETQ7f/Bw0dERERx2//l74jo0bH1g4f+EBEREdBv//WHiIiIiIjd/r+dPyIiojc/u4c+EhER0d/v33+AiIiIgO/fP4GIiIiI0O//2/kjoiIiIjq9+/yRERER0e3/w8dHREREr/b3f6AiIiIg+vX/f/ojIiKi2//7c3/XHyIiIvY+f3YBERH7+b9H73f4R0RERLd/yF/yR4RERHc3/Q8fERERt/v/+3zciIiIaPZ//3/ciIiI+tP//f4REREREd3vL7sPIiIivn9uD30iIiIio/v+3y9xREREdPv/R/siIiKi2//v7+SPiIiI2O3/f92HiIiI7t/f7h83+v/5Xy8dPiKie3v//p/qH0g/y6J95sFPAAAAAElFTkSuQmCC';


const ClockingPointListScreen = () => {
  const navigation = useNavigation();

  const [points, setPoints] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [searchText, setSearchText] = useState(''); // Empty search text for initial load

  const [qrModalVisible, setQrModalVisible] = useState(false);
  const [qrModalData, setQrModalData] = useState(null);

  /**
   * Dynamically fetch clocking points from the API.
   */
  const fetchClockingPoints = useCallback(async () => {
    try {
      setLoading(true);
      
      // ✅ Using the actual API call
      const list = await getClockingPointsList(); 

      // Assuming API returns an array of objects like:
      // { _id, clockingId, pointName, siteName, latitude, longitude, geofencingDistance, qrCode }
      setPoints(list);
      
    } catch (err) {
      console.error('fetchClockingPoints error', err);
      Alert.alert('Error', 'Unable to fetch clocking points.');
      setPoints([]); // Clear list on error
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchClockingPoints();
  }, [fetchClockingPoints]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchClockingPoints();
  }, [fetchClockingPoints]);


  const openQrModal = (point) => {
    // Attempt to map API data to modal required fields
    setQrModalData({
      pointName: point.pointName || 'N/A',
      siteName: point.siteName || 'N/A',
      clockingId: point.clockingId || point._id,
      // Use the geofencing details for the coordinates and distance
      latitude: point.latitude || point.geofencingLatitude || '—', 
      longitude: point.longitude || point.geofencingLongitude || '—',
      distance: point.geofencingDistance || '300', // Defaulting to 300 if distance field is missing
      // API might return a URL/base64 in a 'qrCode' field, otherwise use placeholder
      qrCode: point.qrCode || PLACEHOLDER_QR_CODE_URI, 
    });
    setQrModalVisible(true);
  };

  const closeQrModal = () => {
    setQrModalVisible(false);
    setQrModalData(null);
  };

  // --- Share/Download Logic (Kept as is) ---
  const onShare = async () => {
    if (!qrModalData?.qrCode) {
      Alert.alert('No QR', 'No QR image available to share.');
      return;
    }
    try {
      await Share.share({
        title: `${qrModalData.pointName} - QR`,
        message: `${qrModalData.siteName} - ${qrModalData.pointName}`,
        url: qrModalData.qrCode,
      });
    } catch (err) {
      console.warn('share error', err);
      Alert.alert('Share Failed', 'Unable to share QR code.');
    }
  };

  const onDownload = async () => {
    if (!qrModalData?.qrCode) {
      Alert.alert('No QR', 'No QR image available to download.');
      return;
    }

    try {
      if (Platform.OS === 'android' || Platform.OS === 'ios') {
        Clipboard.setString(qrModalData.qrCode);
        Alert.alert(
          'Copied',
          'QR base64 data copied to clipboard. (App needs RNFS for direct save).'
        );
      } else {
        await Share.share({ url: qrModalData.qrCode, title: 'QR Code' });
      }
    } catch (err) {
      console.warn('download fallback error', err);
      Alert.alert('Download Failed', 'Could not download QR. Try Share instead.');
    }
  };
  // ----------------------------------------

  // Render single clocking point card (Matching image_8a5399.png)
  const renderPoint = ({ item }) => {
    return (
      <View style={styles.pointCard}>
        {/* Clocking ID */}
        <Text style={styles.pointId}>{item.clockingId || item._id || 'CLOCKING_—'}</Text>
        
        {/* Actions */}
        <View style={styles.cardActions}>
            <TouchableOpacity style={styles.iconBtn} onPress={() => openQrModal(item)}>
                <Ionicons name="eye-outline" size={20} color="#666" />
            </TouchableOpacity>
 <TouchableOpacity 
  style={styles.iconBtn} 
  onPress={() => navigation.navigate('AddClocking', {
    pointId: item._id, // Pass the point ID for edit mode
    pointName: item.pointName,
    selectedSite: { 
      siteId: item.siteId, 
      siteName: item.siteName 
    },
    latitude: item.latitude,
    longitude: item.longitude,
    radius: item.geofencingDistance,
  })}
>
  <Ionicons name="create-outline" size={20} color="#666" />
</TouchableOpacity>
            <TouchableOpacity style={styles.iconBtn} onPress={() => Alert.alert('Delete', `Delete point ${item.pointName}`)}>
                <Ionicons name="trash-outline" size={20} color="#D9534F" />
            </TouchableOpacity>
        </View>

        <View style={styles.divider} />
        
        {/* Details Row 1 (Site & Point) */}
        <View style={styles.detailRow}>
          <View style={styles.detailItem}>
            <Text style={styles.detailLabel}>Site</Text>
            <Text style={styles.detailValue}>{item.siteName || '—'}</Text>
          </View>
          <View style={styles.detailItem}>
            <Text style={styles.detailLabel}>Point</Text>
            <Text style={styles.detailValue}>{item.pointName || '—'}</Text>
          </View>
        </View>

        {/* Details Row 2 (Coords & Radius) */}
        <View style={styles.detailRow}>
          <View style={styles.detailItem}>
            <Text style={styles.detailLabel}>Latitude</Text>
            <Text style={styles.detailValue}>{item.latitude || item.geofencingLatitude || '—'}</Text>
          </View>
          <View style={styles.detailItem}>
            <Text style={styles.detailLabel}>Longitude</Text>
            <Text style={styles.detailValue}>{item.longitude || item.geofencingLongitude || '—'}</Text>
          </View>
          <View style={styles.detailItem}>
            <Text style={styles.detailLabel}>Radius</Text>
            <Text style={styles.detailValue}>{item.geofencingDistance || '—'}</Text>
          </View>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.fullScreen}>
      {/* Common Header Integration */}
      <CommonHeader title="Clocking point" />

      <View style={styles.contentContainer}>
        {/* Search and Add New Row */}
        <View style={styles.searchContainer}>
          <TextInput
            style={styles.searchInput}
            placeholder="Search by Site or Point Name"
            placeholderTextColor="#888"
            value={searchText}
            onChangeText={setSearchText}
          />
         <TouchableOpacity 
  style={styles.addBtn} 
  onPress={() => navigation.navigate('AddClocking')} // 👈 Changed navigation target
>
  <Ionicons name="add" size={16} color="#000" />
  <Text style={styles.addBtnText}>Add New</Text>
</TouchableOpacity>
        </View>
        
        {/* Conditional rendering for initial loading */}
        {loading && !refreshing ? (
             <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                <ActivityIndicator size="large" color="#1D2448" />
                <Text style={{ marginTop: 12 }}>Loading clocking points...</Text>
            </View>
        ) : (
            <FlatList
                data={points}
                keyExtractor={(it) => it._id?.toString() || Math.random().toString()}
                renderItem={renderPoint}
                contentContainerStyle={{ paddingBottom: 20 }}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
                ListEmptyComponent={
                    <View style={{ alignItems: 'center', marginTop: 40 }}>
                        <Text style={{ color: '#888' }}>No clocking points available.</Text>
                    </View>
                }
            />
        )}
      </View>

      {/* QR Modal (Matching image_8a52e0.png) */}
      <Modal visible={qrModalVisible} animationType="fade" transparent onRequestClose={closeQrModal}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalBox}>
            <ScrollView contentContainerStyle={{ padding: 18 }} nestedScrollEnabled>
              
              <TouchableOpacity onPress={closeQrModal} style={styles.modalCloseIcon}>
                <Ionicons name="close" size={24} color="#333" />
              </TouchableOpacity>

              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Point name : {qrModalData?.pointName}</Text>
              </View>

              {/* QR Code Section */}
              {qrModalData?.qrCode ? (
                <View style={{ alignItems: 'center', marginVertical: 12 }}>
                  <Text style={styles.qrLabel}>QR Code</Text> 
                  <Image
                    source={{ uri: qrModalData.qrCode }}
                    style={styles.qrImage}
                  />
                  {console.log('QR Code URI:', qrModalData)}
                  <Text style={styles.siteNameQRLabel}>Site Name - {qrModalData.siteName}</Text>
                  <Text style={styles.qrSubLabel}>{qrModalData.pointName}</Text>
                </View>
              ) : (
                <View style={{ alignItems: 'center', paddingVertical: 20 }}>
                  <Text>No QR available</Text>
                </View>
              )}

              {/* Coordinates and Distance Box */}
              <View style={styles.metaRow}>
                <View style={styles.metaCol(false)}>
                  <Text style={styles.metaLabel}>Latitude</Text>
                  <Text style={styles.metaValue}>{qrModalData?.latitude ?? '-'}</Text>
                </View>
                <View style={styles.metaCol(false)}>
                  <Text style={styles.metaLabel}>Longitute</Text>
                  <Text style={styles.metaValue}>{qrModalData?.longitude ?? '-'}</Text>
                </View>
                <View style={styles.metaCol(true)}>
                  <Text style={styles.metaLabel}>Distance</Text>
                  <Text style={styles.metaValue}>{qrModalData?.distance ?? '-'}</Text>
                </View>
              </View>

              {/* Actions */}
              <View style={styles.modalActionsRow}>
                <TouchableOpacity style={styles.downloadBtn} onPress={onDownload}>
                  <Ionicons name="download-outline" size={18} color="#fff" />
                  <Text style={styles.downloadBtnText}> Download</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.shareBtn} onPress={onShare}>
                  <Ionicons name="share-social-outline" size={18} color="#2A3750" />
                  <Text style={styles.shareBtnText}> Share</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

export default ClockingPointListScreen;

const styles = StyleSheet.create({
  // Adjusted for CommonHeader
  fullScreen: { 
      flex: 1, 
      backgroundColor: '#073452', // Match header background 
  },
  contentContainer: {
    flex: 1,
    backgroundColor: '#fff',
    paddingHorizontal: width * 0.04,
    paddingTop: 15,
  },
  
  // Search Bar and Add New
  searchContainer: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    justifyContent: 'space-between', 
    marginBottom: 20,
    paddingHorizontal: 0,
  },
  searchInput: {
    flex: 1,
    height: 45,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ccc',
    paddingHorizontal: 15,
    marginRight: 10,
    fontSize: 14,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#000',
  },
  addBtnText: {
    color: '#000',
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 4,
  },

  // Clocking Point Card (image_8a5399.png)
  pointCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 15,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E6E6E6',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  pointId: {
    fontSize: 14,
    fontWeight: '800',
    color: '#333',
    marginBottom: 8,
  },
  cardActions: {
    position: 'absolute',
    top: 15,
    right: 15,
    flexDirection: 'row',
  },
  iconBtn: {
    marginLeft: 10,
  },
  divider: { height: 1, backgroundColor: '#F0F0F0', marginBottom: 10 },
  
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  detailItem: {
    flex: 1,
    marginRight: 10,
  },
  detailLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#888',
    marginBottom: 4,
  },
  detailValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1D2448',
  },

  // QR Modal (image_8a52e0.png)
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modalBox: { 
    width: width * 0.92, 
    backgroundColor: '#fff', 
    borderRadius: 18, 
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 8, 
  },
  modalCloseIcon: {
    position: 'absolute',
    top: 10,
    right: 10,
    zIndex: 10,
    padding: 8,
    backgroundColor: 'rgba(255,255,255,0.7)',
    borderRadius: 15,
  },
  modalHeader: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    justifyContent: 'center',
    marginBottom: 10,
    marginTop: 10,
  },
  modalTitle: { 
    fontSize: 18, 
    fontWeight: '800', 
    color: '#222',
  },

  qrLabel: { 
    fontSize: 14, 
    fontWeight: '700', 
    color: '#333',
    marginBottom: 8,
  },
  qrImage: {
    width: 200, 
    height: 200, 
    resizeMode: 'contain', 
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#eee',
  },
  siteNameQRLabel: { 
    marginTop: 8, 
    color: '#444',
    fontSize: 14,
    fontWeight: '700',
  },
  qrSubLabel: {
    color: '#888',
    fontSize: 12,
    marginTop: 2,
  },

  // Meta Row for Coords/Distance
  metaRow: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#EFEFEF',
    backgroundColor: '#fff',
    marginTop: 15,
  },
  metaCol: (last) => ({ 
    flex: 1, 
    alignItems: 'center',
    borderRightWidth: last ? 0 : 1,
    borderRightColor: '#EFEFEF',
  }),
  metaLabel: { 
    color: '#198754', 
    fontWeight: '700',
    fontSize: 12,
  },
  metaValue: { 
    marginTop: 6, 
    color: '#1D2433', 
    fontWeight: '700',
    fontSize: 14,
  },
  
  // Modal Actions
  modalActionsRow: { 
    flexDirection: 'row', 
    marginTop: 30, 
    justifyContent: 'space-between',
  },
  downloadBtn: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    backgroundColor: '#2A3750', 
    paddingHorizontal: 25, 
    paddingVertical: 12, 
    borderRadius: 8, 
    flex: 1,
    justifyContent: 'center',
    marginRight: 8,
  },
  downloadBtnText: { 
    color: '#fff', 
    fontWeight: '800',
    fontSize: 15,
  },
  shareBtn: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    backgroundColor: '#fff',
    borderWidth: 1, 
    borderColor: '#2A3750', 
    paddingHorizontal: 25, 
    paddingVertical: 12, 
    borderRadius: 8,
    flex: 1,
    justifyContent: 'center',
    marginLeft: 8,
  },
  shareBtnText: { 
    color: '#2A3750', 
    fontWeight: '700', 
    marginLeft: 6,
    fontSize: 15,
  },
});