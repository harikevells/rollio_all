// screens/WorkingHours.js
import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  Modal,
  TouchableOpacity,
  TextInput,
  SafeAreaView,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import DropDownPicker from 'react-native-dropdown-picker';

import Header from '../components/Header';
import Footer from '../components/Footer';
import {
  fetchAttendanceStatus,
  getUsersList,
  fetchUserProfile, // used to resolve _id for normal users
} from '../services/api';

// ---- Helpers ----
const ALL_MONTHS_SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const isMongoId = (v) => typeof v === 'string' && /^[0-9a-fA-F]{24}$/.test(v);

// Normalize to unique items with valid _id values only
const normalizeEmployees = (list = []) => {
  const seen = new Set();
  const out = [];
  for (const u of list) {
    const value = u?._id;
    const label = u?.name || u?.fullName || u?.email || 'User';
    if (!isMongoId(value) || seen.has(value)) continue;
    seen.add(value);
    out.push({ label, value });
  }
  return out;
};

// Resolve the *logged-in* user's Mongo _id even if AsyncStorage lacks it
const resolveCurrentUserMongoId = async () => {
  const userStr = await AsyncStorage.getItem('userData');
  const user = userStr ? JSON.parse(userStr) : {};

  // 1) direct candidates from stored user
  const candidates = [
    user?._id,
    user?.id,
    user?.user?._id,
    user?.userId,
    user?.employeeId,
  ].filter(Boolean);

  const direct = candidates.find(isMongoId);
  if (direct) {
    return { mongoId: direct, user, updatedUser: null };
  }

  // 2) hit profile endpoint – expected to return { _id, ... }
  try {
    const profile = await fetchUserProfile();
    if (profile?._id && isMongoId(profile._id)) {
      const merged = { ...user, _id: profile._id, name: user?.name || profile?.name };
      await AsyncStorage.setItem('userData', JSON.stringify(merged));
      return { mongoId: profile._id, user: merged, updatedUser: merged };
    }
  } catch (e) {
    console.warn('fetchUserProfile failed while resolving _id:', e?.message || e);
  }

  // 3) final fallback: match user's employeeId/email in users list to get _id
  try {
    const list = await getUsersList();
    const match = (list || []).find(
      (u) =>
        (user?.employeeId && u?.employeeId === user?.employeeId) ||
        (user?.email && u?.email === user?.email)
    );
    if (match?._id && isMongoId(match._id)) {
      const merged = { ...user, _id: match._id, name: user?.name || match?.name };
      await AsyncStorage.setItem('userData', JSON.stringify(merged));
      return { mongoId: match._id, user: merged, updatedUser: merged };
    }
  } catch (e) {
    console.warn('getUsersList failed while resolving _id:', e?.message || e);
  }

  return { mongoId: null, user, updatedUser: null };
};

const WorkingHours = ({ navigation }) => {
  // Employee selector (value = Mongo _id)
  const [employee, setEmployee] = useState(null);               // selected employee (manager/supervisor only)
  const [openEmployee, setOpenEmployee] = useState(false);
  const [employeeItems, setEmployeeItems] = useState([]);       // [{label, value:_id}]
  const [currentUserId, setCurrentUserId] = useState(null);     // logged-in user's Mongo _id

  // Month selector (value = 'Oct')
  const [month, setMonth] = useState(null);
  const [openMonth, setOpenMonth] = useState(false);
  const [monthItems, setMonthItems] = useState([]);

  // Modal-based custom employee selector state
  const [empModalVisible, setEmpModalVisible] = useState(false);
  const [empSearch, setEmpSearch] = useState('');
  const [filteredEmployees, setFilteredEmployees] = useState([]);

  // Custom month modal
  const [monthModalVisible, setMonthModalVisible] = useState(false);

  // Data/UI
  const [workingHistory, setWorkingHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [role, setRole] = useState(null);

  // keep filtered list in sync with items
  useEffect(() => setFilteredEmployees(employeeItems || []), [employeeItems]);

const convertUTCtoIST = (timeStr) => {
  if (!timeStr) return "-";

  // Parse time
  let [time, modifier] = timeStr.split(" ");
  let [hours, minutes, seconds] = time.split(":").map(Number);

  // Convert to 24-hour format
  if (modifier === "PM" && hours !== 12) hours += 12;
  if (modifier === "AM" && hours === 12) hours = 0;

  // Create a date with today's UTC time
  let date = new Date();
  date.setUTCHours(hours);
  date.setUTCMinutes(minutes);
  date.setUTCSeconds(seconds);

  // Convert to IST (Asia/Kolkata)
  const istString = date.toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true
  });

  return istString.replace("am", "AM").replace("pm", "PM");
};


  // search filter
  useEffect(() => {
    const q = (empSearch || '').trim().toLowerCase();
    if (!q) return setFilteredEmployees(employeeItems || []);
    setFilteredEmployees((employeeItems || []).filter(it => (it.label || '').toLowerCase().includes(q)));
  }, [empSearch, employeeItems]);

  // ---- Initialization: resolve user _id + defaults + first fetch ----
  useEffect(() => {
    (async () => {
      try {
        setLoading(true);

        // Resolve current user + Mongo _id robustly
        const { mongoId, user } = await resolveCurrentUserMongoId();
        setCurrentUserId(mongoId);
        setRole(user?.role);

        // month setup
        const currentMonthShort = new Date().toLocaleString('en-US', { month: 'short' });
        setMonth(currentMonthShort);
        setMonthItems(ALL_MONTHS_SHORT.map(m => ({ label: m, value: m })));

        // employee list for manager/supervisor
        if (user?.role === 'manager' || user?.role === 'supervisor') {
          try {
            const list = await getUsersList();
            const normalized = normalizeEmployees(list);
            const selfItem = mongoId ? [{ label: user?.name || 'Me', value: mongoId }] : [];
            const others = normalized.filter(i => i.value !== mongoId);
            const items = [...selfItem, ...others];
            setEmployeeItems(items);
            setEmployee(items[0]?.value || mongoId || null);
          } catch (e) {
            console.warn('Employees fetch failed; falling back to self only');
            if (mongoId) {
              setEmployeeItems([{ label: user?.name || 'Me', value: mongoId }]);
              setEmployee(mongoId);
            }
          }
        }

        // first fetch
        const targetForFirstFetch = (user?.role === 'manager' || user?.role === 'supervisor') ? (mongoId || null) : (mongoId || null);
        if (targetForFirstFetch && currentMonthShort) {
          await loadHistory(targetForFirstFetch, currentMonthShort);
        } else {
          console.warn('⚠️ No valid employee id/month for initial fetch', { targetForFirstFetch, currentMonthShort });
        }
      } catch (err) {
        console.error(err);
        Alert.alert('Error', 'Failed to initialize Working Hours');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // ---- Centralized fetcher ----
  const loadHistory = async (userMongoId, monthShort) => {
    if (!userMongoId || !monthShort) return;
    try {
      setLoading(true);
      const res = await fetchAttendanceStatus(userMongoId, monthShort);
      setWorkingHistory(res?.workingHistory || []);
    } catch (err) {
      console.error('loadHistory error', err);
      Alert.alert('Error', 'Failed to fetch working hours');
    } finally {
      setLoading(false);
    }
  };

  // Refetch when either filter changes (works for all roles)
  useEffect(() => {
    if (!month) return;
    const userToFetch = (role === 'manager' || role === 'supervisor') ? (employee || currentUserId) : currentUserId;
    if (userToFetch && isMongoId(userToFetch)) {
      loadHistory(userToFetch, month);
    }
  }, [employee, month]); // eslint-disable-line react-hooks/exhaustive-deps

  // ensure only one dropdown/open modal at a time
  useEffect(() => {
    if (openEmployee) setEmpModalVisible(false);
  }, [openEmployee]);

  useEffect(() => {
    if (openMonth) setEmpModalVisible(false);
  }, [openMonth]);

  // open custom employee modal
  const openEmployeeSelector = () => {
    setOpenMonth(false);
    setEmpSearch('');
    setEmpModalVisible(true);
  };

  const selectEmployeeFromModal = (value) => {
    setEmployee(value);
    setEmpModalVisible(false);
  };

  // open custom month modal
  const openMonthSelector = () => {
    setOpenEmployee(false);
    setMonthModalVisible(true);
  };

  const selectMonthFromModal = (value) => {
    setMonth(value);
    setMonthModalVisible(false);
  };

  // ---- UI ----
  const renderItem = ({ item, index }) => (
    <View style={styles.card}>
      <View style={styles.row}>
        <Text style={styles.label}>Date</Text>
        <Text style={styles.label}>Check In</Text>
        <Text style={styles.label}>Check Out</Text>
        <Text style={styles.label}>Hours</Text>
      </View>
      <View style={styles.row}>
        <Text style={styles.value}>{item?.date || '-'}</Text>
        {/* <Text style={styles.value}>{item?.checkInTime || '-'}</Text> */}
        <Text style={styles.value}>
  {convertUTCtoIST(item?.checkInTime || '-')}
</Text>
        {/* <Text style={styles.value}>{item?.checkOutTime || '-'}</Text> */}
         <Text style={styles.value}>
  {convertUTCtoIST(item?.checkOutTime || '-')}
</Text>
        <Text style={styles.value}>{item?.workingHours || '-'}</Text>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
      <Header title="Working Hours" onBackPress={() => navigation.goBack()} />

      <View style={styles.content}>
        {/* Filters */}
        <View style={styles.dropdownRow}>
          {(role === 'manager' || role === 'supervisor') && (
            <View style={[styles.dropdownWrapper, { marginRight: 8, zIndex: 1000 }, Platform.OS === 'android' && { elevation: 10 }]}> 
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={openEmployeeSelector}
                style={[styles.dropdown, { justifyContent: 'center' }]}
              >
                <Text style={employee ? styles.dropdownText : styles.placeholderStyle}>
                  {employeeItems.find(i => i.value === employee)?.label || 'Select Employee'}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          <View style={[styles.dropdownWrapper, { zIndex: 900 }, Platform.OS === 'android' && { elevation: 8 }]}> 
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={openMonthSelector}
              style={[styles.dropdown, { justifyContent: 'center' }]}
            >
              <Text style={month ? styles.dropdownText : styles.placeholderStyle}>
                {month || 'Select Month'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Data */}
        {loading ? (
          <ActivityIndicator size="large" color="#000" style={{ marginTop: 20 }} />
        ) : workingHistory.length ? (
          <FlatList
            data={workingHistory}
            keyExtractor={(item, idx) => (item?.date ? `${item.date}-${idx}` : String(idx))}
            renderItem={renderItem}
            contentContainerStyle={{ paddingBottom: 100 }}
          />
        ) : (
          <Text style={{ textAlign: 'center', marginTop: 30 }}>
            No data for selected filters
          </Text>
        )}
      </View>

      {/* ---------- Employee Selection Modal (custom designed) ---------- */}
      <Modal
        visible={empModalVisible}
        animationType="slide"
        onRequestClose={() => setEmpModalVisible(false)}
        presentationStyle="fullScreen"
      >
        <SafeAreaView style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setEmpModalVisible(false)} style={styles.modalBack}>
              <Text style={styles.modalBackText}>Close</Text>
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Select Employee</Text>
            <TouchableOpacity
              onPress={() => {
                setEmployee(null);
                setEmpModalVisible(false);
              }}
              style={styles.modalClear}
            >
              <Text style={styles.modalClearText}>Clear</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.modalSearchWrap}>
            <TextInput
              placeholder="Search employee..."
              value={empSearch}
              onChangeText={setEmpSearch}
              style={styles.modalSearchInput}
              returnKeyType="search"
            />
          </View>

          <FlatList
            data={filteredEmployees}
            keyExtractor={(item) => item.value}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => (
              <TouchableOpacity
                onPress={() => selectEmployeeFromModal(item.value)}
                style={[styles.modalRow, item.value === employee && styles.modalRowSelected]}
                activeOpacity={0.7}
              >
                <Text style={[styles.modalRowText, item.value === employee && { fontWeight: '700' }]}>
                  {item.label}
                </Text>
                {item.value === employee && <Text style={styles.selectedTick}>✓</Text>}
              </TouchableOpacity>
            )}
            ItemSeparatorComponent={() => <View style={styles.modalDivider} />}
            contentContainerStyle={{ paddingBottom: 40 }}
          />
        </SafeAreaView>
      </Modal>

      {/* ---------- Month Selection Modal (custom designed) ---------- */}
      <Modal
        visible={monthModalVisible}
        animationType="slide"
        onRequestClose={() => setMonthModalVisible(false)}
        presentationStyle="pageSheet"
      >
        <SafeAreaView style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setMonthModalVisible(false)} style={styles.modalBack}>
              <Text style={styles.modalBackText}>Close</Text>
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Select Month</Text>
            <TouchableOpacity
              onPress={() => {
                setMonth(null);
                setMonthModalVisible(false);
              }}
              style={styles.modalClear}
            >
              <Text style={styles.modalClearText}>Clear</Text>
            </TouchableOpacity>
          </View>

          <FlatList
            data={monthItems}
            keyExtractor={(item) => item.value}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => (
              <TouchableOpacity
                onPress={() => selectMonthFromModal(item.value)}
                style={[styles.modalRow, item.value === month && styles.modalRowSelected]}
                activeOpacity={0.7}
              >
                <Text style={[styles.modalRowText, item.value === month && { fontWeight: '700' }]}>
                  {item.label}
                </Text>
                {item.value === month && <Text style={styles.selectedTick}>✓</Text>}
              </TouchableOpacity>
            )}
            ItemSeparatorComponent={() => <View style={styles.modalDivider} />}
            contentContainerStyle={{ paddingBottom: 40 }}
          />
        </SafeAreaView>
      </Modal>

      <View style={{ marginBottom: 5 }}>
        <Footer activeTab="Attendance" onTabPress={(tab) => console.log(tab)} />
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  content: { flex: 1, paddingHorizontal: 15 },
  dropdownRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginVertical: 16,
  },
  dropdownWrapper: {
    flex: 1,
    minWidth: '48%',
    marginBottom: 10,
    gap: 10,
  },
  dropdown: {
    borderColor: '#ddd',
    borderWidth: 1,
    borderRadius: 6,
    height: 50,
    backgroundColor: '#fff',
    paddingHorizontal: 10,
  },
  dropDownContainer: {
    borderColor: '#ddd',
    borderWidth: 1,
    borderRadius: 6,
    backgroundColor: '#fff',
    marginTop: 2,
  },
  dropdownText: {
    fontSize: 14,
    color: '#222',
  },
  placeholderStyle: {
    fontSize: 14,
    color: '#888',
  },
  arrowIcon: {
    width: 16,
    height: 16,
    tintColor: '#555',
  },
  listItemContainer: {
    borderBottomColor: '#f0f0f0',
    borderBottomWidth: 1,
    minHeight: 38,
    justifyContent: 'center',
  },
  listItemLabel: {
    fontSize: 14,
    color: '#333',
  },
  card: {
    backgroundColor: '#fff',
    elevation: 2,
    borderRadius: 8,
    padding: 15,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  label: { fontWeight: '600', fontSize: 13, color: '#222' },
  value: { fontSize: 13, color: '#444' },

  /* Modal styles */
  modalContainer: {
    flex: 1,
    backgroundColor: '#fff',
  },
  modalHeader: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
    justifyContent: 'space-between',
  },
  modalBack: { padding: 8 },
  modalBackText: { color: '#007AFF', fontSize: 16 },
  modalTitle: { fontSize: 16, fontWeight: '700' },
  modalClear: { padding: 8 },
  modalClearText: { color: '#FF3B30', fontSize: 14 },

  modalSearchWrap: {
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f5f5f5',
  },
  modalSearchInput: {
    height: 40,
    borderWidth: 1,
    borderColor: '#eee',
    borderRadius: 8,
    paddingHorizontal: 10,
    fontSize: 14,
  },

  modalRow: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#fff',
  },
  modalRowSelected: {
    backgroundColor: '#f5f9ff',
  },
  modalRowText: { fontSize: 15, color: '#111' },
  selectedTick: { color: '#007AFF', fontWeight: '700' },
  modalDivider: { height: 1, backgroundColor: '#f7f7f7' },
});

export default WorkingHours;


