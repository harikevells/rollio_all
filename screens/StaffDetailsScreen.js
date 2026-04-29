// screens/StaffDetailsScreen.js
import React from 'react';
import {
  View,
  Text,
  SafeAreaView,
  StyleSheet,
  TouchableOpacity,
  Image,
  ScrollView,
  Platform,
  StatusBar,
  TextInput,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';

const PURPLE = '#231764';

export default function StaffDetailsScreen({ navigation, route }) {
  const { staff } = route.params || {};
  // if no staff passed, show minimal message
  if (!staff) {
    return (
      <SafeAreaView style={{ flex: 1 }}>
        <Text>No staff data</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar backgroundColor={PURPLE} barStyle="light-content" />
      <View style={styles.header}>
        <TouchableOpacity style={styles.back} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Staff Details</Text>
      </View>

      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.avatarWrap}>
          {/* If you have an avatar url use Image source={{uri: staff.avatar}} */}
          <View style={styles.avatarCircle}>
            <Image
              source={require('../assets/iconProfile.png')}
              style={styles.avatar}
              resizeMode="cover"
            />
            <TouchableOpacity style={styles.editBtn}>
              <Ionicons name="pencil" size={16} color="#fff" />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.form}>
          <Text style={styles.label}>Staff Id</Text>
          <TextInput style={styles.input} value={staff.id} editable={false} />

          <Text style={styles.label}>Staff Name</Text>
          <TextInput style={styles.input} value={staff.name} editable={false} />

          <View style={styles.row}>
            <View style={{ flex: 1, marginRight: 8 }}>
              <Text style={styles.label}>Gender</Text>
              <TextInput style={styles.input} value={staff.gender} editable={false} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Contact number</Text>
              <TextInput style={styles.input} value={staff.contact} editable={false} />
            </View>
          </View>

          <View style={styles.row}>
            <View style={{ flex: 1, marginRight: 8 }}>
              <Text style={styles.label}>Nationality</Text>
              <TextInput style={styles.input} value={staff.nationality} editable={false} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Religion</Text>
              <TextInput style={styles.input} value={staff.religion} editable={false} />
            </View>
          </View>

          <Text style={styles.label}>Emergency Contact number</Text>
          <TextInput style={styles.input} value={staff.emergencyContact} editable={false} />

          <Text style={styles.label}>Address</Text>
          <TextInput
            style={[styles.input, { height: 100, textAlignVertical: 'top' }]}
            value={staff.address}
            editable={false}
            multiline
          />

          <TouchableOpacity style={styles.doneBtn} onPress={() => navigation.goBack()}>
            <Text style={styles.doneText}>Done</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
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
  back: { marginRight: 8 },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '700' },

  container: { padding: 16, paddingBottom: 40 },
  avatarWrap: { alignItems: 'center', marginTop: 8, marginBottom: 8 },
  avatarCircle: { width: 120, height: 120, borderRadius: 60, backgroundColor: '#eee', alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 120, height: 120, borderRadius: 60 },
  editBtn: {
    position: 'absolute',
    right: -6,
    bottom: -6,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
  },

  form: { marginTop: 16 },
  label: { color: '#666', fontSize: 12, marginBottom: 6, fontWeight: '700' },
  input: {
    borderWidth: 1,
    borderColor: '#eee',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
    backgroundColor: '#fafafa',
    color: '#222',
  },

  row: { flexDirection: 'row' },

  doneBtn: {
    marginTop: 8,
    backgroundColor: PURPLE,
    height: 48,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 12,
    marginBottom: 24,
  },
  doneText: { color: '#fff', fontWeight: '700' },
});
