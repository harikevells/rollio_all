// ClockingPointListScreen.js
import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  FlatList,
  Dimensions,
  SafeAreaView,
  ActivityIndicator,
  RefreshControl,
  Modal,
  Image,
  Share,
  Alert,
  Platform,
  ScrollView,
  TextInput,
  PermissionsAndroid, 
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';

// --- DEPENDENCY IMPORTS (Assumed installed) ---
import RNHTMLtoPDF from 'react-native-html-to-pdf'; 
import RNFS from 'react-native-fs'; 
import RNShare from 'react-native-share'; 
// --- END DEPENDENCY IMPORTS ---

// Import the API function
import { getClockingPointsList } from '../services/api';
// Import the CommonHeader component
import CommonHeader from '../components/CommonHeader';

const { width, height } = Dimensions.get('window');

// Placeholder QR code URI for the modal since the API response often doesn't contain the full image data
// Keep your base64 placeholders (or replace with real images)
// const PLACEHOLDER_QR_CODE_URI =
//   'data:image/png;base64,iVBORw0KGgoAAAANSUhEUAAASwAAAEsAQAAAACnL7qHAAABh0lEQVR42u3awU3DQBBFUVjJgBHYASzABm7ABmIHt8AEjoAEToAEbgA2WpZ8G7x3G+4b3g92jU38v/v+/Tf+v29+Q4iI/4/d70/yR0xMREX+b79N32T0iIiI/9b970/1j0hERH6j79tHjIjo1bV3g6f+ERARERF0/X+3j0hERETQ7f/Bw0dERERx2//l74jo0bH1g4f+EBEREdBv//WHiIiIiIjd/r+dPyIiojc/u4c+EhER0d/v33+AiIiIgO/fP4GIiIiI0O//2/kjoiIiIjq9+/yRERER0e3/w8dHREREr/b3f6AiIiIg+vX/f/ojIiKi2//7c3/XHyIiIvY+f3YBERH7+b9H73f4R0RERLd/yF/yR4RERHc3/Q8fERERt/v/+3zciIiIaPZ//3/ciIiI+tP//f4REREREd3vL7sPIiIivn9uD30iIiIio/v+3y9xREREdPv/R/siIiKi2//v7+SPiIiI2O3/f92HiIiI7t/f7h83+v/5Xy8dPiKie3v//p/qH0g/y6J95sFPAAAAAElFTkSuQmCC';

const ROLLIO_LOGO_BASE64 = 'http://34.229.179.156:3000/static/media/logoIcon.0111915c13ee875108b4.png';

const generatePdfContent = (data) => {
  return `
<!DOCTYPE html>
  <html>
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <style>
        @page {
          size: A4;
          margin: 0;
        }

        html, body {
          width: 210mm;
          height: 297mm;
          margin: 0;
          padding: 0;
          background: #ffffff;
          -webkit-print-color-adjust: exact;
          font-family: 'Inter', Arial, sans-serif;
        }

        .page {
          position: relative;
          width: 210mm;
          height: 297mm;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: flex-start;
          overflow: hidden;
        }

        /* --- TOP HEADER --- */
        .top-curve {
          width: 100%;
          height: 30mm;
          background: #373652;
          border-bottom-left-radius: 40mm;
          border-bottom-right-radius: 40mm;
        }

        /* --- LOGO SECTION --- */
        .logo {
          width: 38mm;
          height: 38mm;
          margin-top: 10mm;
          object-fit: contain;
        }

        .brand-name {
          font-size: 9mm;
          font-weight: 700;
          color: #373652;
          margin-top: 2mm;
        }

        /* --- DIVIDER --- */
        .divider {
          width: 160mm;
          height: 0.4mm;
          background: #ccc;
          margin-top: 6mm;
        }

        /* --- QR CODE --- */
        .qr-code {
          width: 70mm;
          height: 70mm;
          margin-top: 8mm;
        }

        .qr-title {
          font-size: 8mm;
          font-weight: 700;
          color: #373652;
          margin-top: 5mm;
        }

        /* --- POINT & SITE CARD --- */
        .info-card {
          display: flex;
          justify-content: space-between;
          align-items: center;
          background: #f7f7f7;
          width: 160mm;
          border-radius: 6mm;
          padding: 8mm 10mm;
          margin-top: 8mm;
        }

        .info-col {
          width: 100%;
          text-align: center;
        }

       

        .label {
          font-size: 4mm;
          color: #555;
          font-weight: 600;
        }

        .value {
          font-size: 5mm;
          color: #1d2433;
          font-weight: 700;
          margin-top: 2mm;
        }

        /* --- META BOX --- */
        .meta-box {
          display: flex;
          justify-content: space-between;
          align-items: center;
          background: #ffffff;
          border-radius: 4mm;
          border: 0.3mm solid #e8e8e8;
          box-shadow: 0 0 10px rgba(0,0,0,0.05);
          width: 160mm;
          margin-top: 10mm;
          padding: 5mm 8mm;
        }

        .meta-item {
          text-align: center;
          flex: 1;
        }

        .meta-item:not(:last-child) {
          border-right: 0.3mm solid #e0e0e0;
        }

        .meta-label {
          font-size: 3.5mm;
          color: #38a24a;
          font-weight: 700;
        }

        .meta-value {
          margin-top: 1mm;
          font-size: 4.5mm;
          font-weight: 700;
          color: #1d2433;
        }

        /* --- FOOTER TEXT --- */
        .footer-text {
          position: absolute;
          bottom: 20mm;
          font-size: 3.5mm;
          color: #a0a0a0;
          text-align: center;
        }

        /* --- ORANGE BOTTOM BAR --- */
        .bottom-bar {
          position: absolute;
          bottom: 0;
          width: 100%;
          height: 18mm;
          margin :0;
          background: #f09d2f;
          border-top-left-radius: 40mm;
          border-top-right-radius: 40mm;
        }

      </style>
    </head>

    <body>
      <div class="page">
        <div class="top-curve"></div>

        <img src="${ROLLIO_LOGO_BASE64}" alt="Rollio Logo" class="logo" />
       
        <div class="divider"></div>

        <img src="${data.qrCode}" alt="QR Code" class="qr-code" />
        <div class="qr-title">${data.pointName || 'Clocking 1'}</div>

        <div class="info-card">
          <div class="info-col">
            <div class="label">Site</div>
            <div class="value">${data.siteName || 'Penang court 2'}</div>
          </div>
        </div>

        <div class="meta-box">
          <div class="meta-item">
            <div class="meta-label">Latitude</div>
            <div class="meta-value">${data.latitude ?? '-'}</div>
          </div>
          <div class="meta-item">
            <div class="meta-label">Longitude</div>
            <div class="meta-value">${data.longitude ?? '-'}</div>
          </div>
          <div class="meta-item">
            <div class="meta-label">Distance</div>
            <div class="meta-value">${data.distance ?? '-'}</div>
          </div>
        </div>

        <div class="footer-text">Powered by Rollio Management</div>

        <div class="bottom-bar"></div>
      </div>
    </body>
  </html>`;
};



const ClockingPointListScreen = () => {
  const navigation = useNavigation();

  const [points, setPoints] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [searchText, setSearchText] = useState('');

  const [qrModalVisible, setQrModalVisible] = useState(false);
  const [qrModalData, setQrModalData] = useState(null);

  /**
   * Dynamically fetch clocking points from the API.
   */
  const fetchClockingPoints = useCallback(async () => {
    try {
      setLoading(true);
      
      // ✅ Using the actual API call
      const list = await getClockingPointsList(); 

      // Assuming API returns an array of objects like:
      // { _id, clockingId, pointName, siteName, latitude, longitude, geofencingDistance, qrCode }
      setPoints(list);
      
    } catch (err) {
      console.error('fetchClockingPoints error', err);
      Alert.alert('Error', 'Unable to fetch clocking points.');
      setPoints([]); // Clear list on error
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchClockingPoints();
  }, [fetchClockingPoints]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchClockingPoints();
  }, [fetchClockingPoints]);

  const openQrModal = (point) => {
    // Attempt to map API data to modal required fields
    setQrModalData({
      pointName: point.pointName || 'N/A',
      siteName: point.siteName || 'N/A',
      clockingId: point.clockingId || point._id,
      // Use the geofencing details for the coordinates and distance
      latitude: point.latitude || point.geofencingLatitude || '—', 
      longitude: point.longitude || point.geofencingLongitude || '—',
      distance: point.geofencingDistance || '300', // Defaulting to 300 if distance field is missing
      // API might return a URL/base64 in a 'qrCode' field, otherwise use placeholder
      qrCode: point.qrCode || PLACEHOLDER_QR_CODE_URI, 
    });
    setQrModalVisible(true);
  };

  const closeQrModal = () => {
    setQrModalVisible(false);
    setQrModalData(null);
  };

  // --- Share Logic ---
  const onShare = async () => {
    if (!qrModalData?.qrCode) {
      Alert.alert('No QR', 'No QR image available to share.');
      return;
    }
    try {
      await Share.share({
        title: `${qrModalData.pointName} - QR`,
        message: `${qrModalData.siteName} - ${qrModalData.pointName}`,
        url: qrModalData.qrCode, 
      });
    } catch (err) {
      console.warn('share error', err);
      // Don't show alert if user cancelled the share
      if (!err.message.includes('User did not share')) {
        Alert.alert('Share Failed', 'Unable to share QR code.');
      }
    }
  };

  /**
   * CORRECTED onDownload: Generates PDF and shares the file path
   */
/**
   * CORRECTED onDownload: Generates PDF and shares the file path
   * * FIX: The onDownload function's original purpose was to generate and then share the file.
   * To make it a 'Download Only' function, remove the RNShare.open call.
   */
 /**
   * REVISED onDownload: Generates PDF in a temporary location and uses RNShare to make it accessible 
   * (which allows user to save/share).
   */
/**
   * REVISED onDownload: Generates PDF as Base64 and writes it directly to the 
   * public Downloads/Documents directory (No Sharing).
   */
  const onDownload = async () => {
    if (!qrModalData) {
      Alert.alert('No Data', 'QR modal data is missing.');
      return;
    }

    try {
      // 1. Permissions Check (Android < 13 only)
      if (Platform.OS === 'android' && Platform.Version < 33) {
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE,
          {
            title: 'Storage Permission Required',
            message: 'App needs access to your storage to save the PDF.',
            buttonPositive: 'OK',
          }
        );
        if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
          Alert.alert('Permission Denied', 'Cannot save PDF without storage permission.');
          return;
        }
      }

      const html = generatePdfContent(qrModalData);
      
      const safeBaseName = `${qrModalData.siteName}_${qrModalData.pointName}_QR`.replace(/[^a-zA-Z0-9_-]/g, '_');
      const finalFileName = `${safeBaseName}.pdf`;

      // 2. Configure PDF generation to output BASE64 data
      const pdfOptions = {
        html,
        fileName: safeBaseName,
        directory: RNFS.TemporaryDirectoryPath, // Generate in temp first
        base64: true, // IMPORTANT: Get base64 output
      };

      const file = await RNHTMLtoPDF.convert(pdfOptions);

      if (!file || !file.base64) {
        Alert.alert('PDF Failed', 'Could not generate PDF data.');
        return;
      }
      
      // 3. Define the final public save path
      const saveDirectory = Platform.OS === 'android' 
                          ? RNFS.DownloadDirectoryPath  // Android Downloads folder
                          : RNFS.DocumentDirectoryPath; // iOS Files/Documents
                          
      const finalFilePath = `${saveDirectory}/${finalFileName}`;
      
      // 4. Write the Base64 data directly to the public path
      await RNFS.writeFile(finalFilePath, file.base64, 'base64');

      // 5. Check if the file exists and is not empty
      const fileExists = await RNFS.exists(finalFilePath);
      if (!fileExists || (await RNFS.stat(finalFilePath)).size === 0) {
        Alert.alert('Error', 'File was saved, but verification failed.');
        return;
      }
      
      // 6. Success Alert
      const location = Platform.OS === 'android' ? 'Downloads folder' : 'Files App';
      Alert.alert(
        'Success', 
        `PDF saved successfully to your ${location} as "${finalFileName}"`
      );
      
    } catch (err) {
      console.error('Download Failed:', err);
      Alert.alert(
        'Download Failed', 
        `Could not save PDF: ${err.message || 'Unknown error'}`
      );
    }
  };
   const onShareUpdate = async () => {
    if (!qrModalData) {
      Alert.alert('No Data', 'QR modal data is missing.');
      return;
    }

    try {
      // 1. Permissions Check (Android < 13)
      if (Platform.OS === 'android' && Platform.Version < 33) {
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE,
          {
            title: 'Storage Permission Required',
            message: 'App needs access to your storage to save the PDF.',
            buttonPositive: 'OK',
          }
        );
        if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
          Alert.alert('Permission Denied', 'Cannot save PDF without storage permission.');
          return;
        }
      }

      const html = generatePdfContent(qrModalData);
      
      // Create a safe file name
      const safeBaseName = `${qrModalData.siteName}_${qrModalData.pointName}_QR`.replace(/[^a-zA-Z0-9_-]/g, '_');
      const finalFileName = `${safeBaseName}.pdf`;

      // 2. Configure PDF generation with explicit file path
      const pdfOptions = {
        html,
        fileName: safeBaseName,
        directory: Platform.OS === 'android' ? RNFS.DownloadDirectoryPath : RNFS.DocumentDirectoryPath,
        base64: false,
      };

      console.log('Generating PDF with options:', pdfOptions);

      // 3. Generate PDF
      const file = await RNHTMLtoPDF.convert(pdfOptions);

      if (!file || !file.filePath) {
        Alert.alert('PDF Failed', 'File path was not returned after generation.');
        return;
      }

      let absolutePath = file.filePath;
      console.log('Generated PDF path:', absolutePath);

      // 4. Ensure the file path ends with .pdf and file exists
      if (!absolutePath.endsWith('.pdf')) {
        const correctedPath = `${absolutePath}.pdf`;
        
        // Check if original file exists and rename it
        if (await RNFS.exists(absolutePath)) {
          await RNFS.moveFile(absolutePath, correctedPath);
          absolutePath = correctedPath;
          console.log('Renamed PDF to:', absolutePath);
        } else {
          // If original doesn't exist, check if corrected path exists
          if (await RNFS.exists(correctedPath)) {
            absolutePath = correctedPath;
          } else {
            Alert.alert('Error', 'PDF file not found after generation.');
            return;
          }
        }
      }

      // 5. Verify file exists before sharing
      const fileExists = await RNFS.exists(absolutePath);
      if (!fileExists) {
        Alert.alert('Error', 'PDF file does not exist at the generated path.');
        return;
      }

      // 6. Get file stats to verify it's not empty
      const fileStats = await RNFS.stat(absolutePath);
      if (fileStats.size === 0) {
        Alert.alert('Error', 'Generated PDF file is empty.');
        return;
      }

      console.log('File exists with size:', fileStats.size);

      // 7. Create proper file URI for sharing
      let fileUri;
      if (Platform.OS === 'android') {
        // For Android, use file:// URI
        fileUri = `file://${absolutePath}`;
        
        // Alternative approach for Android 10+ - use content URI
        try {
          // Try using RNFS's copyFile method to get a content URI
          const tempDir = RNFS.TemporaryDirectoryPath;
          const tempFilePath = `${tempDir}/${finalFileName}`;
          await RNFS.copyFile(absolutePath, tempFilePath);
          fileUri = `file://${tempFilePath}`;
        } catch (copyError) {
          console.warn('Failed to copy file for content URI, using direct path:', copyError);
          fileUri = `file://${absolutePath}`;
        }
      } else {
        // For iOS, use direct path
        fileUri = absolutePath;
      }

      console.log('Sharing file URI:', fileUri);

      // 8. Share the file
      const shareOptions = {
        url: fileUri,
        type: 'application/pdf',
        filename: finalFileName,
        subject: `QR Code - ${qrModalData.pointName}`,
        message: `QR Code for ${qrModalData.pointName} at ${qrModalData.siteName}`,
      };

      await RNShare.open(shareOptions);
      
      Alert.alert('Success', `PDF has been generated and saved.`);
      
    } catch (err) {
      console.error('PDF Generation/Share Error:', err);
      
      // More specific error messages
      if (err.message.includes('null object reference') || err.message.includes('getScheme')) {
        Alert.alert(
          'Sharing Error', 
          'File URI is invalid. This might be a device-specific issue. The PDF was likely generated but cannot be shared directly.'
        );
      } else if (err.message.includes('User did not share')) {
        // User cancelled the share, no need to show error
        console.log('User cancelled share');
      } else {
        Alert.alert(
          'Download Failed', 
          `Could not generate or share PDF: ${err.message || 'Unknown error'}`
        );
      }
    }
  };

  /**
   * Alternative approach using base64 for problematic devices
   */
// You can switch the download button to this function if the main onDownload fails persistently.
const onDownloadAlternative = async () => {
    // ... (Error checks) ...
    try {
      const html = generatePdfContent(qrModalData);
      const safeBaseName = `${qrModalData.siteName}_${qrModalData.pointName}_QR`.replace(/[^a-zA-Z0-9_-]/g, '_');
      const finalFileName = `${safeBaseName}.pdf`;

      // 1. Generate PDF as base64
      const pdfOptions = {
        html,
        fileName: safeBaseName,
        directory: RNFS.TemporaryDirectoryPath, // <--- Use temp
        base64: true, // <--- Key difference
      };

      const file = await RNHTMLtoPDF.convert(pdfOptions);

      if (!file || !file.base64) {
        Alert.alert('PDF Failed', 'Could not generate PDF data.');
        return;
      }

      // 2. Save base64 to file in the temporary directory
      const filePath = `${RNFS.TemporaryDirectoryPath}/${finalFileName}`;
      await RNFS.writeFile(filePath, file.base64, 'base64');
      
      // 3. Share the file using the local path
      const fileUri = Platform.OS === 'android' ? `file://${encodeURI(filePath)}` : filePath; // <--- Use encodeURI here too
      
      await RNShare.open({
        url: fileUri,
        type: 'application/pdf',
        filename: finalFileName,
      });

      Alert.alert('Success', 'PDF has been generated and shared.');

    } catch (err) {
      console.error('Alternative PDF Share Error:', err);
      Alert.alert('Error', `Failed to share PDF: ${err.message}`);
    }
  };

  // Render single clocking point card
  const renderPoint = ({ item }) => {
    return (
      <View style={styles.pointCard}>
        {/* Clocking ID */}
        <Text style={styles.pointId}>{item.clockingId || item._id || 'CLOCKING_—'}</Text>
        
        {/* Actions */}
        <View style={styles.cardActions}>
            <TouchableOpacity style={styles.iconBtn} onPress={() => openQrModal(item)}>
                <Ionicons name="eye-outline" size={20} color="#666" />
            </TouchableOpacity>
            <TouchableOpacity 
              style={styles.iconBtn} 
              onPress={() => navigation.navigate('AddClocking', {
                pointId: item._id, // Pass the point ID for edit mode
                pointName: item.pointName,
                selectedSite: { 
                  siteId: item.siteId, 
                  siteName: item.siteName 
                },
                latitude: item.latitude,
                longitude: item.longitude,
                radius: item.geofencingDistance,
              })}
            >
              <Ionicons name="create-outline" size={20} color="#666" />
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconBtn} onPress={() => Alert.alert('Delete', `Delete point ${item.pointName}`)}>
                <Ionicons name="trash-outline" size={20} color="#D9534F" />
            </TouchableOpacity>
        </View>

        <View style={styles.divider} />
        
        {/* Details Row 1 (Site & Point) */}
        <View style={styles.detailRow}>
          <View style={styles.detailItem}>
            <Text style={styles.detailLabel}>Site</Text>
            <Text style={styles.detailValue}>{item.siteName || '—'}</Text>
          </View>
          <View style={styles.detailItem}>
            <Text style={styles.detailLabel}>Point</Text>
            <Text style={styles.detailValue}>{item.pointName || '—'}</Text>
          </View>
        </View>

        {/* Details Row 2 (Coords & Radius) */}
        <View style={styles.detailRow}>
          <View style={styles.detailItem}>
            <Text style={styles.detailLabel}>Latitude</Text>
            <Text style={styles.detailValue}>{item.latitude || item.geofencingLatitude || '—'}</Text>
          </View>
          <View style={styles.detailItem}>
            <Text style={styles.detailLabel}>Longitude</Text>
            <Text style={styles.detailValue}>{item.longitude || item.geofencingLongitude || '—'}</Text>
          </View>
          <View style={styles.detailItem}>
            <Text style={styles.detailLabel}>Radius</Text>
            <Text style={styles.detailValue}>{item.geofencingDistance || '—'}</Text>
          </View>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.fullScreen}>
      {/* Common Header Integration */}
      <CommonHeader title="Clocking point" />

      <View style={styles.contentContainer}>
        {/* Search and Add New Row */}
        <View style={styles.searchContainer}>
          <TextInput
            style={styles.searchInput}
            placeholder="Search by Site or Point Name"
            placeholderTextColor="#888"
            value={searchText}
            onChangeText={setSearchText}
          />
          <TouchableOpacity 
            style={styles.addBtn} 
            onPress={() => navigation.navigate('AddClocking')}
          >
            <Ionicons name="add" size={16} color="#000" />
            <Text style={styles.addBtnText}>Add New</Text>
          </TouchableOpacity>
        </View>
        
        {/* Conditional rendering for initial loading */}
        {loading && !refreshing ? (
             <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                <ActivityIndicator size="large" color="#1D2448" />
                <Text style={{ marginTop: 12 }}>Loading clocking points...</Text>
            </View>
        ) : (
            <FlatList
                data={points}
                keyExtractor={(it) => it._id?.toString() || Math.random().toString()}
                renderItem={renderPoint}
                contentContainerStyle={{ paddingBottom: 20 }}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
                ListEmptyComponent={
                    <View style={{ alignItems: 'center', marginTop: 40 }}>
                        <Text style={{ color: '#888' }}>No clocking points available.</Text>
                    </View>
                }
            />
        )}
      </View>

      {/* QR Modal */}
      <Modal visible={qrModalVisible} animationType="fade" transparent onRequestClose={closeQrModal}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalBox}>
            <ScrollView contentContainerStyle={{ padding: 18 }} nestedScrollEnabled>
              
              <TouchableOpacity onPress={closeQrModal} style={styles.modalCloseIcon}>
                <Ionicons name="close" size={24} color="#333" />
              </TouchableOpacity>

              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Point name : {qrModalData?.pointName}</Text>
              </View>

              {/* QR Code Section */}
              {qrModalData?.qrCode ? (
                <View style={{ alignItems: 'center', marginVertical: 12 }}>
                  <Text style={styles.qrLabel}>QR Code</Text> 
                  <Image
                    source={{ uri: qrModalData.qrCode }}
                    style={styles.qrImage}
                  />
                  <Text style={styles.siteNameQRLabel}>Site Name - {qrModalData.siteName}</Text>
                  <Text style={styles.qrSubLabel}>{qrModalData.pointName}</Text>
                </View>
              ) : (
                <View style={{ alignItems: 'center', paddingVertical: 20 }}>
                  <Text>No QR available</Text>
                </View>
              )}

              {/* Coordinates and Distance Box */}
              <View style={styles.metaRow}>
                <View style={styles.metaCol(false)}>
                  <Text style={styles.metaLabel}>Latitude</Text>
                  <Text style={styles.metaValue}>{qrModalData?.latitude ?? '-'}</Text>
                </View>
                <View style={styles.metaCol(false)}>
                  <Text style={styles.metaLabel}>Longitute</Text>
                  <Text style={styles.metaValue}>{qrModalData?.longitude ?? '-'}</Text>
                </View>
                <View style={styles.metaCol(true)}>
                  <Text style={styles.metaLabel}>Distance</Text>
                  <Text style={styles.metaValue}>{qrModalData?.distance ?? '-'}</Text>
                </View>
              </View>

              {/* Actions */}
              <View style={styles.modalActionsRow}>
                <TouchableOpacity style={styles.downloadBtn} onPress={onDownload}>
                  <Ionicons name="download-outline" size={18} color="#fff" />
                  <Text style={styles.downloadBtnText}> Download</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.shareBtn} onPress={onShareUpdate}>
                  <Ionicons name="share-social-outline" size={18} color="#2A3750" />
                  <Text style={styles.shareBtnText}> Share</Text>
                </TouchableOpacity>
              </View>

              {/* Alternative download button (hidden but can be enabled if needed) */}
              {/* <TouchableOpacity style={[styles.downloadBtn, { marginTop: 10 }]} onPress={onDownloadAlternative}>
                <Ionicons name="download-outline" size={18} color="#fff" />
                <Text style={styles.downloadBtnText}> Download (Alternative)</Text>
              </TouchableOpacity> */}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

export default ClockingPointListScreen;

const styles = StyleSheet.create({
  // Adjusted for CommonHeader
  fullScreen: { 
      flex: 1, 
      // backgroundColor: '#073452', // Match header background 
  },
  contentContainer: {
    flex: 1,
    backgroundColor: '#fff',
    paddingHorizontal: width * 0.04,
    paddingTop: 15,
  },
  
  // Search Bar and Add New
  searchContainer: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    justifyContent: 'space-between', 
    marginBottom: 20,
    paddingHorizontal: 0,
  },
  searchInput: {
    flex: 1,
    height: 45,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ccc',
    paddingHorizontal: 15,
    marginRight: 10,
    fontSize: 14,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#000',
  },
  addBtnText: {
    color: '#000',
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 4,
  },

  // Clocking Point Card
  pointCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 15,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E6E6E6',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  pointId: {
    fontSize: 14,
    fontWeight: '800',
    color: '#333',
    marginBottom: 8,
  },
  cardActions: {
    position: 'absolute',
    top: 15,
    right: 15,
    flexDirection: 'row',
  },
  iconBtn: {
    marginLeft: 10,
  },
  divider: { height: 1, backgroundColor: '#F0F0F0', marginBottom: 10 },
  
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  detailItem: {
    flex: 1,
    marginRight: 10,
  },
  detailLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#888',
    marginBottom: 4,
  },
  detailValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1D2448',
  },

  // QR Modal
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modalBox: { 
    width: width * 0.92, 
    backgroundColor: '#fff', 
    borderRadius: 18, 
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 8, 
  },
  modalCloseIcon: {
    position: 'absolute',
    top: 10,
    right: 10,
    zIndex: 10,
    padding: 8,
    backgroundColor: 'rgba(255,255,255,0.7)',
    borderRadius: 15,
  },
  modalHeader: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    justifyContent: 'center',
    marginBottom: 10,
    marginTop: 10,
  },
  modalTitle: { 
    fontSize: 18, 
    fontWeight: '800', 
    color: '#222',
  },

  qrLabel: { 
    fontSize: 14, 
    fontWeight: '700', 
    color: '#333',
    marginBottom: 8,
  },
  qrImage: {
    width: 200, 
    height: 200, 
    resizeMode: 'contain', 
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#eee',
  },
  siteNameQRLabel: { 
    marginTop: 8, 
    color: '#444',
    fontSize: 14,
    fontWeight: '700',
  },
  qrSubLabel: {
    color: '#888',
    fontSize: 12,
    marginTop: 2,
  },

  // Meta Row for Coords/Distance
  metaRow: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#EFEFEF',
    backgroundColor: '#fff',
    marginTop: 15,
  },
  metaCol: (last) => ({ 
    flex: 1, 
    alignItems: 'center',
    borderRightWidth: last ? 0 : 1,
    borderRightColor: '#EFEFEF',
  }),
  metaLabel: { 
    color: '#198754', 
    fontWeight: '700',
    fontSize: 12,
  },
  metaValue: { 
    marginTop: 6, 
    color: '#1D2433', 
    fontWeight: '700',
    fontSize: 14,
  },
  
  // Modal Actions
  modalActionsRow: { 
    flexDirection: 'row', 
    marginTop: 30, 
    justifyContent: 'space-between',
  },
  downloadBtn: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    backgroundColor: '#2A3750', 
    paddingHorizontal: 25, 
    paddingVertical: 12, 
    borderRadius: 8, 
    flex: 1,
    justifyContent: 'center',
    marginRight: 8,
  },
  downloadBtnText: { 
    color: '#fff', 
    fontWeight: '800',
    fontSize: 15,
  },
  shareBtn: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    backgroundColor: '#fff',
    borderWidth: 1, 
    borderColor: '#2A3750', 
    paddingHorizontal: 25, 
    paddingVertical: 12, 
    borderRadius: 8,
    flex: 1,
    justifyContent: 'center',
    marginLeft: 8,
  },
  shareBtnText: { 
    color: '#2A3750', 
    fontWeight: '700', 
    marginLeft: 6,
    fontSize: 15,
  },
});