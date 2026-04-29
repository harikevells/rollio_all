// AddTaskScreen.js
import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Dimensions,
  SafeAreaView,
  Alert,
  ActivityIndicator,
  FlatList,
  Modal,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import CommonHeader from '../components/CommonHeader';
import { useNavigation, useFocusEffect, useRoute } from '@react-navigation/native';
import {
  ensureBlocksLength,
  getBlocks,
  getStore,
  clearBlocks,
  waitForWrites,
  setBlockAt,
} from '../stores/locationStore';
import { getSitesList, createTask, updateTask } from '../services/api';

const { width, height } = Dimensions.get('window');

const AddTaskScreen = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const existingTask = route.params?.task || null;
  const isEditMode = !!existingTask;

  // Sites & Selected Site
  const [sites, setSites] = useState([]);
  const [site, setSite] = useState(null);

  // Form fields
  const [taskName, setTaskName] = useState('');
  const [spin, setSpin] = useState('');
  const [blockCount, setBlockCount] = useState('');

  // Blocks
  const [blocks, setBlocks] = useState([]);
  const [storeDebug, setStoreDebug] = useState({ version: 0, blocks: [] });

  // UI state
  const [loading, setLoading] = useState(false);
  const [sitesLoading, setSitesLoading] = useState(true);
  const [blocksEnabled, setBlocksEnabled] = useState(false);
  const [showSitePicker, setShowSitePicker] = useState(false);

  // Fetch sites
  const fetchSites = useCallback(async () => {
    setSitesLoading(true);
    try {
      const res = await getSitesList();
      setSites(Array.isArray(res) ? res : []);
      // Try to select site that matches existingTask.siteId (if editing)
      if (isEditMode && existingTask?.siteId) {
        const found = (Array.isArray(res) ? res : []).find(s => s._id === existingTask.siteId || s.siteId === existingTask.siteId);
        if (found) setSite(found);
      }
    } catch (err) {
      console.warn('fetchSites error', err);
      setSites([]);
      Alert.alert('Error', 'Failed to load sites. Please try again.');
    } finally {
      setSitesLoading(false);
    }
  }, [isEditMode, existingTask]);

  // init: load blocks store & sites
  useEffect(() => {
    let mounted = true;
    (async () => {
      setLoading(true);
      try {
        await waitForWrites();
        // initialize zero blocks by default
        await ensureBlocksLength(0);
        const s = await getBlocks();
        const raw = await getStore();
        if (mounted) {
          setBlocks(s || []);
          setStoreDebug(raw || { version: 0, blocks: [] });
          setBlocksEnabled(false);
        }
      } catch (err) {
        console.warn('init error', err);
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    fetchSites();
    return () => { mounted = false; };
  }, [fetchSites]);

  // reload blocks when returning from GetLocation
  useFocusEffect(useCallback(() => {
    let mounted = true;
    (async () => {
      try {
        await waitForWrites();
        const s = await getBlocks();
        const raw = await getStore();
        if (mounted) {
          setBlocks(s || []);
          setStoreDebug(raw || { version: 0, blocks: [] });
        }
      } catch (err) {
        console.warn('focus reload error', err);
      }
    })();
    return () => { mounted = false; };
  }, []));

  // disable block interactions when blockCount changes
  useEffect(() => { setBlocksEnabled(false); }, [blockCount]);

  // Set blocks (when user clicks "Set")
  const onSetBlocks = async () => {
    if (!blockCount || parseInt(blockCount, 10) <= 0) {
      Alert.alert('Validation', 'Enter valid Block count.');
      return;
    }
    try {
      setLoading(true);
      await waitForWrites();
      const n = Math.max(1, parseInt(blockCount, 10));
      const s = await ensureBlocksLength(n);
      const raw = await getStore();
      setBlocks(s || []);
      setStoreDebug(raw || { version: 0, blocks: [] });
      setBlocksEnabled(true);
    } catch (err) {
      console.warn('onSetBlocks error', err);
      Alert.alert('Error', 'Failed to set blocks.');
    } finally {
      setLoading(false);
    }
  };

  // navigate to GetLocation
  const openGetLocation = (index) => {
    if (!blocksEnabled) {
      Alert.alert('Action disabled', 'Press Set to enable block actions.');
      return;
    }
    if (!site) {
      Alert.alert('Validation', 'Please select a Site first.');
      return;
    }
    navigation.navigate('GetLocation', { blockIndex: index, siteName: site.siteName, taskName });
  };

  // SUBMIT: build payload & call createTask or updateTask API
  const handleSubmit = async () => {
    // validation
    if (!site) {
      Alert.alert('Validation', 'Please select a Site.');
      return;
    }
    if (!taskName.trim()) {
      Alert.alert('Validation', 'Please enter Task Name.');
      return;
    }
    if (!spin || parseInt(spin, 10) <= 0) {
      Alert.alert('Validation', 'Please enter a valid spin value.');
      return;
    }
    if (!blockCount || parseInt(blockCount, 10) <= 0) {
      Alert.alert('Validation', 'Please enter Block count.');
      return;
    }

    try {
      setLoading(true);
      await waitForWrites();

      // latest stored blocks (shape used by getBlocks() e.g. { lat, lng, radius })
      const latest = (await getBlocks()) || [];

      // Map to backend expected shape:
      // { blockNumber, latitude, longitude, geofencingDistance, qrCode? }
      const mappedBlocks = latest.map((b, idx) => ({
        blockNumber: idx + 1,
        latitude: b?.lat ?? null,
        longitude: b?.lng ?? null,
        geofencingDistance: b?.radius ?? 0,
        ...(b?.qrCode ? { qrCode: b.qrCode } : {}),
      }));

      // payload to send
      const payload = {
        taskName: taskName.trim(),
        siteName: site.siteName,
        siteId: site._id || site.siteId || null,
        spin: Number(spin),
        blocks: mappedBlocks,
      };

      console.log(isEditMode ? 'updateTask payload:' : 'createTask payload:', payload);

      let res;
      if (isEditMode && existingTask?._id) {
        res = await updateTask(existingTask._id, payload);
      } else {
        res = await createTask(payload);
      }

      Alert.alert('Success', res?.message || (isEditMode ? 'Task updated' : 'Task created'));
      // Clear local blocks store if you created a new task (optional)
      if (!isEditMode) {
        try { await clearBlocks(); } catch (_) {}
      }

      navigation.goBack();
    } catch (err) {
      console.error('create/update submit error', err?.response || err);
      const message = err?.response?.data?.message || err?.message || 'Failed to create/update task.';
      Alert.alert('Error', message);
    } finally {
      setLoading(false);
    }
  };

  //
  // EDIT mode: Prefill form & seed local store so GetLocation shows lat/lng/radius
  //
  useEffect(() => {
    let mounted = true;
    (async () => {
      if (!isEditMode || !existingTask) return;

      try {
        setLoading(true);

        // Basic fields
        if (existingTask.taskName) setTaskName(existingTask.taskName);
        if (typeof existingTask.spin !== 'undefined') setSpin(String(existingTask.spin));
        const apiBlocks = Array.isArray(existingTask.blocks) ? existingTask.blocks : [];
        setBlockCount(String(apiBlocks.length || 0));

        // Try to set the site quickly by id/name (we also call fetchSites which will refine it)
        if (existingTask.siteId || existingTask.siteName) {
          setSite({
            _id: existingTask.siteId || existingTask.site?._id || null,
            siteName: existingTask.siteName || existingTask.site?.siteName || '',
          });
        }

        // Map backend blocks to local store shape
        const mapped = apiBlocks.map(b => ({
          lat: (b.latitude ?? b.lat ?? null),
          lng: (b.longitude ?? b.lng ?? null),
          radius: (b.geofencingDistance ?? b.radius ?? 30),
          qrCode: b.qrCode, // optional: keep QR base64 if backend returns it
        }));

        // Seed local store
        const n = Math.max(0, mapped.length);
        await waitForWrites();
        await ensureBlocksLength(n);

        // Write each mapped block to store
        for (let i = 0; i < mapped.length; i += 1) {
          const b = mapped[i];
          // setBlockAt(index, { lat, lng, radius, qrCode? })
          await setBlockAt(i, { lat: b.lat, lng: b.lng, radius: b.radius, ...(b.qrCode ? { qrCode: b.qrCode } : {}) });
        }

        // Read back & update UI
        const s = await getBlocks();
        const raw = await getStore();
        if (!mounted) return;
        setBlocks(s || mapped || []);
        setStoreDebug(raw || { version: 0, blocks: [] });
        setBlocksEnabled(true);
      } catch (err) {
        console.warn('prefill/edit seed error', err);
        Alert.alert('Error', 'Failed to load existing task blocks into the editor.');
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => { mounted = false; };
  }, [isEditMode, existingTask]);

  // Modal site picker
  const SitePicker = () => (
    <Modal visible={showSitePicker} transparent animationType="fade" onRequestClose={() => setShowSitePicker(false)}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalBox}>
          <Text style={styles.modalTitle}>Select Site</Text>

          {sitesLoading ? (
            <View style={{ paddingVertical: 20 }}>
              <ActivityIndicator size="small" color="#2A3750" />
            </View>
          ) : (
            <FlatList
              data={sites}
              keyExtractor={(it) => it._id?.toString() || it.siteName}
              style={{ maxHeight: 240 }}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[styles.siteItem, site && item._id === site._id && styles.siteItemActive]}
                  onPress={() => {
                    setSite(item);
                    setShowSitePicker(false);
                  }}
                >
                  <Text style={[styles.siteItemText, site && item._id === site._id && styles.siteItemTextActive]}>
                    {item.siteName}
                  </Text>
                </TouchableOpacity>
              )}
              ListEmptyComponent={<Text style={{ textAlign: 'center', padding: 12, color: '#666' }}>No sites available</Text>}
            />
          )}

          <TouchableOpacity onPress={() => setShowSitePicker(false)} style={styles.closeBtn}>
            <Ionicons name="close" size={18} color="#fff" />
            <Text style={styles.closeText}>Close</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );

  // Render
  return (
    <SafeAreaView style={styles.safe}>
      <CommonHeader title={isEditMode ? 'Update Task' : 'Add Task'} back />
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.label}>Site Name</Text>
        <TouchableOpacity
          style={styles.input}
          onPress={() => { if (!sitesLoading) setShowSitePicker(true); }}
          disabled={sitesLoading}
        >
          {sitesLoading ? (
            <ActivityIndicator size="small" color="#2A3750" />
          ) : (
            <Text style={[styles.inputText, !site && { color: '#999' }]}>{site ? site.siteName : 'Select Site'}</Text>
          )}
          <Ionicons name="chevron-down-outline" size={18} color="#333" />
        </TouchableOpacity>

        <Text style={[styles.label, { marginTop: 16 }]}>Task Name</Text>
        <TextInput value={taskName} onChangeText={setTaskName} placeholder="Enter Task Name" style={styles.input} />

        <View style={styles.row}>
          <View style={{ flex: 1, marginRight: 12 }}>
            <Text style={styles.label}>No.of Spin</Text>
            <TextInput value={spin} onChangeText={setSpin} placeholder="Enter Spins" style={styles.input} keyboardType="numeric" />
          </View>

          <View style={{ width: 120 }}>
            <Text style={styles.label}>Block</Text>
            <TextInput value={blockCount} onChangeText={setBlockCount} placeholder="Count" style={styles.input} keyboardType="numeric" />
          </View>
        </View>

        <View style={{ alignItems: 'flex-end', marginTop: 10 }}>
          <TouchableOpacity style={styles.setBtn} onPress={onSetBlocks} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontWeight: '700' }}>Set</Text>}
          </TouchableOpacity>
        </View>

        <View style={styles.innerBox}>
          {blocks.length === 0 && <Text style={{ color: '#666' }}>No blocks yet</Text>}
          {blocks.map((b, idx) => {
            const hasLocation = b?.lat != null && b?.lng != null;
            return (
              <View key={idx} style={styles.blockWrapper}>
                <View style={styles.blockHeader}>
                  <View style={{ flex: 1 }} />
                  <View style={[styles.indexBadge, hasLocation ? styles.indexBadgeActive : styles.indexBadgeIdle]}>
                    <Text style={styles.badgeText}>{idx + 1}</Text>
                  </View>
                </View>

                <View style={styles.coordsRow}>
                  <View style={styles.coordCol}>
                    <Text style={styles.coordLabel}>Latitude :</Text>
                    <Text style={styles.coordValue}>{b.lat ?? ''}</Text>
                  </View>
                  <View style={styles.coordCol}>
                    <Text style={styles.coordLabel}>Longitude :</Text>
                    <Text style={styles.coordValue}>{b.lng ?? ''}</Text>
                  </View>
                </View>

                <View style={{ marginTop: 8 }}>
                  <Text style={styles.coordLabel}>Radius :</Text>
                  <Text style={styles.coordValue}>{b.radius ?? b.geofencingDistance ?? ''}</Text>
                </View>

                <View style={styles.separator} />

                <View style={{ alignItems: 'center', marginVertical: 8 }}>
                  <TouchableOpacity
                    onPress={() => openGetLocation(idx)}
                    style={[styles.getLocationBtn, !blocksEnabled && { backgroundColor: '#ddd' }]}
                    disabled={!blocksEnabled || loading}
                  >
                    <Text style={[styles.getLocationBtnText, !blocksEnabled && { color: '#666' }]}>{hasLocation ? 'Update Location' : 'Get Location'}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
        </View>

        <TouchableOpacity style={styles.submitBtn} onPress={handleSubmit} disabled={loading}>
          {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitTxt}>{isEditMode ? 'Update' : 'Submit'}</Text>}
        </TouchableOpacity>
      </ScrollView>

      <SitePicker />
    </SafeAreaView>
  );
};

export default AddTaskScreen;

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#fff' },
  container: { paddingHorizontal: width * 0.06, paddingTop: 12, paddingBottom: 36 },
  label: { color: '#2A3750', fontWeight: '700', marginBottom: 8, fontSize: 14 },
  input: {
    borderWidth: 1.4,
    borderColor: '#2A3750',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: '#fff',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  inputText: { color: '#1B2433' },
  row: { flexDirection: 'row', marginTop: 12 },
  setBtn: { backgroundColor: '#3b3a5b', paddingVertical: 8, paddingHorizontal: 18, borderRadius: 18 },
  innerBox: { marginTop: 20, borderWidth: 1.6, borderColor: '#2A3750', borderRadius: 12, padding: 14, backgroundColor: '#fff' },
  blockWrapper: { paddingVertical: 10 },
  blockHeader: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center' },
  indexBadge: { width: 28, height: 28, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
  indexBadgeIdle: { backgroundColor: '#4B4B6B' },
  indexBadgeActive: { backgroundColor: '#28A745' },
  badgeText: { color: '#fff', fontWeight: '700' },
  coordsRow: { flexDirection: 'row', marginTop: 6 },
  coordCol: { flex: 1 },
  coordLabel: { color: '#2A3750', fontWeight: '700' },
  coordValue: { color: '#198754', marginTop: 6 },
  separator: { height: 1, backgroundColor: '#E6E6E6', marginTop: 12 },
  getLocationBtn: { backgroundColor: '#2A3750', paddingVertical: 10, paddingHorizontal: 18, borderRadius: 8, minWidth: 160, alignItems: 'center' },
  getLocationBtnText: { color: '#fff', fontWeight: '700' },
  submitBtn: { marginTop: 20, backgroundColor: '#2A3750', borderRadius: 10, paddingVertical: 14, alignItems: 'center' },
  submitTxt: { color: '#fff', fontWeight: '700', fontSize: 16 },

  // Modal dropdown styles
  modalOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.4)' },
  modalBox: {
    width: width * 0.85,
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 14,
    maxHeight: height * 0.5,
    elevation: 10,
  },
  modalTitle: { fontWeight: '700', color: '#1D2448', fontSize: 16, textAlign: 'center', marginBottom: 10 },
  siteItem: { paddingVertical: 12, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: '#eee' },
  siteItemActive: { backgroundColor: '#E8EFFC' },
  siteItemText: { fontSize: 15, color: '#333' },
  siteItemTextActive: { fontWeight: '700', color: '#1D2448' },
  closeBtn: { flexDirection: 'row', backgroundColor: '#1D2448', borderRadius: 8, paddingVertical: 10, justifyContent: 'center', alignItems: 'center', marginTop: 12 },
  closeText: { color: '#fff', fontWeight: '700', marginLeft: 8 },
});
