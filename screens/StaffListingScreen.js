// screens/StaffListingScreen.js
import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  View,
  Text,
  SafeAreaView,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  TextInput,
  Platform,
  StatusBar,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getSiteEmployees } from '../services/api';

const PURPLE = '#231764';
const CURRENT_SITE_KEY = 'CurrentSite';

export default function StaffListingScreen({ navigation, route }) {
  const [query, setQuery] = useState('');
  const [staff, setStaff] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [siteId, setSiteId] = useState(route?.params?.siteId || null);

  const loadForSite = useCallback(
    async (sid) => {
      if (!sid) return;
      setError(null);
      setLoading(true);
      try {
        const { users, summary: summ } = await getSiteEmployees(sid);
        setStaff(users || []);
        setSummary(summ || null);
      } catch (e) {
        setError(e.message || 'Failed to fetch staff');
      } finally {
        setLoading(false);
      }
    },
    [setStaff, setSummary]
  );

  // Try find siteId from route.params or AsyncStorage CurrentSite
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        if (route?.params?.siteId) {
          setSiteId(route.params.siteId);
          await loadForSite(route.params.siteId);
          return;
        }
        const raw = await AsyncStorage.getItem(CURRENT_SITE_KEY);
        if (!mounted) return;
        if (raw) {
          try {
            const parsed = JSON.parse(raw);
            const sid = parsed?.id || parsed?.site_id || parsed?.siteId || null;
            if (sid) {
              setSiteId(sid);
              await loadForSite(sid);
              return;
            }
          } catch {
            // raw could be plain string (siteName) - no id
          }
        }
        // if still no siteId, clear loading and show message
        setLoading(false);
        setError('No site selected');
      } catch (e) {
        console.warn('StaffListingScreen init error', e);
        setError('Initialization failed');
        setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [route?.params?.siteId, loadForSite]);

  const onRefresh = useCallback(async () => {
    if (!siteId) return;
    setRefreshing(true);
    try {
      await loadForSite(siteId);
    } catch (e) {
      // handled in loadForSite
    } finally {
      setRefreshing(false);
    }
  }, [siteId, loadForSite]);

  // Normalize the staff records to the shape used by StaffDetailsScreen
  const normalized = useMemo(() => {
    return (staff || []).map((u) => ({
      id: u._id || u.id || u.employeeId || '',
      name: u.name || '',
      email: u.email || '',
      phone: u.phone || u.contact || '',
      role: u.role || '',
      employeeId: u.employeeId || u.employeeId || '',
      doj: u.doj || u.joinDate || '',
      icPassportNo: u.icPassportNo || u.icPassport || u.ic || '',
      nationality: u.nationality || '',
      religion: u.religion || '',
      emergencyContact: u.emergencyContact || u.emergency_contact || (u.todayAttendance && u.todayAttendance.emergencyContact) || '',
      address: u.address || '',
      todayAttendance: u.todayAttendance || null,
      raw: u,
    }));
  }, [staff]);

  // filtered by query
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return normalized;
    return normalized.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.employeeId && s.employeeId.toLowerCase().includes(q)) ||
        (s.phone && s.phone.toLowerCase().includes(q)) ||
        (s.icPassportNo && s.icPassportNo.toLowerCase().includes(q))
    );
  }, [query, normalized]);

  const renderRow = ({ item }) => (
    <TouchableOpacity
      style={styles.rowWrap}
      onPress={() => navigation.navigate('StaffDetails', { staff: item })}
      activeOpacity={0.8}
    >
      <View style={styles.rowInner}>
        <Text style={styles.name}>{item.name || '—'}</Text>
        <Text style={styles.meta}>Role : {item.role || '-'}</Text>
        <Text style={styles.meta}>IC Number : {item.icPassportNo || '-'}</Text>
        <Text style={styles.meta}>Contact Number : {item.phone || '-'}</Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar backgroundColor={PURPLE} barStyle="light-content" />
      <View style={styles.header}>
        <TouchableOpacity style={styles.back} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Staff Listing</Text>
      </View>

      <View style={styles.container}>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={18} color="#999" style={{ marginRight: 8 }} />
          <TextInput
            placeholder="Search employee, IC or phone"
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            returnKeyType="search"
          />
        </View>

        {loading ? (
          <View style={{ padding: 20, alignItems: 'center' }}>
            <ActivityIndicator size="small" color={PURPLE} />
            <Text style={{ marginTop: 8, color: '#666' }}>Loading staff...</Text>
          </View>
        ) : error ? (
          <View style={{ padding: 20, alignItems: 'center' }}>
            <Text style={{ color: 'red' }}>{error}</Text>
            <TouchableOpacity onPress={onRefresh} style={{ marginTop: 12 }}>
              <Text style={{ color: PURPLE }}>Try again</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <FlatList
            data={filtered}
            keyExtractor={(i) => i.id || i.employeeId || i.email || Math.random().toString()}
            renderItem={renderRow}
            ItemSeparatorComponent={() => <View style={styles.sep} />}
            contentContainerStyle={{ paddingBottom: 160 }}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
            ListEmptyComponent={() => (
              <View style={{ padding: 20, alignItems: 'center' }}>
                <Text style={{ color: '#666' }}>No staff found</Text>
              </View>
            )}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#fff' },
  header: {
    height: 92,
    backgroundColor: PURPLE,
    paddingTop: Platform.OS === 'ios' ? 36 : 20,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  back: { marginRight: 8 },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '700' },
  container: { flex: 1, padding: 12 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderColor: '#e6e6e6',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  searchInput: { flex: 1, fontSize: 14 },
  rowWrap: { backgroundColor: '#fff', paddingVertical: 14 },
  rowInner: { paddingHorizontal: 6 },
  name: { color: PURPLE, fontWeight: '800', fontSize: 14, marginBottom: 6 },
  meta: { color: '#333', fontSize: 13, marginBottom: 4 },
  sep: { height: 1, backgroundColor: '#e6e6e6', marginVertical: 8 },
});
