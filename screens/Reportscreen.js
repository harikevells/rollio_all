import React, { useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  Platform,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';

import IncidentReport from './IncidentReportScreen';
import OverallReport from './OverallReportScreen';

const { width, height } = Dimensions.get('window');

const ReportScreen = () => {
  const navigation = useNavigation();
  const [selectedTab, setSelectedTab] = useState('incident');

  const isNavigatingRef = useRef(false);

  const handleBack = useCallback(() => {
    if (!isNavigatingRef.current) {
      isNavigatingRef.current = true;
      navigation.goBack();
      setTimeout(() => {
        isNavigatingRef.current = false;
      }, 500);
    }
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: '#fff' }}>
      {/* Header */}
      <View style={styles.headerContainer}>
        <View style={styles.topRow}>
          <TouchableOpacity onPress={handleBack} style={styles.backButton}>
            <Ionicons name="arrow-back" size={26} color="#fff" />
          </TouchableOpacity>

          <Text style={styles.headerTitle}>Report</Text>

          <View style={styles.rightIcons}>
            {/* <TouchableOpacity style={styles.iconCircle}>
              <Ionicons name="calendar-outline" size={20} color="#073452" />
            </TouchableOpacity> */}
            <TouchableOpacity style={styles.iconCircle}>
              <Ionicons name="notifications-outline" size={20} color="#073452" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Tabs */}
        <View style={styles.tabRow}>
          <TouchableOpacity onPress={() => setSelectedTab('incident')}>
            <Text
              style={[
                styles.tabText,
                selectedTab === 'incident' ? styles.activeTab : styles.inactiveTab,
              ]}
            >
              Incident Report
            </Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={() => setSelectedTab('summary')}>
            <Text
              style={[
                styles.tabText,
                selectedTab === 'summary' ? styles.activeTab : styles.inactiveTab,
              ]}
            >
              Overall Report
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Body (center area) */}
      <View style={{ flex: 1 }}>
        {selectedTab === 'incident' ? <IncidentReport /> : <OverallReport />}
      </View>

      {/* Bottom tab bar already exists, so no need to add */}
    </View>
  );
};

export default ReportScreen;

const styles = StyleSheet.create({
  headerContainer: {
    backgroundColor: '#F8970A',
    paddingTop: Platform.OS === 'ios' ? height * 0.08 : height * 0.07,
    paddingBottom: 15,
    paddingHorizontal: 15,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  backButton: {
    padding: 5,
  },
  headerTitle: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '600',
    marginLeft: -30,
  },
  rightIcons: {
    flexDirection: 'row',
    gap: 10,
  },
  iconCircle: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 6,
  },
  tabRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: 20,
    paddingHorizontal: 10,
    marginBottom: -10,
  },
  tabText: {
    fontSize: 16,
    fontWeight: '600',
  },
  activeTab: {
    color: '#fff',
    textDecorationLine: 'underline',
  },
  inactiveTab: {
    color: '#ffd6c2',
  },
});
