// screens/HomeScreen.js
import React, { useEffect, useState }  from 'react';
import {
  View,
  Text,
  SafeAreaView,
  StyleSheet,
  Image,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  Dimensions,
  Platform,
  Alert,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';

const { width } = Dimensions.get('window');

const assets = {
  headerCurve: require('../assets/SiteHeader_Updated.png'),
  logo: require('../assets/CircleLogo.png'),
  iconProfile: require('../assets/iconProfile_Update.png'),
  iconStaff: require('../assets/iconReport_Update.png'),
  iconGuest: require('../assets/iconStaff_Update.png'),
  iconCheckpoint: require('../assets/iconCheckPoint_Update.png'),
  iconReport: require('../assets/iconClock_Update.png'),
  iconLanguage: require('../assets/iconLanguage_Update.png'),
  iconClock: require('../assets/iconGuest_Update.png'),
};

const PURPLE = '#231764';
const ORANGE = '#f6a300';
const LIGHT_BG = '#f4f4f4';
const CURRENT_SITE_KEY = 'CurrentSite';

const HomeScreen = ({ navigation, route }) => {
  // Example dynamic data that might come from props/route/async fetch
  const currentSiteId = route?.params?.siteId || 'site-123';
  const defaultStaffId = '948895994';

  const tiles = [
    { key: 'profile', label: 'Profile', img: assets.iconProfile, route: 'Profile' },
    {
      key: 'staff',
      label: 'Staff',
      img: assets.iconStaff,
      getRoute: () => ({ routeName: 'StaffListing', params: { staffId: defaultStaffId } }),
    },
    { key: 'guest', label: 'Guest', img: assets.iconGuest, route: 'Guest' },
    { key: 'checkpoint', label: 'Checkpoint', img: assets.iconCheckpoint, route: 'Checkpoint' },
    { key: 'report', label: 'Clocking Report', img: assets.iconReport, route: 'ClockingReport' },
    { key: 'language', label: 'Language', img: assets.iconLanguage, route: 'Language' },
  ];

  const footerItems = [
    { key: 'home', label: 'Home', icon: 'home', route: 'SiteHome' },
    { key: 'attendance', label: 'Attendance', icon: 'people', route: 'AttendanceList' },
  ];

  const navigateTo = (tile) => {
    try {
      if (tile.getRoute && typeof tile.getRoute === 'function') {
        const { routeName, params } = tile.getRoute();
        navigation.navigate(routeName || 'Home', params || {});
        return;
      }
      const dest = tile.route || 'Home';
      navigation.navigate(dest, tile.params || {});
    } catch (err) {
      console.warn(`Navigation failed, falling back to Home.`, err);
      navigation.navigate('Home');
    }
  };

  const [site, setSite] = useState({ name: '', id: '', staffCount: 0 });
  const [loading, setLoading] = useState(true);

  const loadSite = async () => {
    setLoading(true);
    try {
      const raw = await AsyncStorage.getItem(CURRENT_SITE_KEY);
      console.log('Loaded site data:------12', raw);

      if (raw) {
        const parsed = JSON.parse(raw);
        const siteData = {
          name: parsed.name || parsed.siteName || 'Unknown Site',
          id: parsed.id || parsed.site_id || 'SITE_UNKNOWN',
          staffCount:
            typeof parsed.staffCount === 'number'
              ? parsed.staffCount
              : typeof parsed.staff_count === 'number'
              ? parsed.staff_count
              : 0,
        };
        setSite(siteData);
      }
    } catch (err) {
      console.log('Failed to load site:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSite();
  }, []);

  // LOGOUT: confirm, clear storage keys, reset navigation to Login
  const performLogout = async () => {
    try {
      await AsyncStorage.multiRemove(['userData', 'userToken', CURRENT_SITE_KEY]);
      // reset navigation so user cannot go back
      navigation.reset({
        index: 0,
        routes: [{ name: 'Login' }],
      });
    } catch (err) {
      console.error('Logout failed', err);
      Alert.alert('Logout failed', 'Unable to clear local data. Please try again.');
    }
  };

  const onLogoutPress = () => {
    Alert.alert(
      'Logout',
      'Are you sure you want to logout?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Logout', style: 'destructive', onPress: performLogout },
      ],
      { cancelable: true }
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" backgroundColor={PURPLE} />
      <View style={styles.container}>
        <View style={styles.header}>
          <View style={styles.headerCurveContainer}>
            <Image source={assets.headerCurve} style={styles.headerCurve} resizeMode="cover" />
          </View>

          {/* logout icon on top-right */}
          <TouchableOpacity
            onPress={onLogoutPress}
            style={{
              position: 'absolute',
              right: 12,
              top: Platform.OS === 'ios' ? 36 : 20,
              padding: 8,
              zIndex: 99,
            }}
            accessibilityLabel="Logout"
            accessibilityHint="Log out of the app"
          >
            <Ionicons name="log-out-outline" size={22} color="#fff" />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {/* <View style={styles.welcomeCard}>
            <View style={styles.welcomeTextWrap}>
              <Text style={styles.welcomeSmall}>Welcome !!!</Text>
              <Text style={styles.welcomeLarge}>{site.name}</Text>
            </View>
          </View> */}

          <View style={styles.gridCard}>
            {tiles.map((t) => (
              <TouchableOpacity
                key={t.key}
                style={styles.tile}
                activeOpacity={0.75}
                onPress={() => navigateTo(t)}
              >
                <View style={styles.tileIconWrap}>
                  <Image source={t.img} style={styles.tileIcon} resizeMode="contain" />
                </View>
                <Text style={styles.tileLabel}>{t.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={{ height: 24 }} />
        </ScrollView>

        <View style={styles.footer}>
          {footerItems.map((f) => {
            const isActive = false;
            return (
              <TouchableOpacity
                key={f.key}
                style={styles.footerItem}
                onPress={() => navigateTo(f)}
                activeOpacity={0.75}
              >
                <Ionicons name={f.icon} size={22} style={isActive ? styles.footerIconActive : styles.footerIcon} />
                <Text style={isActive ? styles.footerLabelActive : styles.footerLabel}>{f.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: LIGHT_BG },
  container: { flex: 1, backgroundColor: LIGHT_BG },
  header: { height: 380 },
  headerCurveContainer: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  headerCurve: { position: 'absolute', width: width, height: 380, top: 0 },
  logo: { width: 70, height: 70 },
  content: { paddingHorizontal: 16, paddingTop: 56, paddingBottom: 90, marginTop: -40 },
  welcomeCard: {
    backgroundColor: '#fff', borderRadius: 10, padding: 16, flexDirection: 'row', alignItems: 'center',
     marginBottom: 18, elevation: 2, shadowColor: '#000', shadowOpacity: 0.06, shadowOffset: { width: 0, height: 2 }, shadowRadius: 6,
  },
  welcomeTextWrap: { flex: 1 },
  welcomeSmall: { color: '#777', fontSize: 14, marginBottom: 4 },
  welcomeLarge: { color: PURPLE, fontSize: 20, fontWeight: '700' },
  gridCard: {
    backgroundColor: '#fff', borderRadius: 10, paddingVertical: 9, paddingHorizontal: 8, elevation: 2, marginTop: 20,  
    shadowColor: '#000', shadowOpacity: 0.06, shadowOffset: { width: 0, height: 2 }, shadowRadius: 6,
    flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between',
  },
  tile: { width: (width - 16 * 2 - 32) / 2, alignItems: 'center', marginTop:5,marginBottom: 5 },
  tileIconWrap: { width: 60, height: 60, borderRadius: 12, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  tileIcon: { width: 60, height: 60 },
  tileLabel: { textAlign: 'center', color: ORANGE, fontWeight: '700', fontSize: 14, marginTop:-8,marginBottom: 8 },
  footer: {
    position: 'absolute', left: 0, right: 0, bottom: Platform.OS === 'android' ? 10 : 18, height: 64,
    marginHorizontal: 14, backgroundColor: '#fff', borderRadius: 14, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-around', elevation: 6, shadowColor: '#000', shadowOpacity: 0.08, shadowOffset: { width: 0, height: 4 }, shadowRadius: 8,
  },
  footerItem: { alignItems: 'center', justifyContent: 'center' },
  footerIconActive: { color: PURPLE }, footerLabelActive: { color: PURPLE, fontSize: 12, marginTop: 4 },
  footerIcon: { color: '#bdbdbd' }, footerLabel: { color: '#bdbdbd', fontSize: 12, marginTop: 4 },
});

export default HomeScreen;
