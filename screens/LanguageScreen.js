// screens/LanguageScreen.js
import React, { useEffect, useState } from 'react';
import {
  SafeAreaView,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Platform,
  StatusBar,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';

const LANG_KEY = 'APP_LOCALE';
const PURPLE = '#231764';
const CARD_BG = '#f6f6ff';

const LANGS = [
  { code: 'ta', label: 'தமிழ்', short: 'த' },
  { code: 'en', label: 'English', short: 'E' },
  { code: 'hi', label: 'हिन्दी', short: 'हि' },
  { code: 'kn', label: 'ಕನ್ನಡ', short: 'ಕ' },
  { code: 'ml', label: 'മലയാളം', short: 'മ' },
  { code: 'bn', label: 'বাংলা', short: 'বা' },
  { code: 'ne', label: 'नेपाली', short: 'ने' },
  { code: 'ms', label: 'Bahasa Melayu', short: 'M' },
];

export default function LanguageScreen({ navigation }) {
  const [selected, setSelected] = useState('en');

  // Load saved language
  useEffect(() => {
    (async () => {
      try {
        const saved = await AsyncStorage.getItem(LANG_KEY);
        if (saved) setSelected(saved);
      } catch (e) {
        console.log('Error loading saved language:', e);
      }
    })();
  }, []);

  // When a language is picked
  const onPick = (code) => setSelected(code);

  // Save and go back
  const onSubmit = async () => {
    try {
      await AsyncStorage.setItem(LANG_KEY, selected);
    } catch (e) {
      console.log('Error saving language:', e);
    }
    navigation.goBack();
  };

  // Each language row
  const renderRow = ({ item }) => {
    const active = item.code === selected;
    return (
      <TouchableOpacity
        style={[styles.row, active && styles.rowActive]}
        activeOpacity={0.8}
        onPress={() => onPick(item.code)}
      >
        <View style={styles.left}>
          <View style={styles.iconWrap}>
            <Text style={styles.iconText}>{item.short}</Text>
          </View>
          <Text style={styles.langLabel}>{item.label}</Text>
        </View>

        <View style={styles.chevWrap}>
          {active ? (
            <Ionicons name="checkmark" size={20} color={PURPLE} />
          ) : (
            <Ionicons name="chevron-forward" size={20} color="#777" />
          )}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar backgroundColor={PURPLE} barStyle="light-content" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={{ marginRight: 8 }}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Language</Text>
      </View>

      <View style={styles.container}>
        <Text style={styles.title}>Select Language</Text>

        <FlatList
          data={LANGS}
          keyExtractor={(i) => i.code}
          renderItem={renderRow}
          ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 24 }}
          showsVerticalScrollIndicator={false}
        />

        <TouchableOpacity style={styles.submitBtn} onPress={onSubmit} activeOpacity={0.8}>
          <Text style={styles.submitText}>Submit</Text>
        </TouchableOpacity>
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
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '700' },
  container: { flex: 1 },
  title: {
    fontSize: 22,
    fontWeight: '700',
    alignSelf: 'center',
    marginTop: 18,
    marginBottom: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 10,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#eee',
  },
  rowActive: {
    borderColor: PURPLE,
    backgroundColor: '#f8f6ff',
  },
  left: { flexDirection: 'row', alignItems: 'center' },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: 10,
    backgroundColor: CARD_BG,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  iconText: { fontSize: 18, fontWeight: '800', color: PURPLE },
  langLabel: { fontSize: 16, fontWeight: '700', color: '#111' },
  chevWrap: { marginLeft: 'auto' },
  submitBtn: {
    marginHorizontal: 32,
    marginBottom: 32,
    height: 52,
    borderRadius: 999,
    backgroundColor: PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitText: { color: '#fff', fontWeight: '700', fontSize: 16 },
});
