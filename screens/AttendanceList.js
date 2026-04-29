// screens/AttendanceList.js
import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  FlatList,
  TextInput,
  Platform,
  ActivityIndicator,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import DateTimePicker from '@react-native-community/datetimepicker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getSiteAttendance } from '../services/api';

const CURRENT_SITE_KEY = 'CurrentSite'; // match what you store in login
const PURPLE = '#231764';

const formatDisplayDate = (d) => {
  const dt = new Date(d);
  const dd = `${dt.getDate()}`.padStart(2, '0');
  const mm = `${dt.getMonth() + 1}`.padStart(2, '0');
  const yyyy = dt.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
};

export default function AttendanceList({ navigation, route }) {
  const [fromDate, setFromDate] = useState(new Date()); // default today
  const [toDate, setToDate] = useState(new Date()); // default today
  const [showPicker, setShowPicker] = useState(null); // 'from' | 'to' | null
  const [query, setQuery] = useState('');

  const [loading, setLoading] = useState(false);
  const [employees, setEmployees] = useState([]);
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState(null);
  const [siteId, setSiteId] = useState(route?.params?.siteId || null);

  const fetchAttendance = useCallback(
    async (sid = siteId, from = fromDate, to = toDate) => {
      if (!sid) {
        setError('No site selected');
        setEmployees([]);
        setSummary(null);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const resp = await getSiteAttendance(sid, from, to);
        setSummary(resp.summary || null);
        setEmployees(Array.isArray(resp.employees) ? resp.employees : []);
      } catch (e) {
        console.warn('fetchAttendance error', e);
        setError(e?.message || 'Failed to load attendance');
        setEmployees([]);
        setSummary(null);
      } finally {
        setLoading(false);
      }
    },
    [siteId, fromDate, toDate]
  );

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        // if caller passed siteId via route params, use it
        if (route?.params?.siteId) {
          setSiteId(route.params.siteId);
          await fetchAttendance(route.params.siteId, fromDate, toDate);
          return;
        }
        const raw = await AsyncStorage.getItem(CURRENT_SITE_KEY);
        console.log('Loaded site data for attendance:------', raw);
        if (!mounted) return;
        if (raw) {
          try {
            const parsed = JSON.parse(raw);
            const sid =
              parsed?.siteId ||
              parsed?.site_id ||
              parsed?.id ||
              parsed?.site_id ||
              parsed?.siteId ||
              parsed;
            if (sid) {
              setSiteId(sid);
              await fetchAttendance(sid, fromDate, toDate);
              return;
            }
          } catch {
            // raw might be plain string id
            setSiteId(raw);
            await fetchAttendance(raw, fromDate, toDate);
            return;
          }
        }
        setError('No site selected. Please select a site.');
      } catch (e) {
        console.warn('AttendanceList init error', e);
        setError('Initialization failed');
      }
    })();

    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (e) =>
        (e.name || e.employeeName || '').toLowerCase().includes(q) ||
        (e.employeeId || e.employee_id || '').toLowerCase().includes(q)
    );
  }, [employees, query]);

  const onChangeDate = (event, selectedDate) => {
    setShowPicker(null);
    if (!selectedDate) return;
    if (showPicker === 'from') {
      setFromDate(selectedDate);
      fetchAttendance(siteId, selectedDate, toDate);
    } else if (showPicker === 'to') {
      setToDate(selectedDate);
      fetchAttendance(siteId, fromDate, selectedDate);
    }
  };

  const onRefresh = async () => {
    await fetchAttendance(siteId, fromDate, toDate);
  };

  const renderEmployee = ({ item }) => {
    const id = item.employeeId || item.employee_id || item.id || '—';
    const name = item.name || item.employeeName || 'Unknown';
    const phone = item.phone || item.contact || item.mobile || '';
    const totalAttendanceDays = item.totalAttendanceDays ?? 0;
    const currentStatus = item.currentStatus || item.current || item.status || 'No Attendance';
    // prefer passing full attendanceDates array if present otherwise simpleDateList
    const attendanceDates = item.attendanceDates && item.attendanceDates.length ? item.attendanceDates : item.simpleDateList || [];

    return (
      <TouchableOpacity
        style={styles.item}
        activeOpacity={0.8}
        onPress={() =>
          navigation.navigate('AttendanceDetail', {
            employee: { id, name, phone },
            fromDate: fromDate.toISOString(),
            toDate: toDate.toISOString(),
            attendanceDates,
            summary: item,
          })
        }
      >
        <View>
          <Text style={styles.empName}>{(name || '').toUpperCase()}</Text>
          <Text style={styles.empId}>ID : {id}</Text>
          <Text style={{ color: '#666', fontSize: 12 }}>{`Days: ${totalAttendanceDays} • ${currentStatus}`}</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color="#999" />
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.back}>
          <Ionicons name="arrow-back" size={22} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Attendance</Text>
      </View>

      <View style={styles.container}>
        <View style={styles.filterRow}>
          <TouchableOpacity style={styles.dateButton} onPress={() => setShowPicker('from')}>
            <Text style={styles.dateLabel}>From</Text>
            <Text style={styles.dateValue}>{formatDisplayDate(fromDate)}</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.dateButton} onPress={() => setShowPicker('to')}>
            <Text style={styles.dateLabel}>To</Text>
            <Text style={styles.dateValue}>{formatDisplayDate(toDate)}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.searchWrap}>
          <Ionicons name="search" size={18} color="#777" />
          <TextInput
            placeholder="Search employee or id"
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
          />
        </View>

        {loading ? (
          <View style={{ padding: 18, alignItems: 'center' }}>
            <ActivityIndicator size="small" color={PURPLE} />
            <Text style={{ marginTop: 8, color: '#666' }}>Loading attendance...</Text>
          </View>
        ) : error ? (
          <View style={{ padding: 18, alignItems: 'center' }}>
            <Text style={{ color: 'red' }}>{error}</Text>
            <TouchableOpacity onPress={onRefresh} style={{ marginTop: 12 }}>
              <Text style={{ color: PURPLE }}>Try again</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <FlatList
            data={filtered}
            keyExtractor={(i) => i.employeeId || i.employee_id || i.id || Math.random().toString()}
            renderItem={renderEmployee}
            ItemSeparatorComponent={() => <View style={styles.sep} />}
            contentContainerStyle={{ paddingBottom: 120 }}
            refreshing={loading}
            onRefresh={onRefresh}
            ListHeaderComponent={
              summary ? (
                <View style={styles.summaryCard}>
                  <Text style={{ fontWeight: '800', color: '#333' }}>{summary.siteName || '—'}</Text>
                  <Text style={{ color: '#666', marginTop: 6 }}>{summary.dateRange || ''}</Text>
                  <View style={{ flexDirection: 'row', marginTop: 8 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: PURPLE, fontWeight: '800', fontSize: 16 }}>
                        {summary.totalEmployees ?? 0}
                      </Text>
                      <Text style={{ color: '#666' }}>Employees</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: PURPLE, fontWeight: '800', fontSize: 16 }}>
                        {summary.presentEmployees ?? 0}
                      </Text>
                      <Text style={{ color: '#666' }}>Present</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: PURPLE, fontWeight: '800', fontSize: 16 }}>
                        {summary.attendanceRate ?? 0}%
                      </Text>
                      <Text style={{ color: '#666' }}>Rate</Text>
                    </View>
                  </View>
                </View>
              ) : null
            }
          />
        )}

        {showPicker && (
          <DateTimePicker
            value={showPicker === 'from' ? fromDate : toDate}
            mode="date"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            onChange={onChangeDate}
            maximumDate={new Date()}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f4f4f4' },
  header: {
    height: 88,
    backgroundColor: '#231764',
    paddingHorizontal: 16,
    paddingTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
  },
  back: { marginRight: 12 },
  headerTitle: { color: '#fff', fontSize: 20, fontWeight: '700' },

  container: { flex: 1, padding: 16 },
  filterRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  dateButton: {
    flex: 1,
    backgroundColor: '#fff',
    marginHorizontal: 6,
    padding: 10,
    borderRadius: 8,
    alignItems: 'center',
    elevation: 2,
  },
  dateLabel: { fontSize: 12, color: '#777' },
  dateValue: { marginTop: 6, fontWeight: '700', color: '#333' },

  searchWrap: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    elevation: 1,
  },
  searchInput: { marginLeft: 8, flex: 1 },

  item: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 18,
    paddingHorizontal: 8,
    backgroundColor: '#fff',
    borderRadius: 8,
    alignItems: 'center',
  },
  empName: { color: '#231764', fontWeight: '800', marginBottom: 6 },
  empId: { color: '#999', fontSize: 12 },

  sep: { height: 12 },

  summaryCard: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#eee',
  },
});
