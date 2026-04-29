// screens/ClockingReportScreen.js
import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  View,
  Text,
  SafeAreaView,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Platform,
  StatusBar,
  ActivityIndicator,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import DateTimePicker from '@react-native-community/datetimepicker';
import { getSiteVerificationStatus } from '../services/api';

const PURPLE = '#231764';
const BG = '#fff';
const LIGHT = '#f6f6f8';
const ACCENT = '#2ecc71';
const CURRENT_SITE_KEY = 'CurrentSite'; // keep same key you use elsewhere

const formatShort = (d) => {
  if (!d) return '';
  const dt = new Date(d);
  const dd = `${dt.getDate()}`.padStart(2, '0');
  const mm = `${dt.getMonth() + 1}`.padStart(2, '0');
  const yyyy = dt.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
};

export default function ClockingReportScreen({ navigation, route }) {
  // default both dates to today
  const [fromDate, setFromDate] = useState(new Date());
  const [toDate, setToDate] = useState(new Date());
  const [showPicker, setShowPicker] = useState({ visible: false, mode: null });

  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState(null);
  const [clockingPoints, setClockingPoints] = useState([]);
  const [expanded, setExpanded] = useState({});
  const [error, setError] = useState(null);

  const siteIdFromRoute = route?.params?.siteId || null;

  // Load (siteId, fromDate, toDate)
  const loadFromApi = useCallback(
    async (sid, fDate = fromDate, tDate = toDate) => {
      if (!sid) {
        setError('No site selected');
        setClockingPoints([]);
        setSummary(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      try {
        // call updated api helper with dates (it will format to YYYY-MM-DD)
        const { summary: summ, clockingPoints: cp, employees: emps } = await getSiteVerificationStatus(
          sid,
          fDate,
          tDate
        );

        // Normalize points similar to your previous logic
        const pointMap = {};
        (cp || []).forEach((p) => {
          const pid = p.pointId || p._id || p.id;
          pointMap[pid] = {
            id: pid,
            title: p.pointName || pid,
            pointName: p.pointName || pid,
            siteName: summ?.siteName || '',
            status: 'pending',
            doneBy: null,
            history: [],
            latitude: p.latitude,
            longitude: p.longitude,
            geofencingDistance: p.geofencingDistance,
          };
        });

        (emps || []).forEach((emp) => {
          const empName = emp.employeeName || emp.employeeId || 'Unknown';
          (emp.clockingPoints || []).forEach((cpEntry) => {
            const pid = cpEntry.pointId;
            if (!pointMap[pid]) {
              pointMap[pid] = {
                id: pid,
                title: cpEntry.pointName || pid,
                pointName: cpEntry.pointName || pid,
                siteName: summ?.siteName || '',
                status: cpEntry.status || 'pending',
                doneBy: cpEntry.status === 'completed' ? empName : null,
                history: cpEntry.verification?.steps
                  ? cpEntry.verification.steps.map((s) => ({
                      date: s.verifiedDate,
                      time: s.verifiedTime,
                      name: s.stepName,
                    }))
                  : [],
              };
            } else if (cpEntry.status === 'completed') {
              pointMap[pid].status = 'complete';
              pointMap[pid].doneBy = empName;
              if (cpEntry.verification?.steps?.length) {
                pointMap[pid].history = (pointMap[pid].history || []).concat(
                  cpEntry.verification.steps.map((s) => ({
                    date: s.verifiedDate,
                    time: s.verifiedTime,
                    name: s.stepName,
                  }))
                );
              }
            }
          });
        });

        // create normalized array in the original order (use cp order)
        const normalized =
          (cp || []).map((p) => pointMap[p.pointId || p._id || p.id]) ||
          Object.values(pointMap);

        setSummary(summ || null);
        setClockingPoints(normalized);
      } catch (err) {
        console.warn('ClockingReport load error', err);
        setError(err?.message || 'Failed to load clocking report');
        setSummary(null);
        setClockingPoints([]);
      } finally {
        setLoading(false);
      }
    },
    [fromDate, toDate]
  );

  // Initialize siteId and load data
  useEffect(() => {
    (async () => {
      try {
        if (siteIdFromRoute) {
          await loadFromApi(siteIdFromRoute, fromDate, toDate);
          return;
        }
        const raw = await AsyncStorage.getItem(CURRENT_SITE_KEY);
        if (raw) {
          try {
            const parsed = JSON.parse(raw);
            const sid = parsed?.id || parsed?.siteId || parsed?.site_id || raw;
            if (sid) {
              await loadFromApi(sid, fromDate, toDate);
              return;
            }
          } catch {
            // raw might be plain id string
            await loadFromApi(raw, fromDate, toDate);
            return;
          }
        }
        setError('No site selected');
        setLoading(false);
      } catch (e) {
        console.warn(e);
        setError('Initialization failed');
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteIdFromRoute]);

  const toggleExpand = (id) => setExpanded((s) => ({ ...s, [id]: !s[id] }));

  // Date picker open + handler (FIXED)
  const openPicker = (mode) => setShowPicker({ visible: true, mode });

  const onChangeDate = async (event, selectedDate) => {
    // hide the picker
    const mode = showPicker.mode;
    setShowPicker({ visible: false, mode: null });

    // user cancelled
    if (!selectedDate) return;

    // compute new dates (do not rely on stale state)
    let newFrom = fromDate;
    let newTo = toDate;

    if (mode === 'from') {
      newFrom = selectedDate;
      setFromDate(selectedDate);
    } else if (mode === 'to') {
      newTo = selectedDate;
      setToDate(selectedDate);
    }

    // resolve siteId (prefer route, otherwise read storage)
    let sid = siteIdFromRoute;
    if (!sid) {
      try {
        const raw = await AsyncStorage.getItem(CURRENT_SITE_KEY);
        if (raw) {
          try {
            const parsed = JSON.parse(raw);
            sid = parsed?.id || parsed?.siteId || parsed?.site_id || raw;
          } catch {
            sid = raw;
          }
        }
      } catch (e) {
        console.warn('Error reading site from storage', e);
      }
    }

    if (!sid) {
      setError('No site selected');
      return;
    }

    // call API with the new date range
    await loadFromApi(sid, newFrom, newTo);
  };

  const renderItem = ({ item }) => {
    const isExpanded = !!expanded[item.id];
    return (
      <View style={styles.pointCard}>
        <View style={styles.pointHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.pointTitle}>{item.title}</Text>
            <Text style={styles.subText}>
              Point Name : <Text style={styles.muted}>{item.pointName}</Text>
              {'   '}
              Site Name : <Text style={styles.muted}>{item.siteName}</Text>
            </Text>
          </View>

          <TouchableOpacity onPress={() => toggleExpand(item.id)} style={styles.circleBtn}>
            <Ionicons name={isExpanded ? 'remove' : 'add'} size={18} color="#fff" />
          </TouchableOpacity>
        </View>

        {isExpanded && (
          <View style={styles.expanded}>
            {item.status === 'complete' ? (
              <View style={styles.statusRow}>
                <Ionicons name="checkmark-circle" size={16} color={ACCENT} />
                <Text style={styles.completeText}> Complete On</Text>
              </View>
            ) : (
              <View style={styles.statusRow}>
                <Ionicons name="time" size={16} color="#f39c12" />
                <Text style={styles.pendingText}> Pending</Text>
              </View>
            )}

            {item.history && item.history.length > 0 ? (
              item.history.map((h, i) => (
                <View key={i} style={styles.historyRow}>
                  <Text style={styles.muted}>{`Date - ${h.date || '-'}  Time - ${h.time || '-'}`}</Text>
                </View>
              ))
            ) : (
              <Text style={[styles.muted, { marginTop: 8 }]}>No entries</Text>
            )}
          </View>
        )}
      </View>
    );
  };

  const data = useMemo(() => clockingPoints, [clockingPoints]);

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar backgroundColor={PURPLE} barStyle="light-content" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={{ marginRight: 8 }}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Clocking report</Text>
      </View>

      <View style={styles.container}>
        <View style={styles.dateRow}>
          <TouchableOpacity style={styles.dateBtn} onPress={() => openPicker('from')}>
            <Text style={styles.dateText}>From - {formatShort(fromDate)}</Text>
            <Ionicons name="calendar" size={16} color={PURPLE} />
          </TouchableOpacity>

          <TouchableOpacity style={styles.dateBtn} onPress={() => openPicker('to')}>
            <Text style={styles.dateText}>To - {formatShort(toDate)}</Text>
            <Ionicons name="calendar" size={16} color={PURPLE} />
          </TouchableOpacity>
        </View>

        {loading ? (
          <View style={{ padding: 16, alignItems: 'center' }}>
            <ActivityIndicator size="small" color={PURPLE} />
            <Text style={{ color: '#666', marginTop: 8 }}>Loading...</Text>
          </View>
        ) : error ? (
          <View style={{ padding: 16, alignItems: 'center' }}>
            <Text style={{ color: 'red' }}>{error}</Text>
          </View>
        ) : (
          <FlatList
            data={data}
            keyExtractor={(i) => i.id || Math.random().toString()}
            renderItem={renderItem}
            ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
            contentContainerStyle={{ paddingBottom: 120 }}
            ListEmptyComponent={() => (
              <View style={{ padding: 16, alignItems: 'center' }}>
                <Text style={{ color: '#666' }}>No clocking points found</Text>
              </View>
            )}
          />
        )}
      </View>

      {showPicker.visible && (
        <DateTimePicker
          value={showPicker.mode === 'from' ? fromDate : toDate}
          mode="date"
          display={Platform.OS === 'ios' ? 'spinner' : 'calendar'}
          onChange={onChangeDate}
          maximumDate={new Date()}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: LIGHT },
  header: {
    height: 92,
    backgroundColor: PURPLE,
    paddingTop: Platform.OS === 'ios' ? 36 : 20,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '700' },

  container: { flex: 1, padding: 12 },

  dateRow: { flexDirection: 'row', justifyContent: 'flex-start', marginBottom: 12 },
  dateBtn: {
    borderWidth: 1,
    borderColor: '#cfcfe0',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
    marginRight: 10,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: BG,
  },
  dateText: { color: '#333', marginRight: 8 },

  pointCard: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: '#eee',
  },
  pointHeader: { flexDirection: 'row', alignItems: 'center' },
  pointTitle: { fontWeight: '800', color: '#111', fontSize: 16, marginBottom: 6 },
  subText: { color: '#666', fontSize: 13 },

  circleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#f0b84a',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },

  expanded: { marginTop: 12, borderTopWidth: 0.5, borderTopColor: '#eee', paddingTop: 10 },
  statusRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  completeText: { color: ACCENT, fontWeight: '700', marginLeft: 6 },
  pendingText: { color: '#f39c12', fontWeight: '700', marginLeft: 6 },

  historyRow: { marginTop: 6 },
  muted: { color: '#777', fontSize: 13 },
});
