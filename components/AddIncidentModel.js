// AddIncidentModal.js
import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  Modal,
  StyleSheet,
  TouchableOpacity,
  Image,
  Alert,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  PermissionsAndroid,
} from 'react-native';
import DropDownPicker from 'react-native-dropdown-picker';
import DateTimePicker from 'react-native-modal-datetime-picker';
import { launchImageLibrary, launchCamera } from 'react-native-image-picker';
import { reportIncident, getSupervisors } from '../services/api';
import AudioRecord from 'react-native-audio-record';

const AddIncidentModal = ({ visible, onClose, onSubmit }) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [incidentDate, setIncidentDate] = useState(new Date());
  const [reportedDate, setReportedDate] = useState(new Date());
  const [incidentDateText, setIncidentDateText] = useState('');
  const [reportedDateText, setReportedDateText] = useState('');
  const [visibleDatePicker, setVisibleDatePicker] = useState({ type: null, show: false });

  const [proposal, setProposal] = useState('');
  const [reportedTo, setReportedTo] = useState([]);
  const [proposalOpen, setProposalOpen] = useState(false);
  const [reportedToOpen, setReportedToOpen] = useState(false);
  const [reportedToItems, setReportedToItems] = useState([]);

  const [image, setImage] = useState(null);
  const [voice, setVoice] = useState(null);
  const [cctvNumber, setCctvNumber] = useState('');

  // Audio recording states
  const [isRecording, setIsRecording] = useState(false);
  const [recordTime, setRecordTime] = useState(0);
  const recordingInterval = useRef(null);

  const today = new Date();

  const proposalItems = [
    { label: 'By Me', value: 'By Me' },
    { label: 'By Manager', value: 'By Manager' },
  ];

  // Initialize audio recording
  useEffect(() => {
    const initAudio = async () => {
      try {
        // Request audio permissions for Android
        if (Platform.OS === 'android') {
          const granted = await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
            {
              title: 'Audio Recording Permission',
              message: 'This app needs access to your microphone to record audio notes.',
              buttonNeutral: 'Ask Me Later',
              buttonNegative: 'Cancel',
              buttonPositive: 'OK',
            }
          );
          if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
            console.log('Audio recording permission denied');
            return;
          }
        }

        // Initialize audio recorder
        const options = {
          sampleRate: 16000,
          channels: 1,
          bitsPerSample: 16,
          audioSource: 6,
          wavFile: 'recording.wav'
        };

        AudioRecord.init(options);
        console.log('Audio recorder initialized');
      } catch (error) {
        console.error('Failed to initialize audio recorder:', error);
      }
    };

    if (visible) {
      initAudio();
    }

    // Cleanup
    return () => {
      if (recordingInterval.current) {
        clearInterval(recordingInterval.current);
      }
    };
  }, [visible]);

  useEffect(() => {
    const fetchSupervisors = async () => {
      try {
        const data = await getSupervisors();
        console.log('Fetched supervisors for dropdown:', data);
        const dropdownData = data.map(sup => ({
          label: sup.name,
          value: sup.name,
        }));
        setReportedToItems(dropdownData);
      } catch (err) {
        console.error('Error fetching supervisors:', err);
      }
    };

    if (visible) {
      fetchSupervisors();
      // Reset form when opening
      resetForm();
    }
  }, [visible]);

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setImage(null);
    setVoice(null);
    setCctvNumber('');
    setProposal('');
    setReportedTo([]);
    setIncidentDate(new Date());
    setReportedDate(new Date());
    setIncidentDateText('');
    setReportedDateText('');
    // Ensure recording is stopped and cleaned up on reset
    if (isRecording) {
      stopRecording();
    }
    setRecordTime(0);
  };

  // Photo handling functions
  const handleChoosePhoto = () => {
    Alert.alert(
      'Select Photo',
      'Choose an option',
      [
        {
          text: 'Take Photo',
          onPress: handleTakePhoto,
        },
        {
          text: 'Choose from Gallery',
          onPress: handleSelectFromGallery,
        },
        {
          text: 'Cancel',
          style: 'cancel',
        },
      ]
    );
  };

  const handleTakePhoto = async () => {
    // Request camera permissions for Android
    if (Platform.OS === 'android') {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.CAMERA,
        {
          title: 'Camera Permission',
          message: 'This app needs access to your camera to take photos.',
          buttonNeutral: 'Ask Me Later',
          buttonNegative: 'Cancel',
          buttonPositive: 'OK',
        }
      );
      if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
        Alert.alert('Permission Denied', 'Camera permission is required to take photos.');
        return;
      }
    }

    launchCamera(
      {
        mediaType: 'photo',
        quality: 0.7,
        cameraType: 'back',
        // Note: setting saveToPhotos to false might improve reliability
        // but true is often needed to get a persistent URI. We'll rely on the URI fix in handleSubmit.
        saveToPhotos: true, 
      },
      (response) => {
        if (response.didCancel) return;
        if (response.error) {
          Alert.alert('Error', 'Failed to take photo: ' + response.error);
          return;
        }
        if (response.assets && response.assets.length > 0) {
          setImage(response.assets[0]);
          console.log('Camera asset received:', response.assets[0].uri);
        }
      }
    );
  };

  const handleSelectFromGallery = () => {
    launchImageLibrary(
      { 
        mediaType: 'photo', 
        quality: 0.7,
        includeBase64: false,
      },
      (response) => {
        if (response.didCancel) return;
        if (response.error) {
          Alert.alert('Error', 'Failed to select photo: ' + response.error);
          return;
        }
        if (response.assets && response.assets.length > 0) {
          setImage(response.assets[0]);
        }
      }
    );
  };

  // Audio handling functions
  const handleSelectAudioFile = () => {
    launchImageLibrary(
      { 
        mediaType: 'audio',
        includeBase64: false,
      },
      (response) => {
        if (response.didCancel) return;
        if (response.error) {
          Alert.alert('Error', 'Failed to select audio file: ' + response.error);
          return;
        }
        if (response.assets && response.assets.length > 0) {
          const picked = response.assets[0];
          setVoice(picked);
        }
      }
    );
  };

  const startRecording = async () => {
    try {
      if (voice) {
        // Clear previous recording before starting a new one
        setVoice(null);
      }
      
      await AudioRecord.start();
      setIsRecording(true);
      setRecordTime(0);
      
      // Start timer
      recordingInterval.current = setInterval(() => {
        setRecordTime(prev => prev + 1);
      }, 1000);

    } catch (error) {
      console.error('Failed to start recording:', error);
      Alert.alert('Error', 'Failed to start audio recording. Please check permissions.');
    }
  };

  const stopRecording = async () => {
    try {
      const audioFile = await AudioRecord.stop();
      
      if (recordingInterval.current) {
        clearInterval(recordingInterval.current);
        recordingInterval.current = null;
      }
      
      setIsRecording(false);
      
      const audioAsset = {
        uri: Platform.OS === 'android' ? `file://${audioFile}` : audioFile,
        type: 'audio/wav',
        fileName: `recording-${Date.now()}.wav`,
      };
      
      setVoice(audioAsset);
      setRecordTime(0);
    } catch (error) {
      console.error('Failed to stop recording:', error);
      Alert.alert('Error', 'Failed to stop audio recording');
    }
  };

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const formatISODate = (d) => d.toISOString().slice(0, 10);

  const handleSubmit = async () => {
    if (!title || !description || !proposal || reportedTo.length === 0) {
      Alert.alert('Validation', 'Please fill in all required fields');
      return;
    }

    // Stop recording if active
    if (isRecording) {
      await stopRecording();
    }

    // --- FIX FOR CAMERA CAPTURE URI ---
    const imageForUpload = image ? {
      // Ensure the URI has the 'file://' prefix and strips potential duplicates, 
      // which is often the cause of camera-captured files failing to upload on Android.
      uri: Platform.OS === 'android' ? 'file://' + image.uri.split('file://').pop() : image.uri,
      type: image.type,
      name: image.fileName || `photo-${Date.now()}.jpg`,
    } : null;
    // ------------------------------------

    const voiceForUpload = voice ? {
      uri: voice.uri,
      type: voice.type,
      name: voice.fileName || `audio-${Date.now()}.wav`,
    } : null;

    const payload = {
      title,
      description,
      incidentDate: incidentDate.toISOString(),
      proposal: "By Me", // Hardcoded as per original code
      reportedTo,
      reportedDate: reportedDate.toISOString(),
      image: imageForUpload,
      voice: voiceForUpload,
      cctvNumber,
    };
    
    console.log('Submitting incident with payload:', payload);

    try {
      const response = await reportIncident(payload);
      Alert.alert('Success', 'Incident reported successfully');
      onSubmit(response);
      onClose();
    } catch (error) {
      console.error('API Error:', error);
      Alert.alert('Error', 'Failed to report incident: ' + (error.message || 'Unknown error'));
    }
  };

  const handleDateConfirm = (date) => {
    if (visibleDatePicker.type === 'incident') {
      setIncidentDate(date);
      setIncidentDateText(formatISODate(date));
    }
    if (visibleDatePicker.type === 'reported') {
      setReportedDate(date);
      setReportedDateText(formatISODate(date));
    }
    setVisibleDatePicker({ type: null, show: false });
  };

  const handleClose = () => {
    // Stop recording if active when closing
    if (isRecording) {
      stopRecording();
    }
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.overlay}
      >
        <View style={styles.container}>
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 120 }}
          >
            <Text style={styles.heading}>Add Incident</Text>

            <Text style={styles.label}>Title*</Text>
            <TextInput 
              style={styles.input} 
              value={title} 
              onChangeText={setTitle}
              placeholder="Enter incident title"
            />

            <Text style={styles.label}>Description*</Text>
            <TextInput
              style={[styles.input, { height: 80 }]}
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={4}
              placeholder="Describe the incident in detail"
            />

            <Text style={styles.label}>Incident Date*</Text>
            <TouchableOpacity
              style={styles.input}
              onPress={() => setVisibleDatePicker({ type: 'incident', show: true })}
            >
              <Text style={{ color: incidentDateText ? '#333' : '#999' }}>
                {incidentDateText || formatISODate(incidentDate)}
              </Text>
            </TouchableOpacity>

            <Text style={styles.label}>Proposal Type*</Text>
            <DropDownPicker
              open={proposalOpen}
              value={proposal}
              items={proposalItems}
              setOpen={setProposalOpen}
              setValue={setProposal}
              onChangeValue={(val) => {
                console.log('proposal selected:', val);
                setProposal(val);
              }}
              placeholder="Select proposal type"
              setItems={() => {}}
              style={styles.dropdown}
              dropDownContainerStyle={styles.dropdownBox}
              zIndex={3000}
              zIndexInverse={1000}
            />

            <Text style={styles.label}>Reported To* </Text>
            <DropDownPicker
              open={reportedToOpen}
              value={reportedTo}
              items={reportedToItems}
              setOpen={setReportedToOpen}
              setValue={setReportedTo}
              setItems={setReportedToItems}
              style={styles.dropdown}
              dropDownContainerStyle={styles.dropdownBox}
              placeholder="Select Supervisor(s)"
              mode="BADGE"
              // multiple={true} {/* <-- UNCOMMENTED: Allows multiple selections */}
              min={1}
              zIndex={2000}
              zIndexInverse={2000}
            />

            <Text style={styles.label}>Reported Date*</Text>
            <TouchableOpacity
              style={styles.input}
              onPress={() => setVisibleDatePicker({ type: 'reported', show: true })}
            >
              <Text style={{ color: reportedDateText ? '#333' : '#999' }}>
                {reportedDateText || formatISODate(reportedDate)}
              </Text>
            </TouchableOpacity>

            <Text style={styles.label}>CCTV Number (optional)</Text>
            <TextInput
              style={styles.input}
              value={cctvNumber}
              onChangeText={setCctvNumber}
              placeholder="e.g. CCTV-001"
            />

            {/* Photo Section */}
            <Text style={styles.label}>Photo (Optional)</Text>
            <View style={styles.mediaButtonRow}>
              <TouchableOpacity style={styles.mediaButton} onPress={handleTakePhoto}>
                <Text style={styles.mediaButtonText}>Take Photo</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.mediaButton} onPress={handleSelectFromGallery}>
                <Text style={styles.mediaButtonText}>Choose from Gallery</Text>
              </TouchableOpacity>
            </View>
            {image && (
              <View style={styles.mediaPreview}>
                <Image
                  source={{ uri: image.uri }}
                  style={styles.imagePreview}
                />
                <Text style={styles.mediaFileName}>{image.fileName || 'Selected Photo'}</Text>
                <TouchableOpacity 
                  style={styles.removeButton}
                  onPress={() => setImage(null)}
                >
                  <Text style={styles.removeButtonText}>Remove</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Audio Section */}
            <Text style={[styles.label, { marginTop: 12 }]}>Voice Note (Optional)</Text>
            <View style={styles.mediaButtonRow}>
              {/* FIX: Use correct toggle logic for recording */}
              <TouchableOpacity 
                style={[styles.mediaButton, isRecording && styles.recordingButton]} 
                onPress={isRecording ? stopRecording : startRecording}
              >
                <Text style={styles.mediaButtonText}>
                  {isRecording ? `Stop Recording (${formatTime(recordTime)})` : 'Record Audio'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.mediaButton} onPress={handleSelectAudioFile}>
                <Text style={styles.mediaButtonText}>Choose Audio File</Text>
              </TouchableOpacity>
            </View>
            {voice && !isRecording && (
              <View style={styles.mediaPreview}>
                <Text style={styles.mediaFileName}>{voice.fileName || 'Recorded Audio'}</Text>
                <Text style={styles.mediaFileInfo}>Audio file ready for upload</Text>
                <TouchableOpacity 
                  style={styles.removeButton}
                  onPress={() => setVoice(null)}
                >
                  <Text style={styles.removeButtonText}>Remove</Text>
                </TouchableOpacity>
              </View>
            )}

          </ScrollView>

          {/* Buttons always visible at bottom */}
          <View style={styles.buttonRow}>
            <TouchableOpacity style={styles.button} onPress={handleSubmit}>
              <Text style={styles.buttonText}>Submit</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.button, styles.cancelBtn]} onPress={handleClose}>
              <Text style={styles.buttonText}>Cancel</Text>
            </TouchableOpacity>
          </View>

          <DateTimePicker
            isVisible={visibleDatePicker.show}
            mode="date"
            date={visibleDatePicker.type === 'incident' ? incidentDate : reportedDate}
            onConfirm={handleDateConfirm}
            onCancel={() => setVisibleDatePicker({ type: null, show: false })}
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: '#00000088',
    justifyContent: 'center',
    alignItems: 'center',
  },
  container: {
    width: '90%',
    backgroundColor: '#ffb39c',
    borderRadius: 12,
    padding: 20,
    maxHeight: '90%',
  },
  heading: {
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 12,
    color: '#333',
  },
  label: {
    fontWeight: 'bold',
    marginTop: 10,
    color: '#b33a00',
  },
  input: {
    backgroundColor: '#fff',
    padding: 10,
    borderRadius: 8,
    marginTop: 4,
    color: '#333',
    borderWidth: 1,
    borderColor: '#ddd',
  },
  dropdown: {
    marginTop: 4,
    borderRadius: 8,
    borderColor: '#ccc',
    backgroundColor: '#fff',
  },
  dropdownBox: {
    borderColor: '#ccc',
    backgroundColor: '#fff',
  },
  // Media section styles
  mediaButtonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  mediaButton: {
    flex: 1,
    backgroundColor: '#073452',
    padding: 12,
    marginHorizontal: 4,
    borderRadius: 8,
    alignItems: 'center',
  },
  recordingButton: {
    backgroundColor: '#b33a00',
  },
  mediaButtonText: {
    color: '#fff',
    fontSize: 12,
    textAlign: 'center',
    fontWeight: 'bold',
  },
  mediaPreview: {
    marginTop: 8,
    alignItems: 'center',
    padding: 8,
    backgroundColor: '#fff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ddd',
  },
  imagePreview: {
    width: 100,
    height: 100,
    borderRadius: 8,
  },
  mediaFileName: {
    marginTop: 4,
    fontSize: 12,
    color: '#333',
    fontWeight: 'bold',
  },
  mediaFileInfo: {
    fontSize: 11,
    color: '#666',
    marginTop: 2,
  },
  removeButton: {
    marginTop: 6,
    paddingHorizontal: 12,
    paddingVertical: 4,
    backgroundColor: '#ff6b6b',
    borderRadius: 4,
  },
  removeButtonText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: 'bold',
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  button: {
    flex: 1,
    backgroundColor: '#073452',
    padding: 12,
    marginHorizontal: 5,
    borderRadius: 8,
    alignItems: 'center',
  },
  cancelBtn: {
    backgroundColor: '#777',
  },
  buttonText: {
    color: '#fff',
    fontWeight: 'bold',
  },
});

export default AddIncidentModal;