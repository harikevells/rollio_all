import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert, ActivityIndicator, Platform
} from 'react-native';
import DropDownPicker from 'react-native-dropdown-picker';
import RNFS from 'react-native-fs';
import RNHTMLtoPDF from 'react-native-html-to-pdf';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';

import Footer from '../components/Footer';
// 💥 UPDATED IMPORT: getOverallReport no longer takes a role argument
import { getOverallReport, getUserData, getUsersList } from '../services/api'; 

const MONTHS_FULL = [
  'January','February','March','April','May','June',
  'July','August','September','October','November','December'
];

// --- Simple ID check (Placeholder for isMongoId) ---
const isValidId = (id) => {
    return typeof id === 'string' && id.trim().length > 0;
};
// --- End Check ---


export default function OverallReportScreen() {
  // logged-in user context
  const [role, setRole] = useState(null);
  const [currentEmployeeId, setCurrentEmployeeId] = useState(null);
  const [currentName, setCurrentName] = useState('');

  // employee dropdown (for manager/supervisor). Value = employeeId for this endpoint.
  const [employee, setEmployee] = useState(null);
  const [openEmployee, setOpenEmployee] = useState(false);
  const [employeeItems, setEmployeeItems] = useState([]); // [{label: name, value: employeeId}]

  // month dropdown
  const nowMonthFull = new Date().toLocaleString('default', { month: 'long' });
  const [month, setMonth] = useState(nowMonthFull);
  const [openMonth, setOpenMonth] = useState(false);
  const [monthItems] = useState(MONTHS_FULL.map(m => ({ label: m, value: m })));

  // data + ui
  const [reportData, setReportData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [emp_Id, setEmpId] = useState(''); // for PDF header

  // helper to render values (keeps 0 visible)
  const show = (v, suffix = '') => (v === 0 || v ? `${v}${suffix}` : '-');

  // ---- Central Fetcher (updated signature)
  // 💥 UPDATED: Removed roleArg argument
  const fetchReport = async (empId, monthFull) => {
    console.log('Fetching report for:', { empId, monthFull });
    if (!empId || !monthFull) return;
    
    // 💥 UPDATED CALL: Pass only employeeId and month
    const data = await getOverallReport(empId, monthFull); 

    const keys = Object.keys(data || {}).filter(k => /^\d{4}-\d{2}$/.test(k));
    const picked = keys.length ? data[keys[0]] : null;

    setReportData(picked);
    setEmpId(empId);
  };
  
  // ---- Wrapper to handle loading and errors (updated signature)
  // 💥 UPDATED: Removed targetRole argument
  const handleFetchReport = async (targetEmp, targetMonth) => {
    setLoading(true);
    try {
        // Determine the employee ID to use 
        const empId = targetEmp || currentEmployeeId; 
            
        if (!empId) {
             console.warn("Skipping fetch: Missing Employee ID.");
             setReportData(null);
             return;
        }
        
        // 💥 UPDATED CALL: Pass only employeeId and month
        await fetchReport(empId, targetMonth); 
    } catch (e) {
        Alert.alert('Error', 'Failed to fetch overall report');
        setReportData(null);
    } finally {
        setLoading(false);
    }
  };


  // ---- 1. Initial Load Effect (Runs ONLY ONCE)
  useEffect(() => {
    (async () => {
      try {
        const userStr = await getUserData();
        const user = userStr ? JSON.parse(userStr) : {};
        const r = user?.role || 'user';
        const empId = user?.employeeId || null;
        
        // 1. Set base user states
        setRole(r);
        setCurrentEmployeeId(empId);
        setCurrentName(user?.name || '');

        if (r === 'manager' || r === 'supervisor') {
          // 2. Build employee list for dropdown
          const list = await getUsersList();
          const mapped = (list || [])
            .filter(u => !!u?.employeeId)
            .map(u => ({ label: u.name || u.employeeId, value: u.employeeId }));

          // ensure self first
          const withSelf = empId
            ? [{ label: user?.name || 'Me', value: empId }, ...mapped.filter(i => i.value !== empId)]
            : mapped;

          setEmployeeItems(withSelf);
          const defaultEmp = withSelf[0]?.value || empId || null;
          setEmployee(defaultEmp); // Set the default selected employee ID
        } 
      } catch (e) {
        console.error('Init error:', e);
        Alert.alert('Error', 'Failed to initialize overall report');
      } finally {
        // Initial loading handled by the second useEffect
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); 

  // ---- 2. Dynamic Fetch Effect (Runs on filter change or initial load completion)
  useEffect(() => {
    // Check 1: Ensure dependencies are set before attempting fetch
    if (!month || !role || !currentEmployeeId) {
        console.log('Skipping fetch: Waiting for month, role, or currentEmployeeId.');
        return;
    }

    // Determine the employee ID to use based on the logged-in user's role
    const userToFetch =
      (role === 'manager' || role === 'supervisor')
        // Manager/Supervisor: Use the selected employee ID (state `employee`), or fallback to their own ID
        ? (employee || currentEmployeeId)
        // Normal User: Always use their own ID
        : currentEmployeeId;

    // Check 2: Ensure we have a valid ID to fetch
    if (isValidId(userToFetch)) {
        console.log(`✅ useEffect triggered fetch for ID: ${userToFetch}, Month: ${month}`);
        // 💥 UPDATED CALL: Removed role argument
        handleFetchReport(userToFetch, month);
    } else {
         console.log(`Skipping fetch: ID ${userToFetch} is not valid.`);
    }

  // Dependencies: employee (for manager dropdown change) and month (for month change)
  // role and currentEmployeeId are still needed to ensure the first fetch runs only after login data is available
  }, [employee, month, role, currentEmployeeId]); 

  // Ensure only one dropdown is open at a time (fixes touch/scroll conflicts inside ScrollView)
  useEffect(() => {
    if (openMonth) setOpenEmployee(false);
  }, [openMonth]);

  useEffect(() => {
    if (openEmployee) setOpenMonth(false);
  }, [openEmployee]);
  
  // ---- PDF (unchanged)
  const handleDownloadPDF = async () => {
    if (!reportData) return;
    try {
      const htmlContent = `
        <div style="font-family: Arial, sans-serif; padding: 20px; color: #333;">
          <div style="background:#2C2C54; color:#fff; padding:16px; border-radius:8px 8px 0 0;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <h2 style="margin:0; color:#fff;">Overall Report</h2>
              <div style="background:#FAB116; padding:6px 12px; border-radius:6px; font-weight:bold;">
                ${month} ${new Date().getFullYear()}
              </div>
            </div>
            <div style="margin-top:16px; display:flex; justify-content:space-between;">
              <div>
                <p style="margin:4px 0;"><b>Name:</b> ${reportData.name || currentName}</p>
              </div>
              <div>
                <p style="margin:4px 0;"><b>Employee ID:</b> ${reportData.employeeId || emp_Id}</p>
              </div>
              <div>
                <p style="margin:4px 0;"><b>Department:</b> ${reportData.department || 'Security'}</p>
              </div>
            </div>
          </div>

          <div style="border:1px solid #eee; border-radius:8px; padding:16px; margin-top:20px;">
            <h3 style="color:#FAB116; margin-top:0;">Leave Report</h3>
            <p><b>Days Worked:</b> ${reportData.attendedDays || 0} days</p>
            <p><b>Leave:</b> ${reportData.absentDays || 0} days</p>
            <p><b>Total Hours:</b> ${reportData.totalWorkingHours || 0} hrs</p>
          </div>

          <div style="border:1px solid #eee; border-radius:8px; padding:16px; margin-top:20px;">
            <h3 style="color:#FAB116; margin-top:0;">Incident Report</h3>
            <p><b>Incident Count:</b> ${reportData.totalIncidents || 0}</p>
            <p><b>Pending Status:</b> ${reportData.pendingCount || 0}</p>
            <p><b>Completed Status:</b> ${reportData.approvedCount || 0}</p>
          </div>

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

      const file = await RNHTMLtoPDF.convert({
        html: htmlContent,
        fileName: `overall_report_${month}`,
        directory: 'Documents',
      });

      const destPath = Platform.OS === 'android'
        ? `${RNFS.DownloadDirectoryPath}/overall_report_${month}.pdf`
        : `${RNFS.DocumentDirectoryPath}/overall_report_${month}.pdf`;

      await RNFS.moveFile(file.filePath, destPath);
      Alert.alert('Success', `PDF saved to: ${destPath}`);
    } catch {
      Alert.alert('Error', 'Failed to save PDF');
    }
  };

  // ---- UI
  const stats = reportData || {};

  return (
    <View style={{ flex: 1, backgroundColor: '#fff' }}>
      {loading && !reportData ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#FAB116" />
          <Text>Loading report...</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.container}>
          {/* Filters */}
          <View style={styles.dropdownRow}>
            {(role === 'manager' || role === 'supervisor') && (
              <View style={[styles.dropdownWrapperEmployee, { marginRight: 8, zIndex: openEmployee ? 3000 : 1000 }]}>
                <Text style={styles.dropdownLabel}>
                  <Icon name="account-circle" size={14} color="#555" />{' '}
                  Employee
                </Text>
                <DropDownPicker
                  open={openEmployee}
                  value={employee}
                  items={employeeItems}
                  setOpen={(v) => { setOpenEmployee(v); if (v) setOpenMonth(false); }}
                  setValue={(cb) => {
                    const nextEmployeeId = typeof cb === 'function' ? cb(employee) : cb;
                    setEmployee(nextEmployeeId);
                    const sel = employeeItems.find(i => i.value === nextEmployeeId);
                    if (sel) {
                      setCurrentName(sel.label);
                      setEmpId(sel.value);
                    }
                  }}
                  setItems={setEmployeeItems}
                  placeholder="Select Employee"
                  style={[styles.dropdown, styles.dropdownElevated]}
                  textStyle={styles.dropdownText}
                  dropDownContainerStyle={[
                    styles.dropDownContainer,
                    { maxHeight: 320 },
                    Platform.OS === 'android' && { elevation: 6 },
                  ]}
                  // use modal for reliability inside ScrollView
                  listMode="MODAL"
                  modalProps={{ animationType: 'slide' }}
                  scrollViewProps={{ nestedScrollEnabled: true }}
                  arrowIconStyle={styles.arrowIcon}
                  placeholderStyle={styles.placeholderStyle}
                />
              </View>
            )}

            <View style={[styles.dropdownWrapperMonth, { zIndex: openMonth ? 3000 : 900 }]}>
              <Text style={styles.dropdownLabel}>
                <Icon name="calendar-month" size={14} color="#555" />{' '}
                Month
              </Text>
               <DropDownPicker
                 open={openMonth}
                 value={month}
                 items={monthItems}
                 setOpen={setOpenMonth}
                 setValue={(cb) => {
                   const nextMonth = typeof cb === 'function' ? cb(month) : cb;
                   
                   // Update state (this triggers the useEffect)
                   setMonth(nextMonth);
                 }}
                 setItems={() => {}}
                 placeholder="Select Month"
                 style={styles.dropdown}
                 textStyle={styles.dropdownText}
                 
                 dropDownContainerStyle={[
                   styles.dropDownContainer,
                   { maxHeight: 240 },
                   Platform.OS === 'android' && { elevation: 6 },
                 ]}
                 listMode="MODAL"
                 modalProps={{ animationType: 'slide' }}
                 scrollViewProps={{ nestedScrollEnabled: true }}
                 arrowIconStyle={styles.arrowIcon}
                 placeholderStyle={styles.placeholderStyle}
               />
             </View>
          </View>

          {!reportData && !loading ? (
            <View style={styles.loadingContainer}>
              <Text>No report data available for the selected filters.</Text>
            </View>
          ) : (
            <>
              {/* Leave Reports */}
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Leave Reports</Text>
                <View style={styles.columnHeaderRow}>
                  <Text style={styles.columnHeader}>Days Worked</Text>
                  <Text style={styles.columnHeader}>Leave</Text>
                  <Text style={styles.columnHeader}>Total Hours</Text>
                </View>
                <View style={styles.columnValueRow}>
                  <Text style={styles.columnValue}>{show(stats.attendedDays, ' days')}</Text>
                  <Text style={styles.columnValue}>{show(stats.absentDays, ' days')}</Text>
                  <Text style={styles.columnValue}>{stats.totalWorkingHours || '-'}</Text>
                </View>
              </View>

              {/* Incident Reports */}
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Incident Report</Text>
                <View style={styles.columnHeaderRow}>
                  <Text style={styles.columnHeader}>Incident Count</Text>
                  <Text style={styles.columnHeader}>Pending Status</Text>
                  <Text style={styles.columnHeader}>Completed Status</Text>
                </View>
                <View style={styles.columnValueRow}>
                  <Text style={styles.columnValue}>{show(stats.totalIncidents)}</Text>
                  <Text style={styles.columnValue}>{show(stats.pendingCount)}</Text>
                  <Text style={styles.columnValue}>{show(stats.approvedCount)}</Text>
                </View>
              </View>

              {/* Download */}
              <TouchableOpacity style={styles.downloadBtn} onPress={handleDownloadPDF}>
                <Icon name="download" color="#fff" size={18} />
                <Text style={styles.downloadText}>Download</Text>
              </TouchableOpacity>
            </>
          )}
        </ScrollView>
      )}

      <View style={{ marginBottom: 5 }}>
        <Footer />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 40, backgroundColor: '#fff' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center',marginTop: 30 },

  dropdownRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 40 },
  dropdownWrapper: { flex: 1 },
  dropdownWrapperEmployee: {
    flex: 1, borderColor: '#ddd', borderWidth: 1, borderRadius: 6, height: 38,
    backgroundColor: '#fff', paddingHorizontal: 10, marginRight: 8,
  },
  dropdownWrapperMonth: {
    flex: 1, borderColor: '#ddd', borderWidth: 1, borderRadius: 6, height: 38,
    backgroundColor: '#fff', paddingHorizontal: 10,
  },

  dropdown: {
    borderColor: '#ddd', borderWidth: 1, borderRadius: 6, height: 38,
    backgroundColor: '#fff', paddingHorizontal: 10,
  },
  dropDownContainer: {
    borderColor: '#ddd', borderWidth: 1, borderRadius: 6, backgroundColor: '#fff', marginTop: 2,
  },
  dropdownText: { fontSize: 14, color: '#222' },
  placeholderStyle: { fontSize: 14, color: '#888' },
  arrowIcon: { width: 16, height: 16, tintColor: '#555' },

  card: {
    backgroundColor: '#fff', padding: 16, borderRadius: 8, marginVertical: 10,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1, shadowRadius: 4, elevation: 3,
  },
  sectionTitle: { fontSize: 16, color: '#FAB116', marginBottom: 12, fontWeight: 'bold' },
  columnHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  columnValueRow: { flexDirection: 'row', justifyContent: 'space-between' },
  columnHeader: { flex: 1, fontWeight: 'bold', color: '#000', textAlign: 'left', paddingRight: 10 },
  columnValue: { flex: 1, color: '#888', textAlign: 'left' },

  downloadBtn: {
    flexDirection: 'row', backgroundColor: '#FAB116', alignItems: 'center',
    justifyContent: 'center', padding: 12, borderRadius: 6, marginTop: 20,
  },
  downloadText: { color: '#fff', marginLeft: 6, fontWeight: '600' },

  dropdownLabel: {
    fontSize: 12, color: '#555', marginBottom: 4, fontWeight: 'bold',
  },
  dropdownElevated: {
    elevation: 3, shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2, shadowRadius: 4,
  },
});