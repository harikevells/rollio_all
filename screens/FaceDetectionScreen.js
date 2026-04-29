import React, { useEffect, useState } from 'react';
import { View, Text, Image, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { verifyFace } from '../api'; // import from your API file

const FaceVerificationScreen = ({ navigation, route }) => {
  // const { imageUri } = route.params; // from camera capture
  const imageUri = route?.params?.imageUri;
  const [loading, setLoading] = useState(true);
  const [verified, setVerified] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const runVerification = async () => {
      try {
        const userData = await AsyncStorage.getItem('userData');
        const user = JSON.parse(userData);

        const result = await verifyFace(user.employeeId, imageUri);

        if (result?.message === 'Face verified') {
          setVerified(true);
          setMessage('Face verification complete. Welcome!');
        } else {
          setVerified(false);
          setMessage('Verification failed. Please try again.');
        }
      } catch (error) {
        setVerified(false);
        setMessage(error?.error || 'Verification failed.');
      } finally {
        setLoading(false);
      }
    };

    runVerification();
  }, []);

  return (
    <View style={styles.container}>
      {loading ? (
        <ActivityIndicator size="large" color="#000" style={{ marginTop: 50 }} />
      ) : (
        <>
          <Text style={styles.title}>Face recognition</Text>
          <Text style={styles.subtitle}>Use the face recognition feature to verify your identity.</Text>

          <View style={styles.imageWrapper}>
            <Image source={{ uri: imageUri }} style={styles.image} resizeMode="cover" />
          </View>

          <View style={styles.resultIcon}>
            <Text style={{ fontSize: 40 }}>{verified ? '✅' : '❌'}</Text>
          </View>

          <Text style={styles.resultTitle}>{verified ? 'Face Verified' : 'Face Not Verified'}</Text>
          <Text style={styles.resultSubtitle}>{message}</Text>

          <TouchableOpacity
            style={styles.button}
            onPress={() => navigation.replace('Home')}
          >
            <Text style={styles.buttonText}>Get Started</Text>
          </TouchableOpacity>
        </>
      )}
    </View>
  );
};

export default FaceVerificationScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    alignItems: 'center',
    padding: 20,
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    marginTop: 20,
  },
  subtitle: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    marginBottom: 20,
  },
  imageWrapper: {
    borderWidth: 2,
    borderColor: '#00cc66',
    borderRadius: 10,
    overflow: 'hidden',
    marginBottom: 20,
  },
  image: {
    width: 250,
    height: 250,
  },
  resultIcon: {
    marginVertical: 10,
  },
  resultTitle: {
    fontSize: 20,
    fontWeight: 'bold',
  },
  resultSubtitle: {
    fontSize: 14,
    color: '#666',
    marginBottom: 20,
  },
  button: {
    backgroundColor: '#2f2f4f',
    paddingVertical: 12,
    paddingHorizontal: 30,
    borderRadius: 8,
  },
  buttonText: {
    color: '#fff',
    fontWeight: '600',
  },
});
