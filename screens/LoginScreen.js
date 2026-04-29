// screens/LoginScreen.js
import React, { useState, useContext } from 'react';
import {
  SafeAreaView,
  KeyboardAvoidingView,
  Platform,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Image,
  ScrollView,
  Alert,
  ActivityIndicator,
  Keyboard
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from 'react-native-vector-icons/Ionicons';
import DeviceInfo from 'react-native-device-info'; // install this package
import { login } from '../services/api';
import geofenceService from '../components/BackgroundGeofenceService';
import { startForegroundGeoService } from '../services/ForegroundTask';
import { AuthContext } from './AuthContext';

const LoginScreen = ({ navigation }) => {
  const { signIn } = useContext(AuthContext);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Build readable device payload
  const getDeviceInfoPayload = async () => {
    try {
      const brand = DeviceInfo.getBrand?.() || '';
      const model = DeviceInfo.getModel?.() || '';
      // prefer brand + model ("Realme 3 Pro")
      let deviceName = '';
      if (brand && model) deviceName = `${brand} ${model}`.trim();
      else {
        const userDeviceName = await DeviceInfo.getDeviceName?.(); // fallback
        deviceName = userDeviceName || DeviceInfo.getDeviceId?.() || Platform.OS;
      }

      const deviceVersion = DeviceInfo.getSystemVersion?.()?.toString?.() || `${Platform.Version}`;
      const deviceType = Platform.OS === 'web' ? 'web' : 'mobile';

      return { deviceName, deviceVersion, deviceType };
    } catch (e) {
      console.warn('Failed to read device info', e);
      return {
        deviceName: Platform.OS,
        deviceVersion: `${Platform.Version}`,
        deviceType: Platform.OS === 'web' ? 'web' : 'mobile'
      };
    }
  };

  const handleLogin = async () => {
    // basic validation
    setEmailError(''); setPasswordError('');
    if (!email.trim()) { setEmailError('Email is required'); return; }
    if (!password.trim()) { setPasswordError('Password is required'); return; }

    setIsLoading(true);
    Keyboard.dismiss();

    try {
      const device = await getDeviceInfoPayload();
      console.log('Login device payload ->', device);

      // NOTE: login signature expected to be login(email, password, device)
      const data = await login(email.trim(), password, device);
      console.log('Login response:', data);

      if (data && data.token) {
        console.log('Login successful, token received');
        const ok = await signIn(data.token, data);
        if (!ok) throw new Error('Failed to persist login');

        try {
          await AsyncStorage.setItem('userData', JSON.stringify(data));
          console.log('Saved userData to AsyncStorage');
        } catch (e) {
          console.warn('Failed to save userData', e);
        }

        if (data.loginType === 'site' && data.site) {
          try {
            const siteData = {
              name: data.site.siteName || 'Unknown Site',
              id: data.site.site_id || 'SITE_UNKNOWN',
              latitude: data.site.latitude ?? null,
              longitude: data.site.longitude ?? null,
              staffCount: data.site.staffCount ?? 0
            };
            await AsyncStorage.setItem('CurrentSite', JSON.stringify(siteData));
            console.log('Saved CurrentSite', siteData);
          } catch (e) {
            console.warn('Failed to save CurrentSite', e);
          }
        }

        // Initialize background geofence service (best-effort)
        (async () => {
          try {
            await geofenceService.initializeAfterLogin();
            startForegroundGeoService(8000);
          } catch (e) {
            console.warn('Failed to initialize/start geofenceService', e);
          }
        })();

        if (data.loginType === 'site') {
          navigation.reset({ index: 0, routes: [{ name: 'SiteHome' }] });
        } else {
          navigation.reset({ index: 0, routes: [{ name: 'Home' }] });
        }
      } else {
        setPasswordError('Login failed: token missing');
        Alert.alert('Login Failed', 'Token missing from response');
      }
    } catch (err) {
      console.error('Login error:', err);
      const message = err?.response?.data?.message || err.message || 'Login failed';
      if (err?.response?.status === 401) {
        setPasswordError('Invalid email or password');
      } else {
        setPasswordError(message);
      }
      Alert.alert('Login Failed', message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.topContainer}>
            <Image source={require('../assets/rollio_updated.png')} style={styles.logo} resizeMode="contain" />

            <View style={styles.formContainer}>
              <View style={styles.inputContainer}>
                <Ionicons name="mail-outline" size={20} color="#999" style={styles.icon} />
                <TextInput
                  style={styles.input}
                  placeholder="Email"
                  placeholderTextColor="#999"
                  value={email}
                  onChangeText={(t) => { setEmail(t); setEmailError(''); }}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>
              {emailError ? <Text style={styles.errorText}>{emailError}</Text> : null}

              <View style={styles.inputContainer}>
                <Ionicons name="lock-closed-outline" size={20} color="#999" style={styles.icon} />
                <TextInput
                  style={styles.input}
                  placeholder="Password"
                  placeholderTextColor="#999"
                  secureTextEntry={!showPassword}
                  value={password}
                  onChangeText={(t) => { setPassword(t); setPasswordError(''); }}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
                  <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color="#999" />
                </TouchableOpacity>
              </View>
              {passwordError ? <Text style={styles.errorText}>{passwordError}</Text> : null}

              <TouchableOpacity
                style={[styles.loginButton, isLoading && styles.loginButtonDisabled]}
                onPress={handleLogin}
                disabled={isLoading}
              >
                {isLoading ? <ActivityIndicator color="#fff" /> : <Text style={styles.loginButtonText}>Login</Text>}
              </TouchableOpacity>

              <Text style={styles.orText}>──────── or sign in with ────────</Text>

              <View style={styles.socialContainer}>
                <TouchableOpacity style={styles.socialButton}>
                  <Image source={{ uri: 'https://img.icons8.com/color/48/google-logo.png' }} style={styles.socialIcon} />
                </TouchableOpacity>
                <TouchableOpacity style={styles.socialButton}>
                  <Image source={{ uri: 'https://img.icons8.com/fluency/48/facebook-new.png' }} style={styles.socialIcon} />
                </TouchableOpacity>
              </View>

              <View style={styles.signupContainer}>
                <Text style={styles.signupText}>Don't have an account?</Text>
                <TouchableOpacity onPress={() => navigation.navigate('Signup')}>
                  <Text style={styles.signupLink}> sign up</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </ScrollView>

        {/* Footer pinned to bottom */}
        <View style={styles.footer}>
          <Text style={styles.footerText}>© {new Date().getFullYear()} Kevell Global Solutions</Text>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export default LoginScreen;

const styles = StyleSheet.create({
  scrollContent: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  topContainer: { flex: 1, justifyContent: 'center' },
  logo: { width: 180, height: 100, alignSelf: 'center', marginBottom: 10 },
  formContainer: { alignItems: 'center' },
  inputContainer: { flexDirection: 'row', alignItems: 'center', borderColor: '#ccc', borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, marginBottom: 8, height: 48, width: '100%' },
  icon: { marginRight: 8 },
  input: { flex: 1, fontSize: 16, color: '#333' },
  errorText: { color: 'red', alignSelf: 'flex-start', marginBottom: 12, marginLeft: 4, fontSize: 12 },
  loginButton: { backgroundColor: '#073452', paddingVertical: 14, borderRadius: 8, alignItems: 'center', marginBottom: 16, width: '100%' },
  loginButtonDisabled: { backgroundColor: '#cccccc' },
  loginButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  orText: { textAlign: 'center', color: '#aaa', fontSize: 12, marginVertical: 12 },
  socialContainer: { flexDirection: 'row', justifyContent: 'center', marginBottom: 16 },
  socialButton: { backgroundColor: '#f5f5f5', padding: 10, borderRadius: 8, marginHorizontal: 10 },
  socialIcon: { width: 28, height: 28, resizeMode: 'contain' },
  signupContainer: { flexDirection: 'row', justifyContent: 'center', marginTop: 10 },
  signupText: { color: '#888' },
  signupLink: { color: '#FF714A', fontWeight: '500' },

  footer: {
    paddingVertical: 12,
    borderTopWidth: 0.5,
    borderColor: '#eee',
    backgroundColor: '#fff',
    alignItems: 'center'
  },
  footerText: { color: '#888', fontSize: 12 }
});
