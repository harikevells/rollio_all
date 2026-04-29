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
import { useNavigation } from '@react-navigation/native';

const { width, height } = Dimensions.get('window');

const Header = ({ title }) => {
  const navigation = useNavigation();

  const handleBack = () => {
    navigation.goBack();
  };
    const goToTasks = () => {
    navigation.navigate('Payslip'); // 👈 Add your Task screen route name here
  };

  // const goToCalendar = () => {
  //   navigation.navigate('MyShift'); // 🔁 Replace with your actual route name
  // };

  const goToNotifications = () => {
    navigation.navigate('Notifications');
  };

  return (
    <View style={styles.header}>
      <TouchableOpacity onPress={handleBack}>
        <Ionicons name="arrow-back" size={28} color="#fff" />
      </TouchableOpacity>

      <Text style={styles.title}>{title}</Text>

      <View style={styles.rightIcons}>
        {/* <TouchableOpacity onPress={goToCalendar} style={styles.iconSpacing}>
          <Ionicons name="calendar-outline" size={26} color="#fff" />
        </TouchableOpacity> */}
          {/* <TouchableOpacity onPress={goToTasks} style={styles.iconSpacing}>
          <Ionicons name="wallet-outline" size={26} color="#fff" /> 
        </TouchableOpacity> */}

        <TouchableOpacity onPress={goToNotifications}>
          <Ionicons name="notifications-outline" size={26} color="#fff" />
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    backgroundColor: '#F8970A',
    paddingTop: Platform.OS === 'ios' ? height * 0.10 : height * 0.08,
    paddingBottom: height * 0.025,
    paddingHorizontal: width * 0.04,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    color: '#fff',
    fontSize: width * 0.05,
    fontWeight: '600',
  },
  rightIcons: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconSpacing: {
    marginRight: 16,
  },
});

export default Header;
