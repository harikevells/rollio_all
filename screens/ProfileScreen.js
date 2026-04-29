// screens/ProfileScreen.js
import React, { useEffect, useState } from 'react';
import {
  SafeAreaView,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
  StatusBar,
  ActivityIndicator,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';

const PURPLE = '#231764';
const ACCENT = '#f6a300';
const CURRENT_SITE_KEY = 'CurrentSite'; // match the login key

export default function ProfileScreen({ navigation }) {
  const [site, setSite] = useState({
    name: '',
    id: '',
    staffCount: 0,
  });
  const [loading, setLoading] = useState(true);

  const loadSite = async () => {
    setLoading(true);
    try {
      const raw = await AsyncStorage.getItem(CURRENT_SITE_KEY);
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

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar backgroundColor={PURPLE} barStyle="light-content" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={{ marginRight: 8 }}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Profile</Text>
        <View style={{ flex: 1 }} />
        <TouchableOpacity onPress={loadSite} style={{ marginRight: 12 }}>
          <Ionicons name="refresh" size={20} color="#fff" />
        </TouchableOpacity>
      </View>

      <View style={styles.container}>
        {loading ? (
          <View style={{ padding: 20, alignItems: 'center' }}>
            <ActivityIndicator size="small" color={PURPLE} />
            <Text style={{ marginTop: 8, color: '#666' }}>Loading site...</Text>
          </View>
        ) : (
          <View style={styles.card}>
            <View style={styles.row}>
              <Ionicons name="location" size={18} color={ACCENT} />
              <Text style={styles.siteText}>{site.name}</Text>

              <View style={{ flex: 1 }} />

              <Text style={styles.idText}>ID : </Text>
              <Text style={styles.idValue}>{site.id}</Text>
            </View>

            <View style={{ height: 10 }} />

            <View style={styles.row}>
              <Ionicons name="people" size={18} color={PURPLE} />
              <Text style={styles.staffText}> Staff Count : </Text>
              <Text style={styles.staffVal}>{site.staffCount}</Text>
            </View>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#fff' },
  header: {
    height: 92,
    backgroundColor: PURPLE,
    paddingTop: Platform.OS === 'ios' ? 36 : 20,
    paddingHorizontal: 12,
    alignItems: 'center',
    flexDirection: 'row',
  },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '700' },

  container: { flex: 1, padding: 16 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 16,
    borderWidth: 1,
    borderColor: '#eee',
    shadowColor: '#000',
    shadowOpacity: 0.04,
    elevation: 2,
  },

  row: { flexDirection: 'row', alignItems: 'center' },
  siteText: { fontSize: 16, fontWeight: '800', color: PURPLE, marginLeft: 8 },
  idText: { color: '#444', marginRight: 4, fontWeight: '700' },
  idValue: { color: '#2ecc71', fontWeight: '700' },
  staffText: { marginLeft: 2, color: '#444', fontWeight: '700' },
  staffVal: { color: PURPLE, fontWeight: '800' },
});
