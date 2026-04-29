import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image } from 'react-native';

export default function FaceVerifiedScreen({ route, navigation }) {
  const { data } = route.params;

  return (
    <View style={styles.container}>
      <Image
        source={{ uri: 'https://cdn-icons-png.flaticon.com/512/190/190411.png' }}
        style={{ width: 60, height: 60, marginBottom: 20 }}
      />
      <Text style={styles.title}>Face Verified</Text>
      <Text style={styles.subtitle}>
        Face verification complete. Welcome {data?.employee_name}!
      </Text>
      <TouchableOpacity style={styles.btn} onPress={() => navigation.replace('HomeScreen')}>
        <Text style={styles.btnText}>Get Started</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff', padding: 20 },
  title: { fontSize: 22, fontWeight: 'bold', marginBottom: 5 },
  subtitle: { fontSize: 14, color: '#6B7280', textAlign: 'center', marginBottom: 30 },
  btn: { backgroundColor: '#1E293B', paddingVertical: 15, paddingHorizontal: 40, borderRadius: 10 },
  btnText: { color: '#fff', fontSize: 16 }
});
