import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  Dimensions,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useCallback, useRef } from 'react';

const { width, height } = Dimensions.get('window');
const ReportHeader = () => {
const isNavigatingRef = useRef(false);
 
  const navigation = useNavigation();
  const route = useRoute();

const handleBack = useCallback(() => {
  if (!isNavigatingRef.current) {
    isNavigatingRef.current = true;
    navigation.goBack();

    // Reset after short delay
    setTimeout(() => {
      isNavigatingRef.current = false;
    }, 500);
  }
}, []);

  const isActive = (tabName) => route.name === tabName;

  const goToTab = (tabName) => {
    if (route.name !== tabName) {
      navigation.navigate(tabName);
    }
  };

  return (
    <View style={styles.headerContainer}>
      <View style={styles.topRow}>
       <TouchableOpacity onPress={handleBack} style={styles.backButton}>
  <Ionicons name="arrow-back" size={26} color="#fff" />
</TouchableOpacity>

        <Text style={styles.headerTitle}>Report</Text>

        <View style={styles.rightIcons}>
          <TouchableOpacity onPress={() => navigation.navigate('MyShift')} style={styles.iconCircle}>
            <Ionicons name="calendar-outline" size={20} color="#073452" />
          </TouchableOpacity>

          <TouchableOpacity onPress={() => navigation.navigate('Notifications')} style={styles.iconCircle}>
            <Ionicons name="notifications-outline" size={20} color="#073452" />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.tabRow}>
        <TouchableOpacity
          onPress={() => goToTab('IncidentReport')}
          style={styles.tabItem}
        >
          <Text
            style={[
              styles.tabText,
              isActive('IncidentReport') ? styles.activeTab : styles.inactiveTab,
            ]}
          >
            Incident Report
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => goToTab('OverallReport')}
          style={styles.tabItem}
        >
          <Text
            style={[
              styles.tabText,
              isActive('OverallReport') ? styles.activeTab : styles.inactiveTab,
            ]}
          >
            Overall Report
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  headerContainer: {
    backgroundColor: '#F8970A',
    paddingTop: Platform.OS === 'ios' ? height * 0.09 : height * 0.08,
    paddingBottom: height * 0.02,
    paddingHorizontal: width * 0.05,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '600',
    marginLeft: -width * 0.1,
  },
  rightIcons: {
    flexDirection: 'row',
    gap: 10,
  },
  iconCircle: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 6,
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 2,
    shadowOffset: { width: 1, height: 1 },
  },
  tabRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 25,
    paddingHorizontal: 5,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
  },
  tabText: {
    fontSize: 14,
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

export default ReportHeader;
