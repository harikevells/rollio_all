// screens/CheckpointDetail.js
import React from 'react';
import { View, Text, SafeAreaView, StyleSheet, TouchableOpacity } from 'react-native';

export default function CheckpointDetail({ route, navigation }) {
  const { checkpoint } = route.params || {};
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <TouchableOpacity onPress={() => navigation.goBack()} style={{ padding: 12 }}>
        <Text style={{ color: '#333' }}>Back</Text>
      </TouchableOpacity>

      <View style={{ padding: 16 }}>
        <Text style={{ fontWeight: '700', marginBottom: 8 }}>{checkpoint?.id}</Text>
        <Text>Site: {checkpoint?.site}</Text>
        <Text>Point: {checkpoint?.point}</Text>
        <Text>Latitude: {checkpoint?.latitude}</Text>
        <Text>Longitude: {checkpoint?.longitude}</Text>
        <Text>Radius: {checkpoint?.radius}</Text>
      </View>
    </SafeAreaView>
  );
}
