import React, { useState, useEffect, use } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert, ActivityIndicator
} from 'react-native';
import DropDownPicker from 'react-native-dropdown-picker';
import RNFS from 'react-native-fs';
import RNHTMLtoPDF from 'react-native-html-to-pdf';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import Footer from '../components/Footer';
import { getOverallReport, getUserData, getUsersList } from '../services/api';  // ✅ Added getUsersList

export default function OverallReportScreen() {
  const [employee, setEmployee] = useState(null);
  const [openEmployee, setOpenEmployee] = useState(false);
  const [employeeItems, setEmployeeItems] = useState([]);
  const [emp_Id, setEmpId] = useState('');

const currentMonth = new Date().toLocaleString('default', { month: 'long' });
const [month, setMonth] = useState(currentMonth);
const [name, setName] = useState('');
  const [openMonth, setOpenMonth] = useState(false);
  const [monthItems, setMonthItems] = useState([
    { label: 'January', value: 'January' },
    { label: 'February', value: 'February' },
    { label: 'March', value: 'March' },
    { label: 'April', value: 'April' },
    { label: 'May', value: 'May' },
    { label: 'June', value: 'June' },
    { label: 'July', value: 'July' },
    { label: 'August', value: 'August' },
    { label: 'September', value: 'September' },
    { label: 'October', value: 'October' },
    { label: 'November', value: 'November' },
    { label: 'December', value: 'December' }
  ]);

  const [reportData, setReportData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [role, setRole] = useState(null);

  // ✅ Get logged-in user role
  useEffect(() => {
    const fetchRole = async () => {
      try {
        const userData = await getUserData();
        const user = JSON.parse(userData);
        setRole(user?.role);
      } catch (err) {
        console.error('Failed to fetch user data:', err);
      }
    };
    fetchRole();
  }, []);

//   useEffect(() => {
//   const fetchData = async () => {
//     if (!employee || !month) return; // wait until both selected

//     setLoading(true);
//     try {
//       const empIdToFetch =
//         role === "user"
//           ? user?.employeeId
//           : employeeItems.find((e) => e.value === employee)?.id || employee;

//       const data = await getOverallReport(empIdToFetch, role);

//       // API returns { "2025-09": {...} } so pick first key
//       const firstKey = Object.keys(data)[0];
//       setReportData(data[firstKey]);
//     } catch (err) {
//       Alert.alert("Error", "Failed to fetch overall report");
//     } finally {
//       setLoading(false);
//     }
//   };

//   fetchData();
// }, [employee, role, month]);


  // ✅ Fetch employees if role is admin
  useEffect(() => {
    const loadEmployees = async () => {
      try {
        const employees = await getUsersList();
        const mapped = employees.map(emp => ({
          label: emp.name,
          value: emp._id, // use id for uniqueness
          id:emp.employeeId
        }));
        setEmployeeItems(mapped);

        if (!employee && mapped.length > 0) {
          setEmployee(mapped[0].value);
        }
      } catch (err) {
        console.error('Failed to load employees:', err);
      }
    };

    if (role === 'user') {
      loadEmployees();
    }
  }, [role]);

  // ✅ Fetch report whenever employee or month changes
  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
            const userData = await getUserData();
        const user = JSON.parse(userData);
        // setRole(user?.role);
        console.log('Fetching report for:', user?.employeeId, month, user?.role );
        const data = await getOverallReport(user?.employeeId,user?.role);
        const firstKey = Object.keys(data)[0];
        setReportData(data[firstKey]);
        setName(user?.name);
        setEmpId(user?.employeeId);
        // setEmail(user?.email);
        // console.log('Report data:', data);
        // setReportData(data);
      } catch (error) {
        Alert.alert('Error', 'Failed to fetch overall report');
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

const handleDownloadPDF = async () => {
  if (!reportData) return;
  

  try {
    const htmlContent = `
      <div style="font-family: Arial, sans-serif; padding: 20px; color: #333;">
        
        <!-- Header -->
        <div style="background:#2C2C54; color:#fff; padding:16px; border-radius:8px 8px 0 0;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <h2 style="margin:0; color:#fff;">Overall Report</h2>
            <div style="background:#FAB116; padding:6px 12px; border-radius:6px; font-weight:bold;">
              ${month} 2025
            </div>
          </div>

          <!-- Employee Info -->
          <div style="margin-top:16px; display:flex; justify-content:space-between;">
            <div>
              <p style="margin:4px 0;"><b>Name:</b> ${reportData.name || name}</p>
             <!-- <p style="margin:4px 0;"><b>Contact:</b> ${reportData.contact || 'N/A'}</p> -->
            </div>
            <div>
              <p style="margin:4px 0;"><b>Employee ID:</b> ${reportData.employeeId || emp_Id}</p>
            <!--   <p style="margin:4px 0;"><b>Email:</b> ${reportData.email || 'N/A'}</p> -->
            </div>
            <div>
              <p style="margin:4px 0;"><b>Department:</b> ${reportData.department || 'Security'}</p>
            </div>
          </div>
        </div>

        <!-- Leave Report -->
        <div style="border:1px solid #eee; border-radius:8px; padding:16px; margin-top:20px;">
          <h3 style="color:#FAB116; margin-top:0;">Leave Report</h3>
          <p><b>Days Worked:</b> ${reportData.attendedDays || 0} days</p>
          <p><b>Leave:</b> ${reportData.absentDays || 0} days</p>
          <p><b>Total Hours:</b> ${reportData.totalWorkingHours || 0} hrs</p>
        </div>

        <!-- Payment Report -->
        <div style="border:1px solid #eee; border-radius:8px; padding:16px; margin-top:20px;">
          <h3 style="color:#FAB116; margin-top:0;">Payment Report</h3>
          <p><b>Net Salary:</b> ${reportData.netSalary || 'N/A'}</p>
          <p><b>Gross Salary:</b> ${reportData.grossSalary || 'N/A'}</p>
          <p><b>Allowance:</b> ${reportData.allowance || 'N/A'}</p>
          <p><b>PF Wages:</b> ${reportData.pfWages || 'N/A'}</p>
        </div>

        <!-- Incident Report -->
        <div style="border:1px solid #eee; border-radius:8px; padding:16px; margin-top:20px;">
          <h3 style="color:#FAB116; margin-top:0;">Incident Report</h3>
          <p><b>Incident Count:</b> ${reportData.totalIncidents || 0}</p>
          <p><b>Pending Status:</b> ${reportData.pendingCount || 0}</p>
          <p><b>Completed Status:</b> ${reportData.approvedCount || 0}</p>
        </div>

        <!-- Summary -->
        <h3 style="color:#FAB116; margin-top:30px;">Summary</h3>
        <div style="display:flex; justify-content:space-between; margin-top:16px;">
          <div style="flex:1; margin:0 6px; background:#FAB116; color:#2C2C54; padding:16px; border-radius:8px; text-align:center;">
            <b>Total Leave Taken</b>
            <p style="margin-top:6px;">${reportData.absentDays || 0} days</p>
          </div>
          <div style="flex:1; margin:0 6px; background:#FAB116; color:#2C2C54; padding:16px; border-radius:8px; text-align:center;">
            <b>Total Salary Processed</b>
            <p style="margin-top:6px;">${reportData.totalSalary || 'N/A'}</p>
          </div>
          <div style="flex:1; margin:0 6px; background:#FAB116; color:#2C2C54; padding:16px; border-radius:8px; text-align:center;">
            <b>Total Incidents Reported</b>
            <p style="margin-top:6px;">${reportData.totalIncidents || 0}</p>
          </div>
        </div>
      </div>
    `;

    const options = {
      html: htmlContent,
      fileName: `overall_report_${month}`,
      directory: 'Documents',
    };

    const file = await RNHTMLtoPDF.convert(options);
   const destPath = Platform.OS === 'android'
  ? `${RNFS.DownloadDirectoryPath}/overall_report_${month}.pdf`
  : `${RNFS.DocumentDirectoryPath}/overall_report_${month}.pdf`;

    await RNFS.moveFile(file.filePath, destPath);
    Alert.alert('Success', `PDF saved to: ${destPath}`);
  } catch (error) {
    Alert.alert('Error', 'Failed to save PDF');
  }
};




  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#FAB116" />
        <Text>Loading report...</Text>
      </View>
    );
  }

  if (!reportData) {
    return (
      // <View style={styles.loadingContainer}>
        <View style={{ flex: 1, backgroundColor: '#fff' }}>
      <ScrollView contentContainerStyle={styles.container}>
        
        {/* Dropdown Row */}
        <View style={styles.dropdownRow}>
          {role === 'manager' && (
            <View style={[styles.dropdownWrapper, { marginRight: 8 }]}>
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
              listMode="SCROLLVIEW"

                dropDownContainerStyle={styles.dropDownContainer}
                arrowIconStyle={styles.arrowIcon}
                placeholderStyle={styles.placeholderStyle}
       onChangeValue={async (selectedEmployee) => {
  setEmployee(selectedEmployee);

  // Find the employee object by value
  const selectedObj = employeeItems.find(item => item.value === selectedEmployee);
  const employeeId = selectedObj ? selectedObj.id : null;

  console.log('Selected Employee:', selectedEmployee, employeeId, employeeItems, 'Role:', role);

  setLoading(true);
  try {
    const data = await getOverallReport(employeeId, role, month); // Pass employeeId here
      const firstKey = Object.keys(data)[0];
        setReportData(data[firstKey]);
        setName(selectedObj ? selectedObj.label : '');
        setEmpId(selectedObj ? selectedObj.id : '');
    // setReportData(data);
  } catch (error) {
    Alert.alert('Error', 'Failed to fetch overall report');
  } finally {
    setLoading(false);
  }
  }}
              />
            </View>
          )}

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
              listMode="SCROLLVIEW"
              dropDownContainerStyle={[styles.dropDownContainer, { zIndex: 1000 }]}
              arrowIconStyle={styles.arrowIcon}
              placeholderStyle={styles.placeholderStyle}
              onChangeValue={async (selectedMonth) => {
    setMonth(selectedMonth);
    setLoading(true);
    try {
      // Get employeeId for API
      const selectedObj = employeeItems.find(item => item.value === employee);
      const employeeId = selectedObj ? selectedObj.id : employee;
      console.log('Selected Month:', selectedMonth, 'EmployeeId:', employeeId, 'Role:', role);
      const data = await getOverallReport(employeeId, role, selectedMonth);
      const firstKey = Object.keys(data)[0];
      setReportData(data[firstKey]);
      setName(selectedObj ? selectedObj.label : '');
      setEmpId(selectedObj ? selectedObj.id : '');
    } catch (error) {
      Alert.alert('Error', 'Failed to fetch overall report');
    } finally {
      setLoading(false);
    }
  }}
            />
          </View>
        </View>

       <View style={styles.loadingContainer}>
        <Text>No report data available</Text>
      </View>

        {/* Download Button */}
        {/* <TouchableOpacity style={styles.downloadBtn} onPress={handleDownloadPDF}>
          <Icon name="download" color="#fff" size={18} />
          <Text style={styles.downloadText}>Download</Text>
        </TouchableOpacity> */}
      </ScrollView>
            <View style={{ marginBottom: 5 }}> 
      
      <Footer />
    </View>
    </View>
      // </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#fff' }}>
      <ScrollView contentContainerStyle={styles.container}>
        
        {/* Dropdown Row */}
        <View style={styles.dropdownRow}>
          {role === 'manager' && (
            <View style={[styles.dropdownWrapper, { marginRight: 8 }]}>
              <DropDownPicker
                open={openEmployee}
                value={employee}
                items={employeeItems}
                setOpen={setOpenEmployee}
                setValue={setEmployee}
                setItems={setEmployeeItems}
                placeholder="Select Employee"
                listMode="SCROLLVIEW"
                style={styles.dropdown}
                textStyle={styles.dropdownText}
                dropDownContainerStyle={styles.dropDownContainer}
                arrowIconStyle={styles.arrowIcon}
                placeholderStyle={styles.placeholderStyle}
       onChangeValue={async (selectedEmployee) => {
  setEmployee(selectedEmployee);

  // Find the employee object by value
  const selectedObj = employeeItems.find(item => item.value === selectedEmployee);
  const employeeId = selectedObj ? selectedObj.id : null;

  console.log('Selected Employee:', selectedEmployee, employeeId, employeeItems, 'Role:', role);

  setLoading(true);
  try {
    const data = await getOverallReport(employeeId, role, month); // Pass employeeId here
      const firstKey = Object.keys(data)[0];
        setReportData(data[firstKey]);
        setName(selectedObj ? selectedObj.label : '');
        setEmpId(selectedObj ? selectedObj.id : '');
    // setReportData(data);
  } catch (error) {
    Alert.alert('Error', 'Failed to fetch overall report');
  } finally {
    setLoading(false);
  }
  }}
              />
            </View>
          )}

          <View style={styles.dropdownWrapper}>
            <DropDownPicker
              open={openMonth}
              value={month}
              items={monthItems}
              setOpen={setOpenMonth}
              setValue={setMonth}
              setItems={setMonthItems}
              placeholder="Select Month"
              listMode="SCROLLVIEW"
              style={styles.dropdown}
              textStyle={styles.dropdownText}
              dropDownContainerStyle={[styles.dropDownContainer, { zIndex: 1000 }]}
              arrowIconStyle={styles.arrowIcon}
              placeholderStyle={styles.placeholderStyle}
                onChangeValue={async (selectedMonth) => {
    setMonth(selectedMonth);
    setLoading(true);
    try {
      // Get employeeId for API
      const selectedObj = employeeItems.find(item => item.value === employee);
      const employeeId = selectedObj ? selectedObj.id : employee;
      const data = await getOverallReport(employeeId, role, selectedMonth);
      const firstKey = Object.keys(data)[0];
      setReportData(data[firstKey]);
      setName(selectedObj ? selectedObj.label : '');
      setEmpId(selectedObj ? selectedObj.id : '');
    } catch (error) {
      Alert.alert('Error', 'Failed to fetch overall report');
    } finally {
      setLoading(false);
    }
  }}
            />
          </View>
        </View>

        {/* Leave Reports */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Leave Reports</Text>
          <View style={styles.columnHeaderRow}>
            <Text style={styles.columnHeader}>Days Worked </Text>
            <Text style={styles.columnHeader}>Leave </Text>
            <Text style={styles.columnHeader}>Total Hours </Text>
          </View>
          <View style={styles.columnValueRow}>
            <Text style={styles.columnValue}>{reportData.attendedDays} days</Text>
            <Text style={styles.columnValue}>{reportData.absentDays} days</Text>
            <Text style={styles.columnValue}>{reportData.totalWorkingHours}</Text>
          </View>
        </View>

        {/* Incident Reports */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Incident Report</Text>
          <View style={styles.columnHeaderRow}>
            <Text style={styles.columnHeader}>Incident Count </Text>
            <Text style={styles.columnHeader}>Pending Status </Text>
            <Text style={styles.columnHeader}>Completed Status </Text>
          </View>
          <View style={styles.columnValueRow}>
            <Text style={styles.columnValue}>{reportData.totalIncidents}</Text>
            <Text style={styles.columnValue}>{reportData.pendingCount}</Text>
            <Text style={styles.columnValue}>{reportData.approvedCount}</Text>
          </View>
        </View>

        {/* Download Button */}
        <TouchableOpacity style={styles.downloadBtn} onPress={handleDownloadPDF}>
          <Icon name="download" color="#fff" size={18} />
          <Text style={styles.downloadText}>Download</Text>
        </TouchableOpacity>
      </ScrollView>
      <View style={{ marginBottom: 5 }}> 
      <Footer />
    </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    paddingBottom: 40,
    backgroundColor: '#fff',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dropdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  dropdownWrapper: {
    flex: 1,
  },
  dropdown: {
    borderColor: '#ddd',
    borderWidth: 1,
    borderRadius: 6,
    height: 38,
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
  card: {
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 8,
    marginVertical: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  sectionTitle: {
    fontSize: 16,
    color: '#FAB116',
    marginBottom: 12,
    fontWeight: 'bold',
  },
  columnHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  columnValueRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  columnHeader: {
    flex: 1,
    fontWeight: 'bold',
    color: '#000',
    textAlign: 'left',
    paddingRight: 10,
  },
  columnValue: {
    flex: 1,
    color: '#888',
    textAlign: 'left',
  },
  downloadBtn: {
    flexDirection: 'row',
    backgroundColor: '#FAB116',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    borderRadius: 6,
    marginTop: 20,
  },
  downloadText: {
    color: '#fff',
    marginLeft: 6,
    fontWeight: '600',
  },
});
