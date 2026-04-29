import React, { useState, useEffect } from 'react';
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
} from 'react-native';
import DropDownPicker from 'react-native-dropdown-picker';
import { launchImageLibrary } from 'react-native-image-picker';
import { reportIncident, getSupervisors } from '../services/api';

const AddIncidentModal = ({ visible, onClose, onSubmit }) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [incidentDate, setIncidentDate] = useState(new Date().toISOString().split('T')[0]); // YYYY-MM-DD format
  const [reportedDate, setReportedDate] = useState(new Date().toISOString().split('T')[0]); // YYYY-MM-DD format

  const [proposal, setProposal] = useState(null);
  const [reportedTo, setReportedTo] = useState(null);
  const [proposalOpen, setProposalOpen] = useState(false);
  const [reportedToOpen, setReportedToOpen] = useState(false);
  const [reportedToItems, setReportedToItems] = useState([]);
  const [image, setImage] = useState(null);

  const proposalItems = [
    { label: 'By Me', value: 'By Me' },
    { label: 'By Manager', value: 'By Manager' },
  ];

  useEffect(() => {
    const fetchSupervisors = async () => {
      try {
        const data = await getSupervisors();
        const dropdownData = data.map(sup => ({
          label: sup.name,
          value: sup._id,
        }));
        setReportedToItems(dropdownData);
      } catch (err) {
        console.error('Error fetching supervisors:', err);
        Alert.alert('Error', 'Failed to load supervisors');
      }
    };

    if (visible) {
      fetchSupervisors();
      // Reset form when modal opens
      setTitle('');
      setDescription('');
      setIncidentDate(new Date().toISOString().split('T')[0]);
      setReportedDate(new Date().toISOString().split('T')[0]);
      setProposal(null);
      setReportedTo(null);
      setImage(null);
      setProposalOpen(false);
      setReportedToOpen(false);
    }
  }, [visible]);

  const handleChoosePhoto = () => {
    launchImageLibrary(
      { 
        mediaType: 'photo', 
        quality: 0.7,
      },
      (response) => {
        if (response.didCancel) return;
        if (response.errorCode) {
          Alert.alert('Error', 'Failed to select image');
          return;
        }
        if (response.assets && response.assets.length > 0) {
          setImage(response.assets[0]);
        }
      }
    );
  };

  const handleSubmit = async () => {
    console.log('Submitting form...');

    if (!title || !description || !proposal || !reportedTo) {
      Alert.alert('Validation Error', 'Please fill in all required fields');
      return;
    }

    try {
      const formData = new FormData();
      formData.append('title', title);
      formData.append('description', description);
      formData.append('incidentDate', incidentDate);
      formData.append('proposal', proposal);
      formData.append('reportedTo', reportedTo);
      formData.append('reportedDate', reportedDate);
      
      if (image) {
        formData.append('image', {
          uri: image.uri,
          type: image.type || 'image/jpeg',
          name: image.fileName || `photo_${Date.now()}.jpg`,
        });
      }

      const response = await reportIncident(formData);
      Alert.alert('Success', 'Incident reported successfully');
      onSubmit(response);
      onClose();
    } catch (error) {
      console.error('API Error:', error);
      Alert.alert('Error', 'Failed to report incident');
    }
  };

  if (!visible) return null;

  return (
    <Modal 
      visible={visible} 
      animationType="slide" 
      transparent={true}
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.container}>
          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.heading}>Report New Incident</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeButton}>
              <Text style={styles.closeButtonText}>×</Text>
            </TouchableOpacity>
          </View>

          {/* Form Content - Simplified ScrollView */}
          <ScrollView 
            style={styles.scrollView}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={true}
          >
            {/* Title Field */}
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Title *</Text>
              <TextInput 
                style={styles.input} 
                value={title} 
                onChangeText={setTitle}
                placeholder="Enter incident title"
                placeholderTextColor="#999"
              />
            </View>

            {/* Description Field */}
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Description *</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={description}
                onChangeText={setDescription}
                multiline={true}
                numberOfLines={4}
                placeholder="Describe the incident in detail"
                placeholderTextColor="#999"
                textAlignVertical="top"
              />
            </View>

            {/* Incident Date Field - Simple TextInput for date */}
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Incident Date *</Text>
              <TextInput 
                style={styles.input} 
                value={incidentDate}
                onChangeText={setIncidentDate}
                placeholder="YYYY-MM-DD"
                placeholderTextColor="#999"
              />
              <Text style={styles.dateHint}>Format: YYYY-MM-DD</Text>
            </View>

            {/* Proposal Type Field */}
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Proposal Type *</Text>
              <DropDownPicker
                open={proposalOpen}
                value={proposal}
                items={proposalItems}
                setOpen={setProposalOpen}
                setValue={setProposal}
                setItems={() => {}}
                style={styles.dropdown}
                dropDownContainerStyle={styles.dropdownContainer}
                placeholder="Select proposal type"
                placeholderStyle={styles.placeholderStyle}
                zIndex={3000}
                zIndexInverse={1000}
              />
            </View>

            {/* Reported To Field */}
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Reported To *</Text>
              <DropDownPicker
                open={reportedToOpen}
                value={reportedTo}
                items={reportedToItems}
                setOpen={setReportedToOpen}
                setValue={setReportedTo}
                setItems={setReportedToItems}
                style={styles.dropdown}
                dropDownContainerStyle={styles.dropdownContainer}
                placeholder="Select supervisor"
                placeholderStyle={styles.placeholderStyle}
                zIndex={2000}
                zIndexInverse={2000}
              />
            </View>

            {/* Reported Date Field - Simple TextInput for date */}
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Reported Date *</Text>
              <TextInput 
                style={styles.input} 
                value={reportedDate}
                onChangeText={setReportedDate}
                placeholder="YYYY-MM-DD"
                placeholderTextColor="#999"
              />
              <Text style={styles.dateHint}>Format: YYYY-MM-DD</Text>
            </View>

            {/* Photo Field */}
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Photo (Optional)</Text>
              <TouchableOpacity 
                style={styles.photoButton} 
                onPress={handleChoosePhoto}
              >
                <Text style={styles.photoButtonText}>
                  {image ? '📷 Photo Selected' : '📸 Select Photo'}
                </Text>
              </TouchableOpacity>
              
              {image && (
                <View style={styles.imagePreviewContainer}>
                  <Image
                    source={{ uri: image.uri }}
                    style={styles.imagePreview}
                    resizeMode="cover"
                  />
                  <TouchableOpacity 
                    style={styles.removeImageButton}
                    onPress={() => setImage(null)}
                  >
                    <Text style={styles.removeImageText}>Remove</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>

            {/* Required fields note */}
            <Text style={styles.requiredNote}>* Required fields</Text>
          </ScrollView>

          {/* Action Buttons */}
          <View style={styles.buttonContainer}>
            <TouchableOpacity 
              style={[styles.button, styles.cancelButton]} 
              onPress={onClose}
            >
              <Text style={styles.buttonText}>Cancel</Text>
            </TouchableOpacity>
            
            <TouchableOpacity 
              style={[styles.button, styles.submitButton]} 
              onPress={handleSubmit}
            >
              <Text style={styles.buttonText}>Submit Report</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  container: {
    width: '100%',
    height: '90%',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
    backgroundColor: '#F5F5F5',
  },
  heading: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  closeButton: {
    padding: 5,
  },
  closeButtonText: {
    fontSize: 20,
    color: '#666',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
  },
  fieldGroup: {
    marginBottom: 15,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 5,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 6,
    padding: 12,
    fontSize: 16,
    backgroundColor: '#fff',
    color: '#333',
  },
  textArea: {
    height: 100,
    textAlignVertical: 'top',
  },
  dateHint: {
    fontSize: 12,
    color: '#666',
    marginTop: 4,
    fontStyle: 'italic',
  },
  dropdown: {
    borderColor: '#ddd',
    borderRadius: 6,
  },
  dropdownContainer: {
    borderColor: '#ddd',
  },
  placeholderStyle: {
    color: '#999',
  },
  photoButton: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 6,
    padding: 12,
    alignItems: 'center',
    backgroundColor: '#f9f9f9',
  },
  photoButtonText: {
    fontSize: 16,
    color: '#666',
  },
  imagePreviewContainer: {
    marginTop: 10,
    alignItems: 'center',
  },
  imagePreview: {
    width: 100,
    height: 100,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#ddd',
  },
  removeImageButton: {
    marginTop: 5,
    padding: 5,
    backgroundColor: '#ff4444',
    borderRadius: 4,
  },
  removeImageText: {
    color: '#fff',
    fontSize: 12,
  },
  requiredNote: {
    fontSize: 12,
    color: '#666',
    fontStyle: 'italic',
    textAlign: 'center',
    marginTop: 10,
  },
  buttonContainer: {
    flexDirection: 'row',
    padding: 15,
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
    backgroundColor: '#F5F5F5',
    gap: 10,
  },
  button: {
    flex: 1,
    padding: 12,
    borderRadius: 6,
    alignItems: 'center',
  },
  cancelButton: {
    backgroundColor: '#999',
  },
  submitButton: {
    backgroundColor: '#073452',
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});

export default AddIncidentModal;