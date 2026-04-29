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
  Platform,
  ScrollView,
  TextInput,
  LayoutAnimation,
  UIManager,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import { getClockingPointStatus } from '../services/api';
import CommonHeader from '../components/CommonHeader';

const { width } = Dimensions.get('window');

// enable LayoutAnimation on Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const PLACEHOLDER_QR_CODE_URI =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAASwAAAEsAQAAAACnL7qHAAABh0lEQVR42u3awU3DQBBFUVjJgBHYASzABm7ABmIHt8AEjoAEToAEbgA2WpZ8G7x3G+4b3g92jU38v/v+/Tf+v29+Q4iI/4/d70/yR0xMREX+b79N32T0iIiI/9b970/1j0hERH6j79tHjIjo1bV3g6f+ERARERF0/X+3j0hERETQ7f/Bw0dERERx2//l74jo0bH1g4f+EBEREdBv//WHiIiIiIjd/r+dPyIiojc/u4c+EhER0d/v33+AiIiIgO/fP4GIiIiI0O//2/kjoiIiIjq9+/yRERER0e3/w8dHREREr/b3f6AiIiIg+vX/f/ojIiKi2//7c3/XHyIiIvY+f3YBERH7+b9H73f4R0RERLd/yF/yR4RERHc3/Q8fERERt/v/+3zciIiIaPZ//3/ciIiI+tP//f4REREREd3vL7sPIiIivn9uD30iIiIio/v+3y9xREREdPv/R/siIiKi2//v7+SPiIiI2O3/f92HiIiI7t/f7h83+v/5Xy8dPiKie3v//p/qH0g/y6J95sFPAAAAAElFTkSuQmCC';

const ClockingPointListScreen = () => {
  const navigation = useNavigation();
  const [points, setPoints] = useState([]);
  const [expandedIds, setExpandedIds] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [qrModalVisible, setQrModalVisible] = useState(false);
  const [qrModalData, setQrModalData] = useState(null);

  const normalizeQrUri = (qr) => {
    if (!qr) return null;
    if (typeof qr !== 'string') return null;
    const trimmed = qr.trim();
    if (trimmed.startsWith('data:')) return trimmed;
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
    if (trimmed.length > 200 && /^[A-Za-z0-9+/=\s]+$/.test(trimmed)) {
      return `data:image/png;base64,${trimmed}`;
    }
    return trimmed;
  };

  const fetchClockingPoints = useCallback(async () => {
    try {
      setLoading(true);
      const resp = await getClockingPointStatus();
      // resp shape: { success: true, data:[ ... ] } (or others) - handle defensively
      let list = [];
    console.log('Fetched clocking points:', list.length);

      if (Array.isArray(resp)) list = resp;
      else if (Array.isArray(resp?.data)) list = resp.data;
      else if (Array.isArray(resp?.data?.data)) list = resp.data.data;
      else {
        const possibleArray = Object.values(resp || {}).find((v) => Array.isArray(v));
        if (possibleArray) list = possibleArray;
      }
    console.log('Fetched clocking points:', list.length);
      const mapped = (list || []).map((it) => ({
        _id: it._id || it.clockingId || null,
        clockingId: it.clockingId || it._id || null,
        pointName: it.pointName || it.name || 'Clocking point',
        siteName: it.siteName || (it.siteDetails && it.siteDetails.siteName) || '—',
        siteId: it.siteId || it.siteDetails?.site_id || null,
        latitude: it.latitude ?? it.lat ?? null,
        longitude: it.longitude ?? it.long ?? null,
        geofencingDistance: it.geofencingDistance ?? it.radius ?? null,
        qrCode: normalizeQrUri(it.qrCode || it.qrcode || it.qr || ''),
        status: it.status || 'pending',
        // preserve verification object as-is so we can render steps
        verification: it.verification || it.verifications || null,
        raw: it,
      }));

      setPoints(mapped);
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
    const unsub = navigation.addListener('focus', fetchClockingPoints);
    return unsub;
  }, [fetchClockingPoints, navigation]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchClockingPoints();
  };

  const openQrModal = (point) => {
    setQrModalData({
      pointName: point.pointName || 'N/A',
      siteName: point.siteName || 'N/A',
      clockingId: point.clockingId || point._id,
      latitude: point.latitude || point.raw?.latitude || '—',
      longitude: point.longitude || point.raw?.longitude || '—',
      distance: point.geofencingDistance || point.raw?.geofencingDistance || '300',
      qrCode: point.qrCode || PLACEHOLDER_QR_CODE_URI,
    });
    setQrModalVisible(true);
  };

  const closeQrModal = () => {
    setQrModalVisible(false);
    setQrModalData(null);
  };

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
        Alert.alert('Download', 'Use RNFS to save image to device. (This is a placeholder.)');
      } else {
        await Share.share({ url: qrModalData.qrCode, title: 'QR Code' });
      }
    } catch (err) {
      console.warn('download fallback error', err);
      Alert.alert('Download Failed', 'Could not download QR. Try Share instead.');
    }
  };

  const goToQrScan = (point) => {
    navigation.navigate('QRForClocking', { point });
  };

  const toggleExpand = (id) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpandedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  // Render verification steps (if present). Fallback to lastVerifiedDate/time
  const renderVerificationContent = (verification) => {
    if (!verification) return null;

    const steps = Array.isArray(verification.steps) ? verification.steps : null;

    if (steps && steps.length > 0) {
      // show every step in order
      return steps.map((s, idx) => (
        <View key={`step-${idx}`} style={styles.stepRow}>
          <Text style={styles.stepName}>{`Clocking ${s.stepNumber || idx + 1}`}</Text>
          <View style={styles.stepMetaRow}>
            <Text style={styles.stepMeta}>
              <Text style={styles.stepMetaLabel}>Date - </Text>
              {s.verifiedDate || verification.lastVerifiedDate || '--'}
            </Text>
            <Text style={[styles.stepMeta, { marginLeft: 16 }]}>
              <Text style={styles.stepMetaLabel}>Time - </Text>
              {s.verifiedTime || verification.lastVerifiedTime || '--'}
            </Text>
          </View>
        </View>
      ));
    }

    // fallback: show lastVerifiedDate/time (single)
    return (
      <View style={styles.stepRow}>
        <Text style={styles.stepName}>Verification</Text>
        <View style={styles.stepMetaRow}>
          <Text style={styles.stepMeta}>
            <Text style={styles.stepMetaLabel}>Date - </Text>
            {verification.lastVerifiedDate || '--'}
          </Text>
          <Text style={[styles.stepMeta, { marginLeft: 16 }]}>
            <Text style={styles.stepMetaLabel}>Time - </Text>
            {verification.lastVerifiedTime || '--'}
          </Text>
        </View>
      </View>
    );
  };

  const renderPoint = ({ item }) => {
    const isCompleted =
      item.status === 'completed' ||
      (item.verification &&
        item.verification.stepsCompleted &&
        item.verification.stepsCompleted >= (item.verification.totalSteps || 1));
    const isExpanded = expandedIds.includes(item._id);

    return (
      <View style={styles.cardWrap}>
        {/* Card itself is NOT clickable anymore */}
       <View style={styles.cardInner}>
  {/* Top Row */}
  <View style={styles.cardRow}>
    <Text style={styles.cardTitle}>{item.pointName}</Text>

    {isCompleted ? (
      <TouchableOpacity
        style={styles.greenStatusRow}
        onPress={() => toggleExpand(item._id)}
        activeOpacity={0.85}
      >
        <Ionicons name="checkmark-circle" size={18} color="#198754" />
        <Text style={styles.greenStatusText}>Completed On</Text>
        <Ionicons
          name={isExpanded ? 'chevron-up' : 'chevron-down'}
          size={14}
          color="#198754"
          style={{ marginLeft: 6 }}
        />
      </TouchableOpacity>
    ) : (
      <View style={styles.pendingDot} />
    )}
  </View>

  {/* Details */}
  <View style={{ marginTop: 8 }}>
    <Text style={styles.labelText}>
      <Text style={styles.labelBold}>Point Name : </Text>
      <Text style={styles.labelValue}>{item.pointName}</Text>
    </Text>

    <Text style={[styles.labelText, { marginTop: 6 }]}>
      <Text style={styles.labelBold}>Site Name : </Text>
      <Text style={styles.labelValue}>{item.siteName}</Text>
    </Text>
  </View>

  {/* ✅ QR Scan Button fixed at bottom-right */}
  <TouchableOpacity
    onPress={() => goToQrScan(item)}
    style={styles.scanBtnFloating}
    activeOpacity={0.85}
  >
    <View style={{ position: 'relative', alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name="arrow-forward-outline" size={30} color="#130b3fff" />
      {/* <Ionicons
        name="arrow-forward-outline"
        size={12}
        color="#fff"
        style={{ position: 'absolute', bottom: 2, right: -4 }}
      /> */}
    </View>
  </TouchableOpacity>
</View>


        {/* Expanded verification area (outside scan button so tapping it doesn't navigate) */}
        {isCompleted && isExpanded && (
          <View style={styles.expandBox}>
            {renderVerificationContent(item.verification)}
          </View>
        )}
      </View>
    );
  };

  const filtered = searchText
    ? points.filter(
        (p) =>
          (p.siteName || '').toLowerCase().includes(searchText.toLowerCase()) ||
          (p.pointName || '').toLowerCase().includes(searchText.toLowerCase())
      )
    : points;

  return (
    <SafeAreaView style={styles.safe}>
      <CommonHeader title="Clocking" />

      <View style={styles.page}>
        <View style={styles.topControls}>
          {/* top controls hidden as before */}
        </View>

        <View style={styles.searchWrapper}>
          <TextInput
            value={searchText}
            onChangeText={setSearchText}
            placeholder="Search by site or point"
            placeholderTextColor="#999"
            style={styles.searchInput}
          />
        </View>

        <View style={styles.listWrap}>
          {loading && !refreshing ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator size="large" color="#1D2448" />
            </View>
          ) : (
            <FlatList
              data={filtered}
              keyExtractor={(it, idx) => it._id?.toString() || it.clockingId?.toString() || `item-${idx}`}
              renderItem={renderPoint}
              contentContainerStyle={styles.listContent}
              refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
              ListEmptyComponent={() =>
                !loading && (
                  <View style={{ marginTop: 40, alignItems: 'center' }}>
                    <Text style={{ color: '#888' }}>No clocking points available.</Text>
                  </View>
                )
              }
            />
          )}
        </View>
      </View>

      {/* QR Modal */}
      <Modal visible={qrModalVisible} animationType="fade" transparent onRequestClose={closeQrModal}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalBox}>
            <ScrollView contentContainerStyle={{ padding: 18 }} nestedScrollEnabled>
              <TouchableOpacity onPress={closeQrModal} style={styles.modalCloseIcon}>
                <Ionicons name="close" size={20} color="#333" />
              </TouchableOpacity>

              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Point name : {qrModalData?.pointName}</Text>
              </View>

              {qrModalData?.qrCode ? (
                <View style={{ alignItems: 'center', marginVertical: 12 }}>
                  <Text style={styles.qrLabel}>QR Code</Text>
                  <Image source={{ uri: qrModalData.qrCode }} style={styles.qrImage} />
                  <Text style={styles.siteNameQRLabel}>Site Name - {qrModalData.siteName}</Text>
                </View>
              ) : (
                <View style={{ alignItems: 'center', paddingVertical: 20 }}>
                  <Text>No QR available</Text>
                </View>
              )}

              <View style={styles.metaRow}>
                <View style={styles.metaCol}>
                  <Text style={styles.metaLabel}>Latitude</Text>
                  <Text style={styles.metaValue}>{qrModalData?.latitude ?? '-'}</Text>
                </View>
                <View style={styles.metaCol}>
                  <Text style={styles.metaLabel}>Longitude</Text>
                  <Text style={styles.metaValue}>{qrModalData?.longitude ?? '-'}</Text>
                </View>
                <View style={[styles.metaCol, { borderRightWidth: 0 }]}>
                  <Text style={styles.metaLabel}>Distance</Text>
                  <Text style={styles.metaValue}>{qrModalData?.distance ?? '-'}</Text>
                </View>
              </View>

              <View style={styles.modalActionsRow}>
                <TouchableOpacity style={styles.downloadBtn} onPress={onDownload}>
                  <Ionicons name="download-outline" size={16} color="#fff" />
                  <Text style={styles.downloadBtnText}> Download </Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.shareBtn} onPress={onShare}>
                  <Ionicons name="share-social-outline" size={16} color="#2A3750" />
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

/* ---------------- styles ---------------- */
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#fff' },
  page: { flex: 1, backgroundColor: '#fff' },

  topControls: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 8,
    alignItems: 'center',
  },
  dateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#1D2448',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginRight: 10,
    backgroundColor: '#fff',
  },
  dateBtnText: { color: '#1D2448', fontWeight: '700', fontSize: 12 },
  shiftBtn: {
    borderWidth: 1.5,
    borderColor: '#1D2448',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: '#fff',
  },
  shiftBtnText: { color: '#1D2448', fontWeight: '700', fontSize: 14 },
  searchWrapper: { paddingHorizontal: 18, paddingBottom: 6 },
  searchInput: {
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#EEE',
    paddingHorizontal: 12,
    fontSize: 13,
    color: '#222',
  },

  listWrap: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  listContent: {
    paddingBottom: 40,
  },

  cardWrap: {
    marginBottom: 14,
  },
  cardInner: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#EDEDED',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  cardRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 16, color: '#2A3750', fontWeight: '800' },

  rightControls: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  scanBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#2A6DF6',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 20,
  },

  orangeCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#F0A500',
    alignItems: 'center',
    justifyContent: 'center',
  },

  labelText: { color: '#1D2433', fontSize: 12 },
  labelBold: { color: '#111', fontWeight: '700', fontSize: 12 },
  labelValue: { color: '#333', fontWeight: '700', fontSize: 12 },

  pendingDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#F0A500',
  },

  greenStatusRow: { flexDirection: 'row', alignItems: 'center' },
  greenStatusText: { color: '#198754', fontWeight: '700', marginLeft: 6, fontSize: 13 },

  expandBox: {
    backgroundColor: '#E9F8EF',
    borderRadius: 8,
    marginTop: 8,
    padding: 12,
    marginHorizontal: 4,
  },

  stepRow: { marginBottom: 8 },
  stepName: { fontWeight: '700', color: '#155724' },
  stepMetaRow: { flexDirection: 'row', marginTop: 4 },
  stepMetaLabel: { fontWeight: '700', color: '#198754' },
  stepMeta: { color: '#155724' },

  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 60 },

  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modalBox: {
    width: width * 0.92,
    backgroundColor: '#fff',
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 8,
  },
  modalCloseIcon: {
    position: 'absolute',
    top: 8,
    right: 8,
    zIndex: 10,
    padding: 6,
    backgroundColor: 'rgba(255,255,255,0.7)',
    borderRadius: 14,
  },
  scanBtnFloating: {
  position: 'absolute',
  bottom: 10,
  right: 10,
  width: 42,
  height: 42,
  color: '#081362ff',
  // borderRadius: 12,
  // backgroundColor: '#2A6DF6',
  alignItems: 'center',
  justifyContent: 'center',
  shadowColor: '#000',
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.25,
  shadowRadius: 3,
  elevation: 4,
},

  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 8, marginTop: 8 },
  modalTitle: { fontSize: 16, fontWeight: '800', color: '#222' },
  qrLabel: { fontSize: 13, fontWeight: '700', color: '#333', marginBottom: 8 },
  qrImage: { width: 180, height: 180, resizeMode: 'contain', backgroundColor: '#fff', borderWidth: 1, borderColor: '#eee' },
  siteNameQRLabel: { marginTop: 8, color: '#444', fontSize: 13, fontWeight: '700' },

  metaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: '#EFEFEF', backgroundColor: '#fff', marginTop: 12 },
  metaCol: { flex: 1, alignItems: 'center', borderRightWidth: 1, borderRightColor: '#EFEFEF', paddingVertical: 6 },
  metaLabel: { color: '#198754', fontWeight: '700', fontSize: 11 },
  metaValue: { marginTop: 4, color: '#1D2433', fontWeight: '700', fontSize: 12 },

  modalActionsRow: { flexDirection: 'row', marginTop: 20, justifyContent: 'space-between' },
  downloadBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#2A3750', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 8, flex: 1, justifyContent: 'center', marginRight: 8 },
  downloadBtnText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  shareBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderWidth: 1, borderColor: '#2A3750', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 8, flex: 1, justifyContent: 'center', marginLeft: 8 },
  shareBtnText: { color: '#2A3750', fontWeight: '700', marginLeft: 6, fontSize: 14 },
});
