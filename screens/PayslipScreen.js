// screens/PayslipScreen.js
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Linking,
  Platform,
  Alert,
  ActivityIndicator,
} from 'react-native';
import DropDownPicker from 'react-native-dropdown-picker';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import RNFS from 'react-native-fs';
import Header from '../components/Header';
import Footer from '../components/Footer';
import { getPayslipsByYear } from '../services/api'; // <-- API helper

export default function PayslipScreen() {
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(new Date().getFullYear().toString());
  const [items, setItems] = useState(() => {
    const startYear = 1971;
    const endYear = new Date().getFullYear(); // use current year instead of hardcoded 2025
    const years = [];
    // descending so newest years appear first in the dropdown
    for (let y = endYear; y >= startYear; y--) {
      years.push({ label: `${y}`, value: `${y}` });
    }
    return years;
  });
  const [payslips, setPayslips] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchPayslips();
  }, [year]);

const fetchPayslips = async () => {
  setLoading(true);
  try {
    // With the API helper change, this will return the inner `data` object
    // e.g. { employee, year, payments, summary }
    const resData = await getPayslipsByYear(year);
    console.log('Payslip API response:', resData);

    // If no data returned
    if (!resData) {
      setPayslips([]);
      setLoading(false);
      return;
    }

    // Primary: resData.payments (array)
    // Fallbacks kept for safety
    const list = Array.isArray(resData.payments)
      ? resData.payments
      : Array.isArray(resData.data)
      ? resData.data
      : Array.isArray(resData)
      ? resData
      : [];

    setPayslips(list);
  } catch (err) {
    console.error('Failed to fetch payslips:', err);
    Alert.alert('Error', 'Unable to fetch payslips. Please try again.');
    setPayslips([]);
  } finally {
    setLoading(false);
  }
};


  const openPdfUrl = async (url) => {
    if (!url) {
      Alert.alert('No file', 'PDF URL is not available for this payslip');
      return;
    }
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      } else {
        Alert.alert('Cannot open', 'No app available to open this file.');
      }
    } catch (err) {
      console.error('openPdfUrl error:', err);
      Alert.alert('Error', 'Failed to open PDF.');
    }
  };
// screens/PayslipScreen.js (only the downloadPDF function modified)
// ... other code ...

  const downloadPDF = async (url, filename) => {
    if (!url) {
      Alert.alert('No file', 'PDF URL is not available for this payslip');
      return;
    }

    try {
      const ext = url.split('.').pop().split('?')[0] || 'pdf';
      const safeName = filename || `payslip_${Date.now()}.${ext}`;

      // --- MODIFIED PATH LOGIC ---
      let directoryPath;
      if (Platform.OS === 'android') {
        // Standard Android public Downloads folder
        directoryPath = RNFS.DownloadDirectoryPath;
      } else {
        // Standard iOS sandboxed document directory (best practice for user files)
        directoryPath = RNFS.DocumentDirectoryPath;
      }
      
      const path = `${directoryPath}/${safeName}`;

      const downloadOptions = {
        fromUrl: url,
        toFile: path,
        discretionary: true,
      };

      const ret = RNFS.downloadFile(downloadOptions);
      const result = await ret.promise;

      if (result.statusCode === 200 || result.statusCode === 201) {
        // --- MODIFIED ALERT LOGIC ---
        if (Platform.OS === 'ios') {
          Alert.alert(
            'Download Complete', 
            'File saved to the app’s documents. Opening the file now...',
            [{ text: 'OK', onPress: () => Linking.openURL(`file://${path}`) }]
          );
          // Keep the iOS automatic opening for easy access
          // Linking.openURL(`file://${path}`); // The onPress handles this now
        } else {
          // Android: User knows to look in their system's Downloads folder
          Alert.alert('Download Complete', `File saved to your Downloads folder: ${safeName}`);
        }
      } else {
        console.warn('Download returned status:', result.statusCode, result);
        Alert.alert('Download Failed', `Server returned ${result.statusCode}`);
      }
    } catch (err) {
      console.error('Download error:', err);
      // NOTE: For Android, if permissions are missing (older versions), this catch block will trigger.
      Alert.alert('Download Error', err.message || 'Failed to download file. Please check permissions.');
    }
  };

// ... rest of the component
  // const downloadPDF = async (url, filename) => {
  //   if (!url) {
  //     Alert.alert('No file', 'PDF URL is not available for this payslip');
  //     return;
  //   }

  //   try {
  //     const ext = url.split('.').pop().split('?')[0] || 'pdf';
  //     const safeName = filename || `payslip_${Date.now()}.${ext}`;
  //     const path =
  //       Platform.OS === 'android'
  //         ? `${RNFS.DownloadDirectoryPath}/${safeName}` // requires WRITE permissions on older Android versions
  //         : `${RNFS.DocumentDirectoryPath}/${safeName}`;

  //     const downloadOptions = {
  //       fromUrl: url,
  //       toFile: path,
  //       discretionary: true,
  //     };

  //     const ret = RNFS.downloadFile(downloadOptions);
  //     const result = await ret.promise;

  //     if (result.statusCode === 200 || result.statusCode === 201) {
  //       Alert.alert('Download Complete', `File saved to: ${path}`);
  //       if (Platform.OS === 'ios') {
  //         Linking.openURL(`file://${path}`);
  //       }
  //     } else {
  //       console.warn('Download returned status:', result.statusCode, result);
  //       Alert.alert('Download Failed', `Server returned ${result.statusCode}`);
  //     }
  //   } catch (err) {
  //     console.error('Download error:', err);
  //     Alert.alert('Download Error', err.message || 'Failed to download file');
  //   }
  // };

  const renderItem = ({ item, index }) => {
    // API may use month/year/amount/pdfUrl or month/year/amount/pdfUrl inside nested object
    const month = item.month || item.monthName || item.month_id || item.monthLabel || 'Unknown';
    const yearVal = item.year || item.yearValue || item.payYear || year;
    const amount = item.amount || item.net || item.total || '-';
    const pdfUrl = item.pdfUrl || item.pdf || item.url || item.fileUrl;

    const fileName = `${month}_${yearVal}.pdf`.replace(/\s+/g, '_');

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.label}>Amount</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Icon name="calendar" size={18} color="#999" />
            <Text style={styles.monthText}>{month} {yearVal}</Text>
          </View>
        </View>

        <Text style={styles.amount}>{amount}</Text>

        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <TouchableOpacity
            style={[styles.downloadBtn, { backgroundColor: '#073452', flex: 0.48 }]}
            onPress={() => openPdfUrl(pdfUrl)}
          >
            <Icon name="open-in-new" color="#fff" size={16} />
            <Text style={styles.downloadText}>Open</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.downloadBtn, { backgroundColor: '#0a7f3b', flex: 0.48 }]}
            onPress={() => downloadPDF(pdfUrl, fileName)}
          >
            <Icon name="download" color="#fff" size={16} />
            <Text style={styles.downloadText}>Download</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#fff' }}>
      <Header title="PaySlip" />

      <View style={styles.container}>
        <DropDownPicker
          open={open}
          value={year}
          items={items}
          setOpen={setOpen}
          setValue={setYear}
          setItems={setItems}
          style={styles.dropdown}
          dropDownContainerStyle={{ zIndex: 1000 }}
          placeholder="Select Year"
        />

        {loading ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator size="large" />
            <Text style={{ marginTop: 8 }}>Loading payslips...</Text>
          </View>
        ) : payslips.length === 0 ? (
          <View style={{ padding: 20, alignItems: 'center' }}>
            <Text style={{ color: '#666' }}>No payslips found for {year}.</Text>
            <Text style={{ color: '#666', marginTop: 6 }}>Try changing the year.</Text>
          </View>
        ) : (
          <FlatList
            data={payslips}
            renderItem={renderItem}
            keyExtractor={(item, idx) => `${item.id || item._id || item.month || idx}-${idx}`}
            contentContainerStyle={{ paddingBottom: 100 }}
          />
        )}
      </View>

      <Footer />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
    backgroundColor: '#f8f8f8',
  },
  dropdown: {
    marginBottom: 20,
    zIndex: 1000,
  },
  card: {
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
    marginBottom: 16,
    elevation: 3,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  label: {
    fontWeight: 'bold',
    fontSize: 15,
    color: '#333',

  },
  monthText: {
    fontSize: 13,
    marginLeft: 4,
    color: '#555',
  },
  amount: {
    fontSize: 15,
    marginVertical: 8,
    color: '#555',

  },
  downloadBtn: {
    padding: 10,
    alignItems: 'center',
    borderRadius: 8,
    flexDirection: 'row',
    justifyContent: 'center',
  },
  downloadText: {
    color: '#fff',
    marginLeft: 6,
    fontWeight: '600',
  },
});
