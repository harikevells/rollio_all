// screens/GuestScreen.js
import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  SafeAreaView,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  TextInput,
  Platform,
  StatusBar,
  ActivityIndicator,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getSiteEmployees } from '../services/api';

const PURPLE = '#231764';
const CURRENT_SITE_KEY = 'CurrentSite';

// fallback sample data if API fails / during dev
const SAMPLE = new Array(12).fill(0).map((_, i) => ({
  _id: `${i + 1}`,
  name: `EMPLOYEE ${i + 1}`,
  role: 'Manager',
  employeeId: `EMP00${i + 1}`,
  phone: `09876${555 + i}`,
}));

export default function GuestScreen({ navigation, route }) {
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [users, setUsers] = useState([]);
  const [siteId, setSiteId] = useState(route?.params?.siteId || null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [summary, setSummary] = useState(null);

  const loadUsers = useCallback(
    async (sid) => {
      setLoading(true);
      setError(null);
      try {
        const finalSid = sid || siteId;
        if (!finalSid) throw new Error('No site selected');
        const resp = await getSiteEmployees(finalSid);
        // resp expected: { message, summary, users }
        setSummary(resp.summary || null);
        setUsers(Array.isArray(resp.users) ? resp.users : []);
      } catch (e) {
        console.warn('loadUsers error', e);
        setError(e?.response?.data?.message || e?.message || 'Failed to load users');
        setUsers(SAMPLE); // keep fallback so UI is usable
      } finally {
        setLoading(false);
      }
    },
    [siteId]
  );

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        if (route?.params?.siteId) {
          setSiteId(route.params.siteId);
          await loadUsers(route.params.siteId);
          return;
        }
        const raw = await AsyncStorage.getItem(CURRENT_SITE_KEY);
        if (!mounted) return;
        if (raw) {
          try {
            const parsed = JSON.parse(raw);
            // possible keys: siteId, site_id, id
            const sid =
              parsed?.siteId || parsed?.site_id || parsed?.id || parsed?.site_id || parsed?.siteId;
            if (sid) {
              setSiteId(sid);
              await loadUsers(sid);
              return;
            }
            // fallback if raw is simple string
            setSiteId(raw);
            await loadUsers(raw);
            return;
          } catch {
            // raw not JSON, use as siteId
            setSiteId(raw);
            await loadUsers(raw);
            return;
          }
        }
        // no site: still try to load sample
        setUsers(SAMPLE);
      } catch (e) {
        console.warn('GuestScreen init error', e);
        setError('Initialization failed');
        setUsers(SAMPLE);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [route?.params?.siteId, loadUsers]);

  const onPressRow = (item) => {
    setSelectedId(item._id || item.employeeId || item.id);
    // navigate to StaffDetails if you want
    // navigation.navigate('StaffDetails', { staff: item });
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return users;
    return users.filter((s) => {
      const name = (s.name || s.employeeName || '').toLowerCase();
      const role = (s.role || s.employeeRole || '').toLowerCase();
      const empId = (s.employeeId || s.employee_id || s._id || '').toString().toLowerCase();
      const phone = (s.phone || s.contact || s.mobile || '').toString();
      return (
        name.includes(q) ||
        role.includes(q) ||
        empId.includes(q) ||
        phone.includes(q) ||
        (s.email || '').toLowerCase().includes(q)
      );
    });
  }, [users, query]);

  const renderRow = ({ item }) => {
    const id = item._id || item.employeeId || item.employee_id || item.id;
    const active = id === selectedId;
    const name = item.name || item.employeeName || item.employee_name || 'Unknown';
    const role = item.role || item.employeeRole || item.role || '-';
    const empId = item.employeeId || item.employee_id || item._id || '-';
    const contact = item.phone || item.contact || item.mobile || '-';
    const todayStatus = item.todayAttendance?.status || item.currentStatus || '';

    return (
      <TouchableOpacity
        style={[styles.row, active && styles.rowActive]}
        onPress={() => onPressRow(item)}
        activeOpacity={0.8}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <View style={{ flex: 1, paddingRight: 8 }}>
            <Text style={styles.title}>{name}</Text>
            <Text style={styles.meta}>
              <Text style={styles.label}>Role : </Text>
              <Text style={styles.value}>{role}</Text>
            </Text>
            <Text style={styles.meta}>
              <Text style={styles.label}>Emp ID : </Text>
              <Text style={styles.value}>{empId}</Text>
            </Text>
            <Text style={styles.meta}>
              <Text style={styles.label}>Contact : </Text>
              <Text style={styles.value}>{contact}</Text>
            </Text>
          </View>

          {/* <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ color: todayStatus === 'No Attendance' ? '#f39c12' : PURPLE, fontWeight: '700' }}>
              {todayStatus || '—'}
            </Text>
            <Ionicons name="chevron-forward" size={20} color="#999" style={{ marginTop: 24 }} />
          </View> */}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar backgroundColor={PURPLE} barStyle="light-content" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={{ marginRight: 8 }}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Guest</Text>
      </View>

      <View style={styles.container}>
        <View style={styles.searchWrap}>
          <Ionicons name="search" size={18} color="#777" style={{ marginRight: 8 }} />
          <TextInput
            placeholder="Search employee, id or phone"
            placeholderTextColor="#999"
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            returnKeyType="search"
          />
        </View>

        {loading ? (
          <View style={{ padding: 18, alignItems: 'center' }}>
            <ActivityIndicator size="small" color={PURPLE} />
            <Text style={{ marginTop: 8, color: '#666' }}>Loading employees...</Text>
          </View>
        ) : error ? (
          <View style={{ padding: 18, alignItems: 'center' }}>
            <Text style={{ color: 'red', marginBottom: 8 }}>{error}</Text>
            <TouchableOpacity
              onPress={() => loadUsers(siteId)}
              style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, backgroundColor: PURPLE }}
            >
              <Text style={{ color: '#fff' }}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <FlatList
            data={filtered}
            keyExtractor={(i) => i._id || i.employeeId || i.employee_id || i.id || Math.random().toString()}
            renderItem={renderRow}
            ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
            contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 120 }}
            showsVerticalScrollIndicator={false}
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
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '700' },

  container: { flex: 1, paddingTop: 12 },

  searchWrap: {
    marginHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#cfcfe0',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: '#fff',
    marginBottom: 12,
  },
  searchInput: { flex: 1, fontSize: 14,color: '#333' },

  row: {
    backgroundColor: '#fff',
    paddingVertical: 16,
    paddingHorizontal: 12,
    marginHorizontal: 0,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
    borderRadius: 8,
  },
  rowActive: { backgroundColor: '#fafafa' },
  title: { color: PURPLE, fontWeight: '800', fontSize: 14, marginBottom: 6 },
  meta: { color: '#444', fontSize: 13, marginBottom: 6 },
  label: { fontWeight: '700', color: '#333' },
  value: { color: '#444', fontWeight: '400' },
});
