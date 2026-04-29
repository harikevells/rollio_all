// screens/ProfileScreen.js
import React, { useEffect, useState, useContext } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  Modal,
  Alert,
  ActivityIndicator
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { launchImageLibrary } from 'react-native-image-picker';
import { stopForegroundGeoService } from '../services/ForeGround';
import Header from '../components/Header';
import Footer from '../components/Footer'; // keep if you use it, else remove
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fetchUserProfile, checkOut } from '../services/api';
import Geolocation from '@react-native-community/geolocation';
import geofenceService from '../components/BackgroundGeofenceService';
import { AuthContext } from './AuthContext';

const ProfileScreen = ({ navigation }) => {
  const [image, setImage] = useState(null);
  const [logoutVisible, setLogoutVisible] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [profileLoading, setProfileLoading] = useState(true);

  const { signOut } = useContext(AuthContext);

  useEffect(() => {
    const loadProfile = async () => {
      try {
        setProfileLoading(true);
        console.log('📱 Loading user profile...');

        // Try AsyncStorage first for speed
        const userDataString = await AsyncStorage.getItem('userData');
        if (userDataString) {
          const userData = JSON.parse(userDataString);
          console.log('✅ User data from storage:', userData);
          setName(userData.name || '');
          setEmail(userData.email || '');
          setPhone(userData.phone || '');
        }

        // Then attempt API refresh (non-blocking if fails)
        try {
          const profile = await fetchUserProfile();
          console.log('✅ Profile from API:', profile);
          if (profile) {
            setName(profile.name || '');
            setEmail(profile.email || '');
            setPhone(profile.phone || '');

            // Merge & update stored user data (if exists)
            const currentUserData = await AsyncStorage.getItem('userData');
            if (currentUserData) {
              const updatedUserData = {
                ...JSON.parse(currentUserData),
                name: profile.name,
                email: profile.email,
                phone: profile.phone
              };
              await AsyncStorage.setItem('userData', JSON.stringify(updatedUserData));
            }
          }
        } catch (apiError) {
          console.warn('⚠️ API profile fetch failed, using stored data:', apiError);
        }
      } catch (error) {
        console.error('❌ Failed to load profile:', error);
        Alert.alert('Error', 'Failed to load profile data');
      } finally {
        setProfileLoading(false);
      }
    };

    loadProfile();
  }, []);

  const pickImage = async () => {
    try {
      const result = await launchImageLibrary({ mediaType: 'photo', quality: 0.5 });
      if (!result.didCancel && result.assets && result.assets.length > 0) {
        setImage(result.assets[0].uri);
      }
    } catch (e) {
      console.warn('Image pick error', e);
    }
  };

  const getCurrentLocation = () => {
    return new Promise((resolve, reject) => {
      Geolocation.getCurrentPosition(
        (position) => {
          const { latitude, longitude } = position.coords;
          resolve({ latitude, longitude, accuracy: position.coords.accuracy, timestamp: position.timestamp || Date.now() });
        },
        (error) => {
          console.warn('📍 Location error (getCurrentLocation):', error);
          reject(error);
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 300000
        }
      );
    });
  };

  // robust auto-checkout with fallback location and retry
  const tryAutoCheckout = async (coords, userData, attempts = 3) => {
    let attempt = 0;
    while (attempt < attempts) {
      try {
        attempt += 1;
        console.log(`🚀 autoCheckOut attempt ${attempt}`, { coords, userId: userData?.id });
        const resp = await checkOut({
          latitude: coords.latitude,
          longitude: coords.longitude,
          shift_id: userData.shiftId || userData.shift?.shift_id,
          site_id: userData.siteId || userData.site?.site_id
        });
        console.log('✅ autoCheckOut response:', resp);
        return { success: true, resp };
      } catch (err) {
        console.warn(`autoCheckOut attempt ${attempt} failed:`, err?.message || err);
        if (attempt >= attempts) break;
        // exponential/backoff delay
        await new Promise((r) => setTimeout(r, 1000 * attempt));
      }
    }
    return { success: false };
  };

  const performAutoCheckoutIfNeeded = async () => {
    try {
      const checkStatusStr = await AsyncStorage.getItem('check_status');
      const checkStatus = checkStatusStr ? JSON.parse(checkStatusStr) : null;
      console.log('📊 Current check status before logout (auto-check):', checkStatus);

      if (checkStatus === 'checkedIn') {
        console.log('🔄 User is checked in, attempting auto check-out (best-effort)...');

        // Try: 1) geofenceService.lastLocation 2) getCurrentLocation() with timeout
        let coords = null;
        if (geofenceService && geofenceService.lastLocation) {
          const last = geofenceService.lastLocation;
          if (last && last.latitude && last.longitude && (Date.now() - (last.timestamp || Date.now()) < 2 * 60 * 1000)) {
            coords = { latitude: last.latitude, longitude: last.longitude };
            console.log('ℹ️ Using geofenceService.lastLocation for auto-checkout', last);
          }
        }

        if (!coords) {
          // race between getCurrentLocation and timeout (8s)
          try {
            const loc = await Promise.race([
              getCurrentLocation(),
              new Promise((_, reject) => setTimeout(() => reject(new Error('Location timeout')), 8000))
            ]);
            coords = { latitude: loc.latitude, longitude: loc.longitude };
            console.log('ℹ️ Fallback getCurrentLocation succeeded for auto-checkout', loc);
          } catch (locErr) {
            console.warn('⚠️ Could not obtain live location for auto-checkout:', locErr);
            // proceed without blocking logout — return failure
            return { attempted: false, message: 'location_unavailable' };
          }
        }

        // load userData for shift/site ids
        const userDataString = await AsyncStorage.getItem('userData');
        const userData = userDataString ? JSON.parse(userDataString) : null;
        if (!userData || (!userData.shiftId && !userData.shift?.shift_id)) {
          console.warn('❌ Missing shift/site info — cannot auto-checkout');
          return { attempted: false, message: 'missing_user_shift_site' };
        }

        // attempt checkout with retry
        const result = await tryAutoCheckout(coords, userData, 3);
        if (result.success) {
          try {
            await AsyncStorage.setItem('check_status', JSON.stringify('checkedOut'));
            await AsyncStorage.removeItem('uiTimerStartMs');
          } catch (e) { console.warn('Failed to update local status after successful auto-checkout', e); }
          console.log('✅ Auto-checkout succeeded during logout');
          return { attempted: true, success: true };
        } else {
          console.warn('❌ Auto-checkout failed after retries');
          return { attempted: true, success: false, message: 'api_failed' };
        }
      } else {
        console.log('ℹ️ No auto check-out needed (not checked in)');
        return { attempted: false, message: 'not_checked_in' };
      }
    } catch (e) {
      console.warn('performAutoCheckoutIfNeeded error', e);
      return { attempted: false, message: 'error', error: e };
    }
  };

  const handleLogout = async () => {
    try {
      setLoading(true);
      console.log('🚪 Starting logout process...');

      // 1) Stop background service ASAP (best-effort)
      try {
        if (geofenceService?.resetServiceState) {
          // geofenceService.resetServiceState();
          console.log('🛑 Background service reset (resetServiceState)');
          await stopForegroundGeoService();
geofenceService.resetServiceState();
        } else if (geofenceService?.stopWatching) {
          geofenceService.stopWatching();
          console.log('🛑 Background service stopped (stopWatching)');
        } else {
          console.log('ℹ️ No geofenceService stop/reset method found');
        }
      } catch (svcErr) {
        console.warn('geofenceService reset/getStatus error', svcErr);
      }

      // 2) Try auto-checkout (best-effort). We do not block logout forever on failure.
      const autoCheckoutResult = await performAutoCheckoutIfNeeded();
      console.log('Auto-checkout result:', autoCheckoutResult);

      // 3) Clear local storage keys related to session & timers
      // keep a conservative list — adjust based on app usage
      const keysToRemove = [
        'userToken',
        'userData',
        'CurrentSite',
        'check_status',
        'uiTimerStartMs',
        'timerStart',
        'justCheckedIn',
        'geofence_data',
        'APP_LOCALE' // optional: keep if you want locale preserved, remove if you want reset
      ];
      try {
        await AsyncStorage.multiRemove(keysToRemove);
        console.log('🧹 Cleared AsyncStorage keys:', keysToRemove);
      } catch (e) {
        console.warn('Failed to clear some AsyncStorage keys', e);
      }

      // 4) Central signOut via AuthContext (attempt)
      try {
        const signOutResult = await signOut();
        // Some implementations return nothing — treat as success if no error thrown
        console.log('✅ signOut completed (AuthContext). result:', signOutResult);
      } catch (signErr) {
        console.error('❌ signOut failed:', signErr);
        // fallback: ensure minimum cleanup so user is not stuck
        try {
          await AsyncStorage.multiRemove(['userToken', 'userData']);
          console.warn('⚠️ Fallback: cleared token & userData after signOut failure');
        } catch (e) {
          console.error('Fallback clear failed', e);
        }
      }

      setLogoutVisible(false);
      setLoading(false);

      // 5) Reset navigation to Login
      navigation.reset({
        index: 0,
        routes: [{ name: 'Login' }],
      });

      console.log('✅ Logout completed successfully (flow finished)');
    } catch (error) {
      console.error('❌ Logout error:', error);
      setLoading(false);
      Alert.alert('Error', 'Failed to logout. Please try again.');
    }
  };

  const handleLogoutPress = () => {
    Alert.alert(
      '⚠️ Logout from Rollio',
      'Are you sure you want to logout?',
      [
        { text: 'Cancel', style: 'cancel', onPress: () => setLogoutVisible(false) },
        { text: 'Logout', style: 'destructive', onPress: handleLogout }
      ]
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#fff' }}>
      <Header title="Profile" />

      <View style={styles.profileContainer}>
        <View style={styles.avatarContainer}>
          <Image
            source={image ? { uri: image } : require('../assets/profile_updated.png')}
            style={styles.avatar}
          />
          <TouchableOpacity style={styles.editIcon} onPress={pickImage}>
            <Ionicons name="pencil" size={16} color="#fff" />
          </TouchableOpacity>
        </View>

        <View style={styles.form}>
          <Text style={styles.label}>Username</Text>
          {profileLoading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="small" color="#073452" />
              <Text style={styles.loadingText}>Loading...</Text>
            </View>
          ) : (
            <View style={styles.input}>
              <Text style={{ color: '#555' }}>{name || 'Not available'}</Text>
            </View>
          )}

          <Text style={styles.label}>Email Address</Text>
          {profileLoading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="small" color="#073452" />
              <Text style={styles.loadingText}>Loading...</Text>
            </View>
          ) : (
            <View style={styles.input}>
              <Text style={{ color: '#555' }}>{email || 'Not available'}</Text>
            </View>
          )}

          <Text style={styles.label}>Phone Number</Text>
          {profileLoading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="small" color="#073452" />
              <Text style={styles.loadingText}>Loading...</Text>
            </View>
          ) : (
            <View style={styles.input}>
              <Text style={{ color: '#555' }}>{phone || 'Not available'}</Text>
            </View>
          )}
        </View>

        <TouchableOpacity style={styles.saveBtn}>
          <Text style={styles.saveText}>Save</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.logoutBtn, loading && styles.logoutBtnDisabled]}
          onPress={handleLogoutPress}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator size="small" color="#073452" />
          ) : (
            <Ionicons name="log-out-outline" size={18} color="#073452" />
          )}
          <Text style={styles.logoutText}>
            {loading ? 'Logging out...' : 'Logout'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Logout Confirmation Modal (fallback) */}
      <Modal
        visible={logoutVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setLogoutVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>⚠️ Logout from Rollio</Text>
            <Text style={styles.modalMessage}>
              Are you sure you would like to logout?{'\n\n'}
              This will:
              • Stop background location tracking{'\n'}
              • Auto check-out if you're checked in (best-effort){'\n'}
              • Clear your session data
            </Text>
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalButton, styles.cancelBtn]}
                onPress={() => setLogoutVisible(false)}
                disabled={loading}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, styles.logoutConfirmBtn]}
                onPress={handleLogout}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.logoutConfirmText}>Logout</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* <Footer /> */}
    </View>
  );
};

export default ProfileScreen;

const styles = StyleSheet.create({
  profileContainer: {
    alignItems: 'center',
    padding: 20,
    flex: 1,
  },
  avatarContainer: {
    marginTop: 0,
    alignItems: 'center',
    position: 'relative',
  },
  avatar: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 1,
    borderColor: '#F8970A',
  },
  editIcon: {
    position: 'absolute',
    bottom: 5,
    right: 5,
    backgroundColor: '#073452',
    padding: 6,
    borderRadius: 20,
  },
  form: {
    width: '100%',
    marginTop: 30,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 6,
    color: '#333',
  },
  input: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
    backgroundColor: '#f9f9f9',
  },
  loadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
    backgroundColor: '#f9f9f9',
  },
  loadingText: {
    marginLeft: 8,
    color: '#666',
    fontSize: 14,
  },
  saveBtn: {
    backgroundColor: '#073452',
    paddingVertical: 12,
    paddingHorizontal: 40,
    borderRadius: 8,
    marginTop: 10,
  },
  saveText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 16,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 40,
    alignSelf: 'flex-end',
    marginRight: 20,
    padding: 10,
  },
  logoutBtnDisabled: {
    opacity: 0.6,
  },
  logoutText: {
    color: '#073452',
    fontWeight: '600',
    marginLeft: 6,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalBox: {
    backgroundColor: '#fff',
    width: '85%',
    borderRadius: 12,
    padding: 20,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#A54026',
    marginBottom: 10,
  },
  modalMessage: {
    fontSize: 14,
    color: '#333',
    marginBottom: 20,
    lineHeight: 20,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  modalButton: {
    flex: 1,
    borderRadius: 6,
    paddingVertical: 12,
    marginHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
  },
  cancelBtn: {
    borderWidth: 1,
    borderColor: '#000',
  },
  cancelText: {
    color: '#000',
    fontWeight: '600',
  },
  logoutConfirmBtn: {
    backgroundColor: '#073452',
  },
  logoutConfirmText: {
    color: '#fff',
    fontWeight: '600',
  },
});
