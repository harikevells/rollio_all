// screens/CheckpointScreen.js
import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  View,
  Text,
  SafeAreaView,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  TextInput,
  Platform,
  StatusBar,
  ActivityIndicator,
  RefreshControl,
  Image,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getSiteClockingPoints } from '../services/api';

const PURPLE = '#231764';
const BG = '#fff';
const BORDER = '#e6e6ee';
const CURRENT_SITE_KEY = 'CurrentSite';

export default function CheckpointScreen({ navigation, route }) {
  const [query, setQuery] = useState('');
  const [points, setPoints] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [siteId, setSiteId] = useState(route?.params?.siteId || null);

  const loadPoints = useCallback(
    async (sid) => {
      if (!sid) {
        setError('No site selected');
        setPoints([]);
        setSummary(null);
        setLoading(false);
        return;
      }
      setError(null);
      setLoading(true);
      try {
        const { summary: summ, data } = await getSiteClockingPoints(sid);
        // Normalize each point: id, name, latitude, longitude, radius, qrCode, raw
        const normalized = (data || []).map((p) => ({
          id: p._id || p.id || '',
          pointName: p.pointName || p.point_name || p.name || '',
          siteName: p.siteName || p.site_name || '',
          siteId: p.siteId || p.site_id || sid,
          latitude: typeof p.latitude !== 'undefined' ? p.latitude : null,
          longitude: typeof p.longitude !== 'undefined' ? p.longitude : null,
          radius: p.geofencingDistance || p.radius || null,
          qrCode: p.qrCode || p.qr || null,
          raw: p,
        }));
        setPoints(normalized);
        setSummary(summ || null);
      } catch (err) {
        setError(err?.message || 'Failed to fetch clocking points');
        setPoints([]);
        setSummary(null);
      } finally {
        setLoading(false);
      }
    },
    [setPoints, setSummary]
  );

  // init: read siteId from route or AsyncStorage
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        if (route?.params?.siteId) {
          setSiteId(route.params.siteId);
          await loadPoints(route.params.siteId);
          return;
        }
        const raw = await AsyncStorage.getItem(CURRENT_SITE_KEY);
        if (!mounted) return;
        if (raw) {
          try {
            const parsed = JSON.parse(raw);
            const sid = parsed?.id || parsed?.site_id || parsed?.siteId || null;
            if (sid) {
              setSiteId(sid);
              await loadPoints(sid);
              return;
            }
          } catch {
            // legacy plain string site name — no id available
          }
        }
        setLoading(false);
        setError('No site selected');
      } catch (e) {
        console.warn('CheckpointScreen init error', e);
        setError('Initialization failed');
        setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [route?.params?.siteId, loadPoints]);

  const onRefresh = useCallback(async () => {
    if (!siteId) return;
    setRefreshing(true);
    try {
      await loadPoints(siteId);
    } finally {
      setRefreshing(false);
    }
  }, [siteId, loadPoints]);

  // search filter
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return points;
    return points.filter(
      (p) =>
        (p.id || '').toLowerCase().includes(q) ||
        (p.pointName || '').toLowerCase().includes(q) ||
        (p.siteName || '').toLowerCase().includes(q)
    );
  }, [query, points]);

  const renderCard = ({ item }) => (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.8}
      onPress={() => navigation.navigate('CheckpointDetail', { checkpoint: item })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>{item.pointName || item.id}</Text>

          <View style={styles.rowEven}>
            <View style={styles.col}>
              <Text style={styles.label}>Site</Text>
              <Text style={styles.value}>{item.siteName}</Text>
            </View>

            <View style={styles.vertSeparator} />

            <View style={styles.col}>
              <Text style={styles.label}>Point</Text>
              <Text style={styles.value}>{item.pointName}</Text>
            </View>
          </View>

          <View style={styles.metricsRow}>
            <View style={styles.metricCol}>
              <Text style={styles.label}>Latitude</Text>
              <Text style={styles.smallValue}>{item.latitude ?? '—'}</Text>
            </View>

            <View style={styles.metricCol}>
              <Text style={styles.label}>Longitude</Text>
              <Text style={styles.smallValue}>{item.longitude ?? '—'}</Text>
            </View>

            <View style={styles.metricCol}>
              <Text style={styles.label}>Radius (m)</Text>
              <Text style={styles.smallValue}>{item.radius ?? '—'}</Text>
            </View>
          </View>
        </View>

        {/* optional small QR preview if present */}
        {item.qrCode ? (
          <Image
            source={{ uri: item.qrCode }}
            style={{ width: 64, height: 64, marginLeft: 10, borderRadius: 6 }}
            resizeMode="contain"
          />
        ) : null}
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" backgroundColor={PURPLE} />
      <View style={styles.header}>
        <TouchableOpacity style={styles.back} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Check point</Text>
      </View>

      <View style={styles.container}>
        <View style={styles.cardWrap}>
          <View style={styles.searchBox}>
            <Ionicons name="search" size={18} color="#777" style={{ marginRight: 10 }} />
            <TextInput
              placeholder="Search checkpoint or site"
              placeholderTextColor="#999"
              style={styles.searchInput}
              value={query}
              onChangeText={setQuery}
              returnKeyType="search"
            />
          </View>

          {loading ? (
            <View style={{ padding: 20, alignItems: 'center' }}>
              <ActivityIndicator size="small" color={PURPLE} />
              <Text style={{ marginTop: 8, color: '#666' }}>Loading checkpoints...</Text>
            </View>
          ) : error ? (
            <View style={{ padding: 20, alignItems: 'center' }}>
              <Text style={{ color: 'red' }}>{error}</Text>
              <TouchableOpacity onPress={onRefresh} style={{ marginTop: 12 }}>
                <Text style={{ color: PURPLE }}>Try again</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <FlatList
              data={filtered}
              keyExtractor={(i) => i.id || i.pointName || Math.random().toString()}
              renderItem={renderCard}
              ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
              contentContainerStyle={{ paddingBottom: 120 }}
              showsVerticalScrollIndicator={false}
              refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
              ListEmptyComponent={() => (
                <View style={{ padding: 20, alignItems: 'center' }}>
                  <Text style={{ color: '#666' }}>No checkpoints found</Text>
                </View>
              )}
            />
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f6f6f8' },
  header: {
    height: 92,
    backgroundColor: PURPLE,
    paddingTop: Platform.OS === 'ios' ? 36 : 20,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  back: { marginRight: 8 },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '700' },

  container: { flex: 1, padding: 12 },
  cardWrap: {
    backgroundColor: BG,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1.5,
    borderColor: PURPLE,
  },

  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderColor: BORDER,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 16,
    backgroundColor: '#fff',
  },
  searchInput: { flex: 1, fontSize: 14, color: '#222' },

  card: {
    paddingVertical: 14,
    paddingHorizontal: 8,
    backgroundColor: '#fff',
    borderRadius: 8,
    borderWidth: 0.6,
    borderColor: '#eee',
  },
  cardTitle: { color: PURPLE, fontWeight: '800', marginBottom: 8 },

  rowEven: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  col: { flex: 1 },
  label: { color: '#333', fontSize: 12, fontWeight: '700', marginBottom: 4 },
  value: { color: '#222', fontSize: 14 },
  vertSeparator: { width: 1, height: '100%', backgroundColor: '#e6e6e6', marginHorizontal: 12 },

  metricsRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  metricCol: { flex: 1, alignItems: 'flex-start' },
  smallValue: { color: '#777', marginTop: 4 },
});
