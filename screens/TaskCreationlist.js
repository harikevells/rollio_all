// TaskCreationListScreen.js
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
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
// import { getTasksList } from '../services/api'; // adjust path if necessary

const { width } = Dimensions.get('window');

// --- MOCK DATA FOR SCREENSHOT INTEGRATION ---
// Mock QR code data - replace with a real base64 or public image URI
const MOCK_QR_CODE_URI =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAASwAAAEsAQAAAACnL7qHAAABh0lEQVR42u3awU3DQBBFUVjJgBHYASzABm7ABmIHt8AEjoAEToAEbgA2WpZ8G7x3G+4b3g92jU38v/v+/Tf+v29+Q4iI/4/d70/yR0xMREX+b79N32T0iIiI/9b970/1j0hERH6j79tHjIjo1bV3g6f+ERARERF0/X+3j0hERETQ7f/Bw0dERERx2//l74jo0bH1g4f+EBEREdBv//WHiIiIiIjd/r+dPyIiojc/u4c+EhER0d/v33+AiIiIgO/fP4GIiIiI0O//2/kjoiIiIjq9+/yRERER0e3/w8dHREREr/b3f6AiIiIg+vX/f/ojIiKi2/97c3/XHyIiIvY+f3YBERH7+b9H73f4R0RERLd/yF/yR4RERHc3/Q8fERERt/v/+3zciIiIaPZ//3/ciIiI+tP//f4REREREd3vL7sPIiIivn9uD30iIiIio/v+3y9xREREdPv/R/siIiKi2//v7+SPiIiI2O3/f92HiIiI7t/f7h83+v/5Xy8dPiKie3v//p/qH0g/y6J95sFPAAAAAElFTkSuQmCC';
// NOTE: I've included a generic black square as a placeholder for the QR image.
// You should replace it with the actual QR code image URI.

const MOCK_TASKS_DATA = [
  {
    _id: 'task_mock_id_1',
    siteName: 'Penang court 2',
    taskName: 'Clocking Point Creation',
    spin: 1, // Example spin value
    // The blocks array holds the individual clocking points
    blocks: [
      {
        _id: 'block_mock_id_1',
        blockNumber: 1,
        // Coordinates and distance matching the QR modal's data (image_8a52e0.png)
        latitude: '11.897655',
        longitude: '79.897655',
        geofencingDistance: '300',
        qrCode: MOCK_QR_CODE_URI,
      },
      // Another mock block to show the list functionality (using values from image_8a5399.png)
      {
        _id: 'block_mock_id_2',
        blockNumber: 2,
        latitude: '9.9350499',
        longitude: '1.3350499',
        geofencingDistance: '3',
        qrCode: MOCK_QR_CODE_URI,
      },
    ],
  },
  {
    _id: 'task_mock_id_2',
    siteName: 'Example Site A',
    taskName: 'Daily Inspection',
    spin: 3,
    blocks: [
      {
        _id: 'block_mock_id_3',
        blockNumber: 1,
        latitude: '12.345678',
        longitude: '100.200300',
        geofencingDistance: '50',
        qrCode: MOCK_QR_CODE_URI,
      },
    ],
  },
];
// --- END MOCK DATA ---

const TaskCreationListScreen = () => {
  const navigation = useNavigation();

  const [tasks, setTasks] = useState([]); // array of tasks
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // accordion state: store _id of expanded items
  const [expandedIds, setExpandedIds] = useState(new Set());

  // modal state for QR view
  const [qrModalVisible, setQrModalVisible] = useState(false);
  // object: { taskName, siteName, spin, block, blockItem, qrCode, distance }
  const [qrModalData, setQrModalData] = useState(null); 

  // Fetch tasks
  const fetchTasks = useCallback(async () => {
    try {
      setLoading(true);
      // // Original API call - uncomment and remove mock data when ready
      // const res = await getTasksList();
      // const list = res?.data ?? res?.records ?? res ?? [];
      // setTasks(Array.isArray(list) ? list : []);
      
      // MOCK DATA IMPLEMENTATION:
      await new Promise(resolve => setTimeout(resolve, 800)); // Simulate API delay
      setTasks(MOCK_TASKS_DATA);

    } catch (err) {
      console.error('fetchTasks error', err);
      Alert.alert('Error', 'Unable to fetch tasks.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchTasks();
  }, [fetchTasks]);

  // Expand/collapse toggle
  const toggleExpand = (id) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // open QR modal for a specific block item
  const openQrModal = (task, blockItem) => {
    // Determine the point name for the modal title from the block item or task
    const pointName = blockItem.pointName || `Clocking ${blockItem.blockNumber}` || task.taskName;
    
    setQrModalData({
      // Data to match the image_8a52e0.png:
      pointName: pointName,
      siteName: task.siteName,
      // The task data is used to get the block/spin context
      spin: task.spin ?? '-',
      block: blockItem.blockNumber ?? '-',
      // blockItem contains the coordinates and distance
      blockItem: blockItem, 
      qrCode: blockItem.qrCode || task.qrCode || MOCK_QR_CODE_URI,
      // Prioritize geofencingDistance (from API) or a fallback distance
      distance: blockItem.geofencingDistance || blockItem.distance || '300', // Use '300' as default for mock alignment
    });
    setQrModalVisible(true);
  };

  const closeQrModal = () => {
    setQrModalVisible(false);
    setQrModalData(null);
  };

  // Share QR
  const onShare = async () => {
    if (!qrModalData?.qrCode) {
      Alert.alert('No QR', 'No QR image available to share.');
      return;
    }
    try {
      // Use the pointName for a better title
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

  // Download fallback: copy base64 string to clipboard and notify user.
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
          'QR base64 data copied to clipboard. Install RNFS / media saver if you want to save directly to device.'
        );
      } else {
        // Fallback for web/other platforms, try to share/open the URI
        await Share.share({ url: qrModalData.qrCode, title: 'QR Code' });
      }
    } catch (err) {
      console.warn('download fallback error', err);
      Alert.alert('Download Failed', 'Could not download QR. Try Share instead.');
    }
  };

  // Render single task with accordion
  const renderTask = ({ item }) => {
    const id = item._id || item.id || Math.random().toString();
    const expanded = expandedIds.has(id);

    // blocks array might be in item.blocks
    const blocks = Array.isArray(item.blocks) ? item.blocks : [];

    return (
      <View style={styles.taskCard}>
        {/* Header row */}
        <View style={styles.taskHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.siteLabel}>{item.siteName || '—'}</Text>
            <Text style={styles.taskName}>{item.taskName || '-'}</Text>
          </View>

          <View style={styles.headerRight}>
            <View style={styles.infoPill}>
              {/* Show the count of blocks */}
              <Text style={styles.infoPillText}>{`Blocks ${blocks.length || '-'}`}</Text>
            </View>
            <View style={[styles.infoPill, { marginLeft: 8 }]}>
              <Text style={styles.infoPillText}>{`Spin ${item.spin ?? '-'}`}</Text>
            </View>

            <TouchableOpacity style={styles.viewBtn} onPress={() => toggleExpand(id)}>
              <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={20} color="#fff" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Accordion content */}
        {expanded && (
          <View style={styles.accordionContent}>
            {/* show each block as an upgraded card with icons */}
            {blocks.length === 0 && <Text style={styles.emptyText}>No blocks available.</Text>}

            {blocks.map((b) => (
              <View key={b._id || b.blockNumber} style={styles.blockCard}>
                <View style={styles.blockHeaderRow}>
                  {/* Assuming Point Name in list view is "Clocking 1" */}
                  <Text style={styles.blockNumber}>Point: {b.pointName || `Clocking ${b.blockNumber}`}</Text>
                  
                  <TouchableOpacity
                    style={styles.viewBtnModern}
                    // Pass the block item data to the modal
                    onPress={() => openQrModal(item, b)}
                  >
                    <Ionicons name="eye-outline" size={16} color="#fff" />
                    <Text style={styles.viewBtnModernText}> View</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.coordRow}>
                  <View style={styles.coordItem}>
                    <Ionicons name="navigate-outline" size={14} color="#198754" />
                    <View style={{ marginLeft: 8 }}>
                      <Text style={styles.coordLabel}>Latitude</Text>
                      <Text style={styles.coordValue}>{b.latitude ?? '-'}</Text>
                    </View>
                  </View>

                  <View style={styles.coordItem}>
                    <Ionicons name="compass-outline" size={14} color="#198754" />
                    <View style={{ marginLeft: 8 }}>
                      <Text style={styles.coordLabel}>Longitude</Text>
                      <Text style={styles.coordValue}>{b.longitude ?? '-'}</Text>
                    </View>
                  </View>
                </View>

                <View style={styles.radiusRow}>
                  <Ionicons name="ellipse-outline" size={14} color="#198754" />
                  <View style={{ marginLeft: 8 }}>
                    <Text style={styles.coordLabel}>Radius</Text>
                    <Text style={styles.coordValue}>{b.geofencingDistance ?? '-'}</Text>
                  </View>
                </View>
              </View>
            ))}

            {/* divider */}
            <View style={styles.innerDivider} />
            {/* quick actions */}
            <View style={styles.actionsRow}>
              <TouchableOpacity
                onPress={() => navigation.navigate('AddTask', { mode: 'edit', task: item })}
                style={styles.actionPrimary}
              >
                <Ionicons name="create-outline" size={16} color="#fff" />
                <Text style={styles.actionPrimaryText}> Edit</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() =>
                  Alert.alert('Delete', 'Delete is not implemented in demo. Add API call to delete task.', [{ text: 'OK' }])
                }
                style={styles.actionDanger}
              >
                <Ionicons name="trash-outline" size={16} color="#fff" />
                <Text style={styles.actionDangerText}> Delete</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>
    );
  };

  if (loading && !refreshing) {
    return (
      <SafeAreaView style={[styles.screen, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color="#1D2448" />
        <Text style={{ marginTop: 12 }}>Loading tasks...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.outerBox}>
        <View style={styles.topRow}>
          <TouchableOpacity style={styles.addButton} onPress={() => navigation.navigate('AddTask')}>
            <Ionicons name="add-circle-outline" size={18} color="#fff" />
            <Text style={styles.addButtonText}>Add New</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.refreshButton} onPress={onRefresh}>
            <Ionicons name="refresh-outline" size={18} color="#1D2448" />
            <Text style={{ color: '#1D2448', marginLeft: 6 }}>Refresh</Text>
          </TouchableOpacity>
        </View>

        <FlatList
          data={tasks}
          keyExtractor={(it) => it._id?.toString() || it.id?.toString() || Math.random().toString()}
          renderItem={renderTask}
          contentContainerStyle={{ paddingBottom: 40 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            !loading && (
              <View style={{ alignItems: 'center', marginTop: 40 }}>
                <Text style={{ color: '#888' }}>No tasks available.</Text>
              </View>
            )
          }
        />
      </View>

      {/* QR Modal */}
      <Modal visible={qrModalVisible} animationType="slide" transparent onRequestClose={closeQrModal}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalBox}>
            <ScrollView contentContainerStyle={{ padding: 18 }} nestedScrollEnabled>
              <View style={styles.modalHeader}>
                {/* Use pointName for the title header to match the screenshot */}
                <Text style={styles.modalTitle}>Point name : {qrModalData?.pointName}</Text>
                <TouchableOpacity onPress={closeQrModal} style={styles.modalClose}>
                  <Ionicons name="close" size={20} color="#333" />
                </TouchableOpacity>
              </View>

              {/* QR */}
              {qrModalData?.qrCode ? (
                <View style={{ alignItems: 'center', marginVertical: 12 }}>
                  <Text style={styles.qrLabel}>QR Code</Text> 
                  <Image
                    source={{ uri: qrModalData.qrCode }}
                    style={{ width: 200, height: 200, resizeMode: 'contain', backgroundColor: '#fff' }}
                  />
                  {/* Site Name and other label - to match the screenshot layout */}
                  <Text style={styles.siteNameQRLabel}>Site Name - {qrModalData.siteName}</Text>
                  <Text style={styles.qrSubLabel}>Car Parking</Text>
                </View>
              ) : (
                <View style={{ alignItems: 'center', paddingVertical: 20 }}>
                  <Text>No QR available</Text>
                </View>
              )}

              {/* meta box - Simplified to only show Lattitude, Longitude, Distance as in screenshot */}
              <View style={[styles.metaRow, { marginTop: 12, paddingHorizontal: 12 }]}>
                <View style={styles.metaCol}>
                  <Text style={styles.metaLabel}>Latitude</Text>
                  {/* Use the blockItem's latitude */}
                  <Text style={styles.metaValue}>{qrModalData?.blockItem?.latitude ?? '-'}</Text>
                </View>
                <View style={styles.metaCol}>
                  <Text style={styles.metaLabel}>Longitute</Text>
                  {/* Use the blockItem's longitude */}
                  <Text style={styles.metaValue}>{qrModalData?.blockItem?.longitude ?? '-'}</Text>
                </View>
                <View style={styles.metaCol}>
                  <Text style={styles.metaLabel}>Distance</Text>
                  {/* Use the calculated/fetched distance */}
                  <Text style={styles.metaValue}>{qrModalData?.distance ?? '-'}</Text>
                </View>
              </View>
              {/* Removed the secondary meta box (spin/block) to better match the screenshot look */}


              {/* actions */}
              <View style={{ flexDirection: 'row', marginTop: 30, justifyContent: 'center' }}>
                <TouchableOpacity style={styles.downloadBtn} onPress={onDownload}>
                  <Ionicons name="download-outline" size={18} color="#fff" />
                  <Text style={styles.downloadBtnText}> Download</Text>
                </TouchableOpacity>

                <TouchableOpacity style={[styles.shareBtn, { marginLeft: 16 }]} onPress={onShare}>
                  <Ionicons name="share-outline" size={18} color="#2A3750" />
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

export default TaskCreationListScreen;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff', paddingHorizontal: width * 0.04, paddingTop: 8 },
  outerBox: {
    borderWidth: 1.5,
    borderColor: '#1D2448',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 10,
    backgroundColor: '#fff',
    marginBottom: 30,
    marginTop: 10,
    flex: 1,
  },

  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  addButton: { alignSelf: 'flex-start', backgroundColor: '#1D2448', flexDirection: 'row', alignItems: 'center', paddingVertical: 6, paddingHorizontal: 10, borderRadius: 6 },
  addButtonText: { color: '#fff', fontSize: 13, fontWeight: '600', marginLeft: 5 },
  refreshButton: { flexDirection: 'row', alignItems: 'center', padding: 6, borderRadius: 6 },

  // list card
  taskCard: { borderWidth: 1, borderColor: '#E6E6E6', borderRadius: 10, padding: 12, marginBottom: 12, backgroundColor: '#fff' },
  taskHeader: { flexDirection: 'row', alignItems: 'center' },
  siteLabel: { color: '#1D2448', fontWeight: '700', fontSize: 14 },
  taskName: { color: '#333', marginTop: 2, fontSize: 13 },
  headerRight: { flexDirection: 'row', alignItems: 'center' },
  infoPill: { backgroundColor: '#E8F2FF', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 16 },
  infoPillText: { color: '#1D2448', fontWeight: '700' },
  viewBtn: { marginLeft: 10, backgroundColor: '#2A3750', padding: 8, borderRadius: 6 },

  // accordion
  accordionContent: { marginTop: 12, borderTopWidth: 1, borderTopColor: '#F0F0F0', paddingTop: 12 },
  innerDivider: { height: 1, backgroundColor: '#F0F0F0', marginVertical: 8 },
  emptyText: { color: '#888', paddingVertical: 8 },

  // ---- Upgraded block card styles ----
  blockCard: {
    backgroundColor: '#F9FBFF',
    borderWidth: 1.2,
    borderColor: '#E4E9F2',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },

  blockHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },

  blockNumber: {
    fontWeight: '800',
    fontSize: 14,
    color: '#1D2448',
  },

  viewBtnModern: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2A3750',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    elevation: 2,
  },
  viewBtnModernText: { color: '#fff', fontWeight: '600', fontSize: 12 },

  coordRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },

  coordItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginRight: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E8E8E8',
  },
  coordLabel: {
    color: '#333',
    fontWeight: '600',
    fontSize: 12,
  },
  coordValue: {
    color: '#198754',
    fontWeight: '700',
    fontSize: 13,
    marginTop: 4,
  },

  radiusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E8E8E8',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
    marginTop: 8,
  },

  // actions
  actionsRow: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 6 },
  actionPrimary: { backgroundColor: '#1D2448', paddingHorizontal: 12, paddingVertical: 10, borderRadius: 8, marginLeft: 8, flexDirection: 'row', alignItems: 'center' },
  actionPrimaryText: { color: '#fff', fontWeight: '700' },
  actionDanger: { backgroundColor: '#D9534F', paddingHorizontal: 12, paddingVertical: 10, borderRadius: 8, marginLeft: 8, flexDirection: 'row', alignItems: 'center' },
  actionDangerText: { color: '#fff', fontWeight: '700' },

  // modal
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modalBox: { 
    width: width * 0.92, 
    backgroundColor: '#fff', 
    borderRadius: 18, 
    overflow: 'hidden',
    // Added elevation/shadow to better match the popup style
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 8, 
  },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  modalTitle: { 
    fontSize: 18, 
    fontWeight: '800', 
    color: '#222',
    // Styling to match 'Point name : Clocking 1' from the screenshot
    fontFamily: 'System', 
    fontWeight: 'bold', 
  },
  modalClose: { padding: 8 },

  qrLabel: { 
    fontSize: 14, 
    fontWeight: '700', 
    color: '#333',
    marginBottom: 8,
    // Styling to match 'QR Code' from the screenshot
    fontFamily: 'System', 
    fontWeight: 'bold',
  },
  siteNameQRLabel: { 
    marginTop: 8, 
    color: '#444',
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'System',
  },
  qrSubLabel: {
    color: '#888',
    fontSize: 12,
    marginTop: 2,
    fontFamily: 'System',
  },

  // Redefining meta box to match the clean look of the screenshot
  metaBox: { 
    backgroundColor: '#F6F6F6', 
    borderRadius: 8, 
    padding: 12, 
    marginTop: 12 
  },
  metaRow: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    // Styling to match the row of coordinates from the screenshot
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#EFEFEF',
    backgroundColor: '#fff',
    
  },
  metaCol: { 
    flex: 1, 
    alignItems: 'center',
    // Added a slight border to separate the columns visually
    borderRightWidth: 1,
    borderRightColor: '#EFEFEF',
  },
  // Remove the border for the last column
  metaCol: (last) => ({ 
    flex: 1, 
    alignItems: 'center',
    borderRightWidth: last ? 0 : 1,
    borderRightColor: '#EFEFEF',
  }),

  metaLabel: { 
    // Styling to match the green label from the screenshot
    color: '#198754', 
    fontWeight: '700',
    fontSize: 12,
  },
  metaValue: { 
    marginTop: 6, 
    // Styling to match the blue/darker value from the screenshot
    color: '#1D2433', 
    fontWeight: '700',
    fontSize: 14,
  },
  
  // Re-styling the button container for the modal
  downloadBtn: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    backgroundColor: '#2A3750', 
    paddingHorizontal: 25, // Increased padding to match screenshot
    paddingVertical: 12, 
    borderRadius: 8, // Rounded corners to match screenshot
    flex: 1,
    justifyContent: 'center',
  },
  downloadBtnText: { 
    color: '#fff', 
    fontWeight: '800',
    fontSize: 15, // Larger font size
  },
  shareBtn: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    // Match the white button with blue text/icon from screenshot
    backgroundColor: '#fff',
    borderWidth: 1, 
    borderColor: '#2A3750', 
    paddingHorizontal: 25, // Increased padding to match screenshot
    paddingVertical: 12, 
    borderRadius: 8,
    flex: 1,
    justifyContent: 'center',
  },
  shareBtnText: { 
    color: '#2A3750', 
    fontWeight: '700', 
    marginLeft: 6,
    fontSize: 15,
  },
});