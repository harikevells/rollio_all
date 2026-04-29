import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  ActivityIndicator,
  TextInput,
  Platform,
} from 'react-native';
import { Calendar } from 'react-native-calendars';
import DropDownPicker from 'react-native-dropdown-picker';
import { launchImageLibrary } from 'react-native-image-picker';
import Header from '../components/Header';
import Footer from '../components/Footer';
import { applyLeave } from '../services/api';

const LeaveScreen = () => {
  const [leaveTypeOpen, setLeaveTypeOpen] = useState(false);
  const [leaveTypeValue, setLeaveTypeValue] = useState('Casual');
  const [leaveTypes, setLeaveTypes] = useState([
    { label: 'Sick Leave', value: 'Sick' },
    { label: 'Casual Leave', value: 'Casual' },
    { label: 'Paid Leave', value: 'Paid' },
  ]);

  const [fromDate, setFromDate] = useState(null);
  const [toDate, setToDate] = useState(null);
  const [leaveMode, setLeaveMode] = useState('full');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);
  const [mcFile, setMcFile] = useState(null);

  const today = new Date().toISOString().split('T')[0];

  const onDateSelect = (day) => {
    const date = day.dateString;
    if (date < today) return;

    if (!fromDate || (fromDate && toDate)) {
      setFromDate(date);
      setToDate(null);
    } else if (new Date(date) < new Date(fromDate)) {
      setFromDate(date);
      setToDate(null);
    } else {
      setToDate(date);
    }
  };

  const getMarkedDates = () => {
    if (!fromDate) return {};

    const marked = {};
    const start = new Date(fromDate);
    const end = toDate ? new Date(toDate) : start;
    let current = new Date(start);

    while (current <= end) {
      const dateStr = current.toISOString().split('T')[0];
      marked[dateStr] = {
        color: dateStr === fromDate || dateStr === toDate ? '#073452' : '#ffb38d',
        textColor: '#fff',
        startingDay: dateStr === fromDate,
        endingDay: dateStr === toDate,
      };
      current.setDate(current.getDate() + 1);
    }

    return marked;
  };

  // File picker using react-native-image-picker
  const handleFilePick = () => {
    const options = {
      mediaType: 'mixed',
      includeBase64: false,
      maxWidth: 0,
      maxHeight: 0,
      quality: 1,
      selectionLimit: 1,
    };

    launchImageLibrary(options, (response) => {
      if (response.didCancel) {
        console.log('User cancelled file picker');
      } else if (response.error) {
        console.log('File picker error:', response.error);
        Alert.alert('Error', 'Failed to select file');
      } else if (response.assets && response.assets[0]) {
        const file = response.assets[0];
        
        // Check file size (10MB limit)
        if (file.fileSize > 10 * 1024 * 1024) {
          Alert.alert('File too large', 'Please select a file smaller than 10MB');
          return;
        }

        setMcFile({
          name: file.fileName || `file_${Date.now()}`,
          type: file.type,
          size: file.fileSize,
          uri: file.uri,
        });
        
        Alert.alert('File Selected', `File: ${file.fileName || 'Unknown'}`);
      }
    });
  };

  const handleRemoveFile = () => {
    setMcFile(null);
  };

  const handleSubmit = async () => {
    if (!leaveTypeValue || !fromDate || !reason) {
      Alert.alert('Missing Info', 'Please fill in all leave details.');
      return;
    }

    if (leaveTypeValue === 'Sick' && !mcFile) {
      Alert.alert(
        'Medical Certificate Recommended',
        'For sick leave, uploading a medical certificate is recommended. Do you want to proceed without it?',
        [
          { text: 'Upload MC', style: 'cancel' },
          { text: 'Proceed', onPress: submitLeaveRequest }
        ]
      );
      return;
    }

    await submitLeaveRequest();
  };

  const submitLeaveRequest = async () => {
    const leaveData = {
      leaveType: leaveTypeValue,
      fromDate,
      toDate: toDate || fromDate,
      dayType: leaveMode === 'half' ? 'Half' : 'Full',
      reason,
      mc: mcFile || null,
    };

    try {
      setLoading(true);
      
      // If using FormData for file upload
      if (mcFile) {
        const formData = new FormData();
        formData.append('leaveType', leaveTypeValue);
        formData.append('fromDate', fromDate);
        formData.append('toDate', toDate || fromDate);
        formData.append('dayType', leaveMode === 'half' ? 'Half' : 'Full');
        formData.append('reason', reason);
        formData.append('mc', {
          uri: mcFile.uri,
          type: mcFile.type,
          name: mcFile.name,
        });
        
        // Use formData with your API
        // const res = await applyLeave(formData);
      }
      
      const res = await applyLeave(leaveData);
      setLoading(false);
      Alert.alert('Success', res.message || 'Leave request submitted.');
      
      // Reset form
      setFromDate(null);
      setToDate(null);
      setReason('');
      setMcFile(null);
      
    } catch (error) {
      setLoading(false);
      console.error('Leave apply error:', error);
      Alert.alert('Error', 'Failed to submit leave request.');
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#fff' }}>
      <Header title="Leave" />
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.label}>Leave Type</Text>

        <DropDownPicker
          open={leaveTypeOpen}
          value={leaveTypeValue}
          items={leaveTypes}
          setOpen={setLeaveTypeOpen}
          setValue={setLeaveTypeValue}
          setItems={setLeaveTypes}
          placeholder="Select Leave Type"
          style={styles.dropdown}
          dropDownContainerStyle={{ backgroundColor: '#fafafa' }}
          zIndex={1000}
        />

        <Text style={styles.label}>Select Date Range</Text>
        <View style={styles.calendarContainer}>
          <Calendar
            minDate={today}
            onDayPress={onDateSelect}
            markingType={'period'}
            markedDates={getMarkedDates()}
            theme={{
              arrowColor: '#073452',
              todayTextColor: '#000',
              textDayFontWeight: '500',
              textMonthFontWeight: '700',
            }}
          />
        </View>

        <Text style={styles.label}>Leave Duration</Text>
        <View style={styles.buttonRow}>
          <TouchableOpacity
            style={[styles.toggleBtn, leaveMode === 'full' && styles.activeBtn]}
            onPress={() => setLeaveMode('full')}
          >
            <Text style={[styles.toggleText, leaveMode === 'full' && styles.activeText]}>
              Full Day
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.toggleBtn, leaveMode === 'half' && styles.activeBtn]}
            onPress={() => setLeaveMode('half')}
          >
            <Text style={[styles.toggleText, leaveMode === 'half' && styles.activeText]}>
              Half Day
            </Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.label}>Medical Certificate (Optional)</Text>
        <View style={styles.fileUploadContainer}>
          {!mcFile ? (
            <TouchableOpacity style={styles.uploadBtn} onPress={handleFilePick}>
              <Text style={styles.uploadBtnText}>Choose File</Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.fileInfoContainer}>
              <View style={styles.fileDetails}>
                <Text style={styles.fileName} numberOfLines={1}>
                  {mcFile.name}
                </Text>
                <Text style={styles.fileSize}>
                  {(mcFile.size / 1024 / 1024).toFixed(2)} MB
                </Text>
              </View>
              <TouchableOpacity style={styles.removeBtn} onPress={handleRemoveFile}>
                <Text style={styles.removeBtnText}>×</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        <Text style={styles.fileHint}>
          Supported formats: PDF, DOC, DOCX, JPG, PNG, etc. (Max 10MB)
        </Text>

        <Text style={styles.label}>Reason</Text>
        <TextInput
          style={styles.input}
          value={reason}
          onChangeText={setReason}
          placeholder="Enter reason for leave"
          multiline
          numberOfLines={4}
        />

        <TouchableOpacity style={styles.submitBtn} onPress={handleSubmit} disabled={loading}>
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.submitText}>Submit Request</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
      <View style={{ marginBottom: 5 }}> 
        <Footer />
      </View>
    </View>
  );
};

// Styles remain the same as previous implementation
const styles = StyleSheet.create({
  container: {
    padding: 16,
    paddingBottom: 100,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 10,
    color: '#073452',
  },
  dropdown: {
    marginBottom: 20,
    borderColor: '#ddd',
    zIndex: 1000,
  },
  calendarContainer: {
    backgroundColor: '#fff',
    borderRadius: 10,
    marginBottom: 20,
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 20,
  },
  toggleBtn: {
    flex: 0.45,
    padding: 12,
    borderWidth: 1,
    borderColor: '#073452',
    borderRadius: 8,
    alignItems: 'center',
  },
  activeBtn: {
    backgroundColor: '#073452',
  },
  toggleText: {
    color: '#073452',
    fontWeight: '600',
  },
  activeText: {
    color: '#fff',
  },
  fileUploadContainer: {
    marginBottom: 10,
  },
  uploadBtn: {
    backgroundColor: '#f8f9fa',
    padding: 15,
    borderWidth: 1,
    borderColor: '#ddd',
    borderStyle: 'dashed',
    borderRadius: 8,
    alignItems: 'center',
  },
  uploadBtnText: {
    color: '#073452',
    fontWeight: '600',
  },
  fileInfoContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8f9fa',
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ddd',
  },
  fileDetails: {
    flex: 1,
  },
  fileName: {
    fontSize: 14,
    fontWeight: '500',
    color: '#073452',
    marginBottom: 4,
  },
  fileSize: {
    fontSize: 12,
    color: '#666',
  },
  removeBtn: {
    padding: 8,
  },
  removeBtnText: {
    fontSize: 20,
    color: '#ff3b30',
    fontWeight: 'bold',
  },
  fileHint: {
    fontSize: 12,
    color: '#666',
    marginBottom: 20,
    fontStyle: 'italic',
  },
  input: {
    borderWidth: 1,
    borderColor: '#ccc',
    padding: 12,
    borderRadius: 8,
    marginBottom: 20,
    textAlignVertical: 'top',
    minHeight: 100,
     color: '#333',
  },
  submitBtn: {
    backgroundColor: '#073452',
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
  },
  submitText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});

export default LeaveScreen;