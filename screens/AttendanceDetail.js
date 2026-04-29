// screens/AttendanceDetail.js
import React, { useMemo } from 'react';
import {
  SafeAreaView,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';

const formatDisplay = (isoOrDateStr) => {
  // if input is ISO '2025-11-07' or '2025-11-07T...'
  const d = new Date(isoOrDateStr);
  if (isNaN(d)) return isoOrDateStr || '—';
  const dd = `${d.getDate()}`.padStart(2, '0');
  const mm = `${d.getMonth() + 1}`.padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
};

// fallback generator if no data supplied
const fakeAttendanceForRange = (fromIso, toIso) => {
  const from = new Date(fromIso);
  const to = new Date(toIso);
  const days = [];
  const cur = new Date(to);
  while (cur >= from) {
    days.push({
      date: new Date(cur).toISOString().split('T')[0],
      checkInTime: null,
      checkOutTime: null,
      workingHours: '00:00:00',
      status: 'No Attendance',
    });
    cur.setDate(cur.getDate() - 1);
    if (days.length >= 30) break;
  }
  return days;
};

export default function AttendanceDetail({ route, navigation }) {
  const { employee, fromDate, toDate, attendanceDates, summary } = route.params || {};

  // attendanceDates can be array of objects (detailed) or array of ISO strings (simpleDateList)
  const entries = useMemo(() => {
    if (Array.isArray(attendanceDates) && attendanceDates.length > 0) {
      // if detailed objects with date/checkin/checkout keys
      if (typeof attendanceDates[0] === 'object') {
        return attendanceDates.map((a) => ({
          date: a.date,
          checkInTime: a.checkInTime || a.checkin || a.check_in || null,
          checkOutTime: a.checkOutTime || a.checkout || a.check_out || null,
          workingHours: a.totalDailyHours || a.workingHours || a.working_hours || '00:00:00',
          status: a.status || 'Checked In',
        }));
      } else {
        // array of date strings
        return attendanceDates.map((d) => ({
          date: d,
          checkInTime: null,
          checkOutTime: null,
          workingHours: '00:00:00',
          status: 'No Details',
        }));
      }
    }
    // fallback: generate empty days between fromDate and toDate
    return fakeAttendanceForRange(fromDate || new Date(), toDate || new Date());
  }, [attendanceDates, fromDate, toDate]);

  const renderRow = ({ item }) => (
    <View style={styles.rowCard}>
      <View style={styles.rowHeader}>
        <Text style={styles.rowDate}>Date : {formatDisplay(item.date)}</Text>
      </View>

      <View style={styles.rowBody}>
        <View style={styles.col}>
          <Text style={styles.colTitle}>Checkin time</Text>
          <Text style={styles.colValue}>{item.checkInTime || '-'}</Text>
        </View>

        <View style={styles.col}>
          <Text style={styles.colTitle}>Check Out Time</Text>
          <Text style={styles.colValue}>{item.checkOutTime || '-'}</Text>
        </View>

        <View style={styles.col}>
          <Text style={styles.colTitle}>Worked hours</Text>
          <Text style={styles.colValue}>{item.workingHours || '-'}</Text>
        </View>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.back}>
          <Ionicons name="arrow-back" size={22} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Attendance</Text>
      </View>

      <View style={styles.container}>
        <Text style={styles.empName}>{employee?.name?.toUpperCase()}</Text>
        {summary?.branchName ? <Text style={styles.empPhone}>{summary.branchName}</Text> : null}
        <Text style={{ color: '#666', marginBottom: 12 }}>{`${fromDate?.split?.('T')?.[0] || ''} → ${
          toDate?.split?.('T')?.[0] || ''
        }`}</Text>

        {entries.length === 0 ? (
          <View style={{ padding: 20, alignItems: 'center' }}>
            <Text style={{ color: '#666' }}>No attendance records for the selected range.</Text>
          </View>
        ) : (
          <FlatList
            data={entries}
            keyExtractor={(it) => it.date + (it.checkInTime || '')}
            renderItem={renderRow}
            contentContainerStyle={{ paddingBottom: 120, paddingTop: 8 }}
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

  empName: { fontSize: 18, fontWeight: '800', color: '#231764' },
  empPhone: { color: '#999', marginBottom: 12 },

  rowCard: {
    marginVertical: 8,
    backgroundColor: '#fff',
    borderRadius: 6,
    overflow: 'hidden',
    elevation: 1,
  },
  rowHeader: { padding: 12, borderBottomWidth: 1, borderBottomColor: '#eee' },
  rowDate: { textAlign: 'right', color: '#333' },

  rowBody: { flexDirection: 'row', padding: 12, justifyContent: 'space-between' },
  col: { flex: 1, alignItems: 'center' },
  colTitle: { fontWeight: '700', color: '#333', marginBottom: 6 },
  colValue: { color: '#777' },
});
