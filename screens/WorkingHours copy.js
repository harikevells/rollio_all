import React, { use, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, Alert, FlatList } from 'react-native';
import Header from '../components/Header';
import Footer from '../components/Footer';
import DropDownPicker from 'react-native-dropdown-picker';
import { fetchAttendanceStatus,getUserData } from '../services/api'; // <- should support employee/month params
import AsyncStorage from '@react-native-async-storage/async-storage';


const WorkingHours = ({ navigation }) => {
  const [employee, setEmployee] = useState(null);
  const [openEmployee, setOpenEmployee] = useState(false);
  const [employeeItems, setEmployeeItems] = useState([]);

  const [month, setMonth] = useState(null);
  const [openMonth, setOpenMonth] = useState(false);
  const [monthItems, setMonthItems] = useState([]);

  const [workingHistory, setWorkingHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [role, setRole] = useState(null);

  const allMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const extractMonth = (dateStr) => {
    const parts = dateStr.split(' ');
    return parts[1]; // e.g. "June"
  };

  // ✅ Load employees + months on mount
  const initData = async () => {
    try {
      setLoading(true);
      const attendance = await fetchAttendanceStatus(); // adjust API if separate endpoint exists
console.log("attendance",attendance)
      // Employees list
      const employees = attendance?.employees || [{ name: 'john' }, { name: 'alex' }];
      setEmployeeItems(employees.map(emp => ({ label: emp.name, value: emp.name })));
      if (!employee && employees.length > 0) {
        setEmployee(employees[0].name);
      }

      // Months list
      const monthOptions = allMonths.map(m => ({ label: m, value: m }));
      setMonthItems(monthOptions);
      if (!month) {
        const currentMonth = new Date().toLocaleString('en-US', { month: 'short' });
        setMonth(currentMonth);
      }
    } catch (err) {
      console.error('Failed to init data:', err);
      Alert.alert('Error', 'Failed to load employees/months');
    } finally {
      setLoading(false);
    }
  };

  // ✅ Fetch working history when employee/month changes
  const loadHistory = async () => {
    if (!employee || !month) return;
    try {
      setLoading(true);

      // If your API supports filtering: fetchAttendanceStatus(employee, month)
      const attendance = await fetchAttendanceStatus(employee, month);

      let history = attendance?.workingHistory || [];

      // If API doesn’t support filtering, do it locally
      history = history.filter(item =>
        extractMonth(item.date) === month 
        // &&item.employee === employee
      );

      setWorkingHistory(history);
    } catch (err) {
      console.error('Failed to load history:', err);
      Alert.alert('Error', 'Failed to fetch working hours');
    } finally {
      setLoading(false);
    }
  };
  


  useEffect(() => {
    initData();
    // getUserData();
  }, []);

  useEffect(() => { 
const fetchRole = async () => {
      try {
        const userData = await getUserData();
        const user = JSON.parse(userData);
        setRole(user?.role);
        console.log("role",user?.role)
      } catch (err) {
        console.error('Failed to fetch user data:', err);
      }
    };
fetchRole();
  }, []);


  useEffect(() => {
    loadHistory();
  }, [employee, month]);

  const renderItem = ({ item }) => (
    <View style={styles.card}>
      <View style={styles.row}>
        <Text style={styles.label}>Date</Text>
        <Text style={styles.label}>Check In</Text>
        <Text style={styles.label}>Check Out</Text>
        <Text style={styles.label}>Hours</Text>
      </View>
      <View style={styles.row}>
        <Text style={styles.value}>{item.date}</Text>
        <Text style={styles.value}>{item.checkInTime || '-'}</Text>
        <Text style={styles.value}>{item.checkOutTime || '-'}</Text>
        <Text style={styles.value}>{item.workingHours || '-'}</Text>
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: '#fff' }}>
      <Header title="Working Hours" onBackPress={() => navigation.goBack()} />

      <View style={styles.content}>
        {/* Dropdown Row */}
      <View style={styles.dropdownRow}>
  {(role =='manager' ||role =='supervisor')? <View style={[styles.dropdownWrapper, { marginRight: 8 }]}>
   <DropDownPicker
  open={openEmployee}
  value={employee}
  items={employeeItems}
  setOpen={setOpenEmployee}
  setValue={setEmployee}
  setItems={setEmployeeItems}
  placeholder="Select Employee"
  style={styles.dropdown}
  textStyle={styles.dropdownText}
  dropDownContainerStyle={styles.dropDownContainer}
  arrowIconStyle={styles.arrowIcon}
  placeholderStyle={styles.placeholderStyle}
  listItemContainerStyle={styles.listItemContainer}
  listItemLabelStyle={styles.listItemLabel}
/>
  </View>:<></>}

  
    <View style={styles.dropdownWrapper}>
   <DropDownPicker
  open={openMonth}
  value={month}
  items={monthItems}
  setOpen={setOpenMonth}
  setValue={setMonth}
  setItems={setMonthItems}
  placeholder="Select Month"
  style={styles.dropdown}
  textStyle={styles.dropdownText}
  dropDownContainerStyle={[styles.dropDownContainer, { zIndex: 1000 }]}
  arrowIconStyle={styles.arrowIcon}
  placeholderStyle={styles.placeholderStyle}
  listItemContainerStyle={styles.listItemContainer}
  listItemLabelStyle={styles.listItemLabel}
/>
    </View>

</View>

        {loading ? (
          <ActivityIndicator size="large" color="#000" style={{ marginTop: 20 }} />
        ) : workingHistory.length > 0 ? (
          <FlatList
            data={workingHistory}
            keyExtractor={(item, index) => index.toString()}
            renderItem={renderItem}
            contentContainerStyle={{ paddingBottom: 100 }}
          />
        ) : (
          <Text style={{ textAlign: 'center', marginTop: 30 }}>
            No data for selected filters
          </Text>
        )}
      </View>
      <View style={{ marginBottom: 5 }}> 

      <Footer activeTab="Attendance" onTabPress={(tab) => console.log(tab)} />

    </View>
    </View>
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
    height: 38,              // 🔥 compact height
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
    tintColor: '#555',       // 🔥 make arrow gray
  },
  listItemContainer: {
    borderBottomColor: '#f0f0f0',
    borderBottomWidth: 1,
    minHeight: 38,           // 🔥 same compact size for list
    justifyContent: 'center',
  },
  listItemLabel: {
    fontSize: 14,
    color: '#333',
  },
  // dropDownContainer: {
  //   borderColor: '#e5e5e5',
  //   borderWidth: 1,
  //   borderRadius: 8,
  //   marginTop: 4,
  //   backgroundColor: '#fff',
  //   elevation: 2, // shadow for Android
  //   shadowColor: '#000',
  //   shadowOpacity: 0.1,
  //   shadowRadius: 4,
  //   shadowOffset: { width: 0, height: 2 },
  // },
  // dropdownText: {
  //   fontSize: 14,
  //   color: '#333',
  // },
  // placeholderStyle: {
  //   color: '#999',
  //   fontSize: 14,
  // },
  // arrowIcon: {
  //   tintColor: '#555',
  //   width: 18,
  //   height: 18,
  // },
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
});

export default WorkingHours;
