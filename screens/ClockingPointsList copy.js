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
  Alert,
  Platform,
  ScrollView,
  TextInput,
  PermissionsAndroid,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';

// 3rd party libs (install these before using)
// npm i react-native-html-to-pdf react-native-share @react-native-clipboard/clipboard
// npx pod-install (iOS)
import RNHTMLtoPDF from 'react-native-html-to-pdf';
import RNShare from 'react-native-share';
import Clipboard from '@react-native-clipboard/clipboard';

// Import the API function and CommonHeader (adjust paths if necessary)
import { getClockingPointsList } from '../services/api';
import CommonHeader from '../components/CommonHeader';

const { width } = Dimensions.get('window');

const PLACEHOLDER_QR_CODE_URI =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAASwAAAEsAQAAAACnL7qHAAABh0lEQVR42u3awU3DQBBFUVjJgBHYASzABm7ABmIHt8AEjoAEToAEbgA2WpZ8G7x3G+4b3g92jU38v/v+/Tf+v29+Q4iI/4/d70/yR0xMREX+b79N32T0iIiI/9b970/1j0hERH6j79tHjIjo1bV3g6f+ERARERF0/X+3j0hERETQ7f/Bw0dERERx2//l74jo0bH1g4f+EBEREdBv//WHiIiIiIjd/r+dPyIiojc/u4c+EhER0d/v33+AiIiIgO/fP4GIiIiI0O//2/kjoiIiIjq9+/yRERER0e3/w8dHREREr/b3f6AiIiIg+vX/f/ojIiKi2//7c3/XHyIiIvY+f3YBERH7+b9H73f4R0RERLd/yF/yR4RERHc3/Q8fERERt/v/+3zciIiIaPZ//3/ciIiI+tP//f4REREREd3vL7sPIiIivn9uD30iIiIio/v+3y9xREREdPv/R/siIiKi2//v7+SPiIiI2O3/f92HiIiI7t/f7h83+v/5Xy8dPiKie3v//p/qH0g/y6J95sFPAAAAAElFTkSuQmCC';

const ClockingPointListScreen = () => {
  const navigation = useNavigation();

  const [points, setPoints] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [searchText, setSearchText] = useState('');

  const [qrModalVisible, setQrModalVisible] = useState(false);
  const [qrModalData, setQrModalData] = useState(null);

  const fetchClockingPoints = useCallback(async () => {
    try {
      setLoading(true);
      const list = await getClockingPointsList();
      setPoints(list || []);
    } catch (err) {
      console.error('fetchClockingPoints error', err);
      Alert.alert('Error', 'Unable to fetch clocking points.');
      setPoints([]);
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
    setQrModalData({
      pointName: point.pointName || 'N/A',
      siteName: point.siteName || 'N/A',
      clockingId: point.clockingId || point._id,
      latitude: point.latitude || point.geofencingLatitude || '—',
      longitude: point.longitude || point.geofencingLongitude || '—',
      distance: point.geofencingDistance || '—',
      qrCode: point.qrCode || PLACEHOLDER_QR_CODE_URI,
    });
    setQrModalVisible(true);
  };

  const closeQrModal = () => {
    setQrModalVisible(false);
    setQrModalData(null);
  };

  // Android storage permission for saving directly (optional)
  const requestAndroidWritePermission = async () => {
    try {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE,
        {
          title: 'Storage Permission',
          message: 'App needs access to your storage to save the PDF file',
          buttonPositive: 'OK',
        }
      );
      return granted === PermissionsAndroid.RESULTS.GRANTED;
    } catch (err) {
      console.warn('Permission error', err);
      return false;
    }
  };

  // PDF generator - generates a file and returns local path
  const generatePDF = async (data) => {
    try {
      // Basic Rollio-like HTML template - tweak as needed
      const htmlContent = `
        <html>
          <head>
            <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
            <style>
              body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial; margin:0; padding:0; background: #fff; color: #222; }
              .card { width: 100%; max-width: 320px; margin: 20px auto; border-radius: 18px; overflow: hidden; box-shadow: 0 6px 20px rgba(0,0,0,0.08); }
              .topBar { background: #2A3750; height: 48px; border-radius: 18px 18px 0 0; display:flex; align-items:center; justify-content:center; color: white; font-weight:700; font-size:18px; }
              .body { padding: 18px; text-align:center; background: #fff; }
              .logo { width: 72px; height:72px; margin: 6px auto 6px; object-fit: contain; }
              .separator { height:1px; background: #EDEFF3; margin: 12px 0; }
              .qr { width: 220px; height: 220px; object-fit: contain; margin: 6px auto; background: #fff; border:1px solid #eee; padding:6px; }
              .title { font-size: 18px; color: #2A3750; font-weight: 800; margin-top: 8px; }
              .sub { color: #8A8A8A; font-size: 13px; margin-top: 4px; }
              .infoBox { margin-top: 14px; padding: 12px; border-radius: 8px; background: #F6F6F8; display:flex; }
              .row { display:flex; justify-content:space-between; align-items:center; margin-top:8px; }
              .col { width: 45%; text-align:left; }
              .label { font-size: 12px; color: #6F788A; font-weight: 700; margin-bottom: 4px; }
              .value { font-size: 14px; color: #1D2433; font-weight:700; }
              .bottomBar { height: 28px; background: #f6a623; border-radius: 0 0 18px 18px; }
              .metaRow { display:flex; justify-content:space-between; margin-top: 12px; }
              .metaItem { width: 30%; text-align:center; }
              .metaLabel { color: #198754; font-weight:700; font-size:12px; }
              .metaVal { font-weight:800; margin-top:6px; font-size:13px; }
            </style>
          </head>
          <body>
            <div class="card">
              <div class="topBar">Rollio</div>
              <div class="body">
                <!-- logo placeholder (optional) -->
                <!-- <img class="logo" src="https://your-domain/logo.png" /> -->
                <div class="separator"></div>
                <img class="qr" src="${data.qrCode}" />
                <div class="title">${escapeHtml(data.pointName)}</div>
                <div class="sub">${escapeHtml(data.siteName)}</div>

                <div class="infoBox">
                  <div style="width:100%;">
                    <div class="row">
                      <div class="col">
                        <div class="label">Point</div>
                        <div class="value">${escapeHtml(data.pointName)}</div>
                      </div>
                      <div class="col">
                        <div class="label">Site</div>
                        <div class="value">${escapeHtml(data.siteName)}</div>
                      </div>
                    </div>

                    <div class="metaRow">
                      <div class="metaItem">
                        <div class="metaLabel">Latitude</div>
                        <div class="metaVal">${escapeHtml(data.latitude)}</div>
                      </div>
                      <div class="metaItem">
                        <div class="metaLabel">Longitude</div>
                        <div class="metaVal">${escapeHtml(data.longitude)}</div>
                      </div>
                      <div class="metaItem">
                        <div class="metaLabel">Distance</div>
                        <div class="metaVal">${escapeHtml(data.distance)}</div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <div class="bottomBar"></div>
            </div>
          </body>
        </html>
      `;

      // RNHTMLtoPDF options
      const options = {
        html: htmlContent,
        fileName: `QR_${(data.pointName || 'point').replace(/\s+/g, '_')}`,
        directory: 'Documents',
        // Optional: base64: true  // if you want the result as base64
      };

      // On Android, ensure we have permission if you want to write to external storage
      if (Platform.OS === 'android') {
        // optional: ask permission to write
        await requestAndroidWritePermission();
      }

      const pdf = await RNHTMLtoPDF.convert(options);
      // pdf.filePath contains the saved path
      return pdf.filePath;
    } catch (err) {
      console.error('PDF generation failed:', err);
      Alert.alert('Error', 'Failed to generate PDF.');
      return null;
    }
  };

  // Helper to escape HTML to avoid breaking the template
  const escapeHtml = (unsafe) => {
    if (unsafe == null) return '';
    return String(unsafe)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  };

  // Download button handler: generates PDF and notifies user of saved path
  const onDownload = async () => {
    if (!qrModalData) {
      Alert.alert('No Data', 'No QR data available to download.');
      return;
    }

    try {
      const path = await generatePDF(qrModalData);
      if (!path) return;
      // Copy path to clipboard for convenience
      try {
        Clipboard.setString(path);
      } catch (_) {}
      Alert.alert('PDF Saved', `File saved to:\n${path}\n\nPath copied to clipboard.`);
    } catch (err) {
      console.warn('onDownload error', err);
      Alert.alert('Download Failed', 'Could not download QR. Try Share instead.');
    }
  };

  // Share button handler: generates PDF then opens native share sheet
  const onShare = async () => {
    if (!qrModalData) {
      Alert.alert('No Data', 'No QR data available to share.');
      return;
    }

    try {
      const path = await generatePDF(qrModalData);
      if (!path) return;

      const shareOptions = {
        title: `${qrModalData.siteName} - ${qrModalData.pointName}`,
        message: `${qrModalData.siteName} - ${qrModalData.pointName}`,
        url: Platform.OS === 'android' ? `file://${path}` : path,
        type: 'application/pdf',
      };

      await RNShare.open(shareOptions);
    } catch (err) {
      console.warn('Share failed', err);
      // Fallback: copy image URI to clipboard
      try {
        Clipboard.setString(qrModalData.qrCode || '');
        Alert.alert('Fallback', 'Could not share PDF. QR URI copied to clipboard as fallback.');
      } catch (_) {
        Alert.alert('Share Failed', 'Unable to share the QR.');
      }
    }
  };

  const renderPoint = ({ item }) => {
    return (
      <View style={styles.pointCard}>
        <Text style={styles.pointId}>{item.clockingId || item._id || 'CLOCKING_—'}</Text>

        <View style={styles.cardActions}>
          <TouchableOpacity style={styles.iconBtn} onPress={() => openQrModal(item)}>
            <Ionicons name="eye-outline" size={20} color="#666" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() =>
              navigation.navigate('AddClocking', {
                pointId: item._id,
                pointName: item.pointName,
                selectedSite: {
                  siteId: item.siteId,
                  siteName: item.siteName,
                },
                latitude: item.latitude,
                longitude: item.longitude,
                radius: item.geofencingDistance,
              })
            }
          >
            <Ionicons name="create-outline" size={20} color="#666" />
          </TouchableOpacity>

          <TouchableOpacity style={styles.iconBtn} onPress={() => Alert.alert('Delete', `Delete point ${item.pointName}`)}>
            <Ionicons name="trash-outline" size={20} color="#D9534F" />
          </TouchableOpacity>
        </View>

        <View style={styles.divider} />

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
      <CommonHeader title="Clocking point" />

      <View style={styles.contentContainer}>
        <View style={styles.searchContainer}>
          <TextInput
            style={styles.searchInput}
            placeholder="Search by Site or Point Name"
            placeholderTextColor="#888"
            value={searchText}
            onChangeText={setSearchText}
          />
          <TouchableOpacity style={styles.addBtn} onPress={() => navigation.navigate('AddClocking')}>
            <Ionicons name="add" size={16} color="#000" />
            <Text style={styles.addBtnText}>Add New</Text>
          </TouchableOpacity>
        </View>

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

              {qrModalData?.qrCode ? (
                <View style={{ alignItems: 'center', marginVertical: 12 }}>
                  <Text style={styles.qrLabel}>QR Code</Text>
                  <Image source={{ uri: qrModalData.qrCode }} style={styles.qrImage} />
                  <Text style={styles.siteNameQRLabel}>Site Name - {qrModalData.siteName}</Text>
                  <Text style={styles.qrSubLabel}>{qrModalData.pointName}</Text>
                </View>
              ) : (
                <View style={{ alignItems: 'center', paddingVertical: 20 }}>
                  <Text>No QR available</Text>
                </View>
              )}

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
  fullScreen: {
    flex: 1,
    backgroundColor: '#073452',
  },
  contentContainer: {
    flex: 1,
    backgroundColor: '#fff',
    paddingHorizontal: width * 0.04,
    paddingTop: 15,
  },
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
