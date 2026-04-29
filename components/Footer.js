import React, { useEffect, useState } from 'react';
import { View, StyleSheet, TouchableOpacity, Text } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { useNavigation, useRoute } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const Footer = () => {
  const navigation = useNavigation();
  const route = useRoute(); // Get current route
  const [role, setrole] = useState('');

  const currentRoute = route.name;

  useEffect(() => {

    const runVerification = async () => {
      try {
        const userData = await AsyncStorage.getItem('userData');
        const user = JSON.parse(userData);
        setrole(user.role);
        console.log('User role in footer:', user.role);
      } catch (error) {

      } finally {

      }
    }
    runVerification();
  }, [])


  return (
    <View style={styles.footer}>
      <FooterTab
        icon="home-outline"
        label="Home"
        onPress={() => {
          if (currentRoute !== 'Home') {
            navigation.navigate('Home');
          }
          // If already on Home, do nothing (prevents remount/reset)
        }}
        active={currentRoute === 'Home'}
      />
      <FooterTab
        icon="calendar-outline"
        label="Attendance"
        onPress={() => navigation.navigate('Attendance')}
        active={currentRoute === 'Attendance'}
      />
      <FooterTab
        icon="bar-chart-outline"
        label="Report"
        onPress={() => navigation.navigate('Report')}
        active={currentRoute === 'Report'}
      />
      <FooterTab
        icon="document-text-outline"
        label="Leave"
        onPress={() => navigation.navigate('Leave')}
        active={currentRoute === 'Leave'}
      />
      {/* <FooterTab
          icon="qr-code-outline"
          label="Tasks"
          onPress={() => navigation.navigate('TaskScreen')}
          active={currentRoute === 'TaskScreen'}
        /> */}
      <FooterTab
        icon="qr-code-outline"
        label="Clocking"
        onPress={() => navigation.navigate('ClockingListScreen')}
        active={currentRoute === 'ClockingListScreen'}
      />
      {role === "manager" || role == "supervisor" ? <FooterTab
        icon="location-outline"
        label="Points"
        onPress={() => navigation.navigate('ClockingScreenList')}
        active={currentRoute === 'ClockingScreenList'}
      /> : <></>}

    </View>
    // <View style={styles.footer}>
    //   <FooterTab
    //     icon="home-outline"
    //     label="Home"
    //     onPress={() => {
    //       if (currentRoute !== 'Home') {
    //         navigation.navigate('Home');
    //       }
    //     }}
    //     active={currentRoute === 'Home'}
    //   />

    //   <FooterTab
    //     icon="calendar-outline"
    //     label="Attendance"
    //     onPress={() => navigation.navigate('Attendance')}
    //     active={currentRoute === 'Attendance'}
    //   />

    //   <FooterTab
    //     icon="document-text-outline"
    //     label="Leave"
    //     onPress={() => navigation.navigate('Leave')}
    //     active={currentRoute === 'Leave'}
    //   />

    //   {/* Only show Site tab if role matches */}
    //   {(role === 'manager' || role === 'supervisor' || role === 'admin') && (
    //     <FooterTab
    //       icon="map-outline"
    //       label="Site"
    //       onPress={() => navigation.navigate('SiteList')}
    //       active={
    //         currentRoute === 'SiteList' ||
    //         currentRoute === 'SiteCreation' ||
    //         currentRoute === 'SiteMapLocation'
    //       }
    //     />
    //   )}
    // </View>

  );
};

const FooterTab = ({ icon, label, active, onPress }) => (
  <TouchableOpacity style={styles.tab} onPress={onPress}>
    <Icon name={icon} size={24} color={active ? '#073452' : '#666'} />
    <Text style={[styles.label, active && { color: '#073452', fontWeight: 'bold' }]}>{label}</Text>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  footer: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderTopColor: '#eee',
    borderTopWidth: 1,
    paddingVertical: 10,
    justifyContent: 'space-around',

    // 🔥 pin at bottom
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    // height:60
  },

  tab: {
    alignItems: 'center',
  },
  label: {
    fontSize: 12,
    color: '#666',
    marginTop: 4,
  },
});

export default Footer;
