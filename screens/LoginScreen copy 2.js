import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Image,
  Dimensions,
  ScrollView,
  Alert
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { login } from '../services/api';
import geofenceService from '../components/BackgroundGeofenceService';
import BackgroundActions from 'react-native-background-actions'; 

const sleep = (time) => new Promise(resolve => setTimeout(resolve, time));
const { width } = Dimensions.get('window');
const CHECK_INTERVAL_MS = 10000; // 10 seconds

// --- BACKGROUND TASK DEFINITION ---
const backgroundGeofenceTask = async (taskData) => {
    const { delay } = taskData;
    await new Promise(async (resolve) => {
        // This loop runs continuously in the native foreground service
        while (BackgroundActions.isRunning()) {
            try {
                // Ensure service data is loaded and ready
                await geofenceService.startBackgroundService();
                
                console.log(`⏱️ [${new Date().toLocaleTimeString()}] Native Task Check Triggered.`);
                
                // Execute the core geofence check logic
                await geofenceService.performLocationCheck();

            } catch(e) {
                console.error("Background Geofence Task Error:", e);
            }
            
            // Wait for the defined interval
            await sleep(delay); 
        }
    });
};

const backgroundActionOptions = {
    taskName: 'GeofenceTracker',
    taskTitle: 'Attendance Tracking Active',
    taskDesc: 'Your work attendance location is being monitored every 10s.',
    taskIcon: {
        name: 'ic_launcher', // IMPORTANT: Ensure this matches your app icon name in android/app/src/main/res/mipmap-*
        type: 'mipmap',
    },
    color: '#073452',
    linkingURI: 'your-app-scheme://', 
    parameters: {
        delay: CHECK_INTERVAL_MS,
    },
};
// -----------------------------------

const LoginScreen = ({ navigation }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const startBackgroundAction = async () => {
      // Safety check: stop any existing task before starting a new one
      if (BackgroundActions.isRunning()) {
          await BackgroundActions.stop();
      }
      await BackgroundActions.start(backgroundGeofenceTask, backgroundActionOptions);
      console.log(`✅ Native Background Service Started with ${CHECK_INTERVAL_MS/1000}s interval.`);
  };

  const handleLogin = async () => {
    let isValid = true;
    setEmailError('');
    setPasswordError('');

    if (!email.trim()) {
      setEmailError('Email is required');
      isValid = false;
    } 
    
    if (!password.trim()) {
      setPasswordError('Password is required');
      isValid = false;
    }

    if (isValid) {
      try {
        setIsLoading(true);
        const data = await login(email, password);

        console.log('📦 Complete Login Response:', data);

        if (data.token && data.userId) {
          await AsyncStorage.setItem('userToken', data.token);
          await AsyncStorage.setItem('userData', JSON.stringify(data));
          await AsyncStorage.setItem('check_status', JSON.stringify('checkedOut'));

          // --- Start Native Background Service ---
          const dataLoaded = await geofenceService.initializeAfterLogin();
          if (dataLoaded) {
            await startBackgroundAction(); 
          } else {
            console.warn('⚠️ Background service data failed to load, background task skipped.');
          }
          // ---------------------------------------
          
          if (data.loginType === 'site') {
            if (data.site) {
              const siteData = {
                name: data.site.siteName || 'Unknown Site',
                id: data.site.site_id || 'SITE_UNKNOWN',
                latitude: data.site.latitude || null,
                longitude: data.site.longitude || null,
                staffCount: data.site.staffCount || 0, 
              };
              await AsyncStorage.setItem('CurrentSite', JSON.stringify(siteData));
              console.log('✅ Saved CurrentSite:', siteData);
            }
            navigation.replace('SiteHome');
          } else {
            navigation.replace('Home');
          }

        } else {
          console.error('Login Error: Incomplete login data');
          setPasswordError('Login failed: incomplete data');
        }
      } catch (error) {
        console.error('Login Error full:', {
          message: error.message,
          code: error.code,
          response: error.response && {
            status: error.response.status,
            data: error.response.data,
            headers: error.response.headers
          }
        });

        const errorMessage = error.response?.data?.message || 'Login failed';
        if (error.response?.status === 401) {
          setPasswordError('Invalid email or password');
        } else if (error.response?.status === 400) {
          setEmailError(errorMessage);
        } else {
          setPasswordError(errorMessage);
        }

        Alert.alert('Login Failed', errorMessage);
      } finally {
        setIsLoading(false);
      }
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Image
        source={require('../assets/rollio_updated.png')}
        style={styles.logo}
        resizeMode="contain"
      />

      <View style={styles.formContainer}>
        {/* Email Input */}
        <View style={styles.inputContainer}>
          <Ionicons name="mail-outline" size={20} color="#999" style={styles.icon} />
          <TextInput
            style={styles.input}
            placeholder="Email"
            placeholderTextColor="#999"
            value={email}
            onChangeText={(text) => {
              setEmail(text);
              setEmailError('');
            }}
            keyboardType="email-address"
            autoCapitalize="none"
          />
        </View>
        {emailError ? <Text style={styles.errorText}>{emailError}</Text> : null}

        {/* Password Input with Eye Icon 👁️ */}
        <View style={styles.inputContainer}>
          <Ionicons name="lock-closed-outline" size={20} color="#999" style={styles.icon} />
          <TextInput
            style={styles.input}
            placeholder="Password"
            placeholderTextColor="#999"
            secureTextEntry={!showPassword} // 👁️ toggle password visibility
            value={password}
            onChangeText={(text) => {
              setPassword(text);
              setPasswordError('');
            }}
          />
          <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
            <Ionicons
              name={showPassword ? 'eye-off-outline' : 'eye-outline'}
              size={20}
              color="#999"
            />
          </TouchableOpacity>
        </View>
        {passwordError ? <Text style={styles.errorText}>{passwordError}</Text> : null}

        {/* Forgot Password */}
        <TouchableOpacity style={styles.forgotPassword}>
          <Text style={styles.forgotText}>Forgot Password?</Text>
        </TouchableOpacity>

        {/* Login Button */}
        <TouchableOpacity
          style={[styles.loginButton, isLoading && styles.loginButtonDisabled]}
          onPress={handleLogin}
          disabled={isLoading}
        >
          <Text style={styles.loginButtonText}>
            {isLoading ? 'Logging in...' : 'Login'}
          </Text>
        </TouchableOpacity>

        {/* Divider */}
        <Text style={styles.orText}>──────── or sign in with ────────</Text>

        {/* Social Buttons */}
        <View style={styles.socialContainer}>
          <TouchableOpacity style={styles.socialButton}>
            <Image
              source={{ uri: 'https://img.icons8.com/color/48/google-logo.png' }}
              style={styles.socialIcon}
            />
          </TouchableOpacity>
          <TouchableOpacity style={styles.socialButton}>
            <Image
              source={{ uri: 'https://img.icons8.com/fluency/48/facebook-new.png' }}
              style={styles.socialIcon}
            />
          </TouchableOpacity>
        </View>

        {/* Signup Link */}
        <View style={styles.signupContainer}>
          <Text style={styles.signupText}>Don't have an account?</Text>
          <TouchableOpacity>
            <Text style={styles.signupLink}> sign up</Text>
          </TouchableOpacity>
        </View>
      </View>
    </ScrollView>
  );
};

export default LoginScreen;

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: '#fff',
    justifyContent: 'center',
    padding: 24,
  },
  logo: {
    width: width * 0.5,
    height: 100,
    alignSelf: 'center',
    marginBottom: 10,
  },
  formContainer: {
    alignItems: 'center',
  },
  subtitle: {
    fontSize: 18,
    color: '#333',
    fontWeight: '800',
    marginBottom: 30,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderColor: '#ccc',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    marginBottom: 4,
    height: 48,
    width: '100%',
  },
  icon: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    fontSize: 16,
    color: '#333',
  },
  errorText: {
    color: 'red',
    alignSelf: 'flex-start',
    marginBottom: 12,
    marginLeft: 4,
    fontSize: 12,
  },
  forgotPassword: {
    alignSelf: 'flex-end',
    marginBottom: 24,
  },
  forgotText: {
    fontSize: 12,
    color: '#073452',
  },
  loginButton: {
    backgroundColor: '#073452',
    paddingVertical: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 24,
    width: '100%',
  },
  loginButtonDisabled: {
    backgroundColor: '#cccccc',
  },
  loginButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  orText: {
    textAlign: 'center',
    color: '#aaa',
    fontSize: 12,
    marginVertical: 20,
  },
  socialContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginBottom: 32,
  },
  socialButton: {
    backgroundColor: '#f5f5f5',
    padding: 10,
    borderRadius: 8,
    marginHorizontal: 10,
  },
  socialIcon: {
    width: 28,
    height: 28,
    resizeMode: 'contain',
  },
  signupContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 20,
  },
  signupText: {
    color: '#888',
  },
  signupLink: {
    color: '#FF714A',
    fontWeight: '500',
  },
});