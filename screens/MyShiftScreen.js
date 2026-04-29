import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, Dimensions, ActivityIndicator } from 'react-native';
import { Calendar } from 'react-native-calendars';
import Header from '../components/Header';
import Footer from '../components/Footer';
import { getUserById } from '../services/api'; // adjust path
import AsyncStorage from '@react-native-async-storage/async-storage';

const { width } = Dimensions.get('window');

const MyShiftScreen = () => {
  const [selectedDate, setSelectedDate] = useState('');
  const [shiftData, setShiftData] = useState({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchShifts = async () => {
      try {
        setLoading(true);
        
        // Get logged-in user info from storage
        const storedUserData = await AsyncStorage.getItem('userData');
        const user = JSON.parse(storedUserData);
        console.log("Fetched user data11:", user);
        
        if (!user?.employeeId) {
          console.error("No employee ID found");
          setLoading(false);
          return;
        }

        const data = await getUserById(user?.employeeId);
        
        // API schedules are already date-keyed (e.g., "2025-09-25": [ ... ])
        setShiftData(data.schedules);

        // Default select today's date
        const today = new Date().toISOString().split('T')[0];
        setSelectedDate(today);

      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    fetchShifts();
  }, []);

  const shifts = shiftData[selectedDate] || [];

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#073452" />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <Header title="My Shift" />

      <View style={styles.body}>
        <Calendar
          current={selectedDate}
          onDayPress={(day) => setSelectedDate(day.dateString)}
          markedDates={{
            [selectedDate]: {
              selected: true,
              selectedColor: '#073452',
            },
          }}
          theme={{
            selectedDayBackgroundColor: '#073452',
            todayTextColor: '#073452',
            arrowColor: '#073452',
            textSectionTitleColor: '#999',
          }}
        />

        <FlatList
          data={shifts}
          keyExtractor={(item, index) => `${item.shift_id}-${index}`}
          contentContainerStyle={{ paddingBottom: 80 }}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.dateBox}>
                <Text style={styles.dayText}>
                  {new Date(selectedDate).toLocaleDateString('en-US', {
                    weekday: 'short',
                  })}
                </Text>
                <Text style={styles.dateText}>
                  {new Date(selectedDate).getDate().toString().padStart(2, '0')}
                </Text>
              </View>
              <View style={styles.shiftInfo}>
                <Text style={styles.shiftTitle}>{item.shiftName}</Text>
                <Text style={styles.timeText}>
                  🕒 {item.startTime} to {item.endTime}
                </Text>
              </View>
            </View>
          )}
          ListEmptyComponent={
            <Text style={styles.noShiftText}>No shift assigned</Text>
          }
        />
      </View>
      <View style={{ marginBottom: 5 }}> 

      <Footer />
    </View>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#fff',
  },
  body: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  card: {
    flexDirection: 'row',
    backgroundColor: '#f9f9f9',
    borderRadius: 12,
    padding: 16,
    marginTop: 12,
    elevation: 3,
  },
  dateBox: {
    alignItems: 'center',
    marginRight: 16,
    backgroundColor: '#ffece3',
    padding: 10,
    borderRadius: 8,
    width: 60,
  },
  dayText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#073452',
  },
  dateText: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  shiftInfo: {
    justifyContent: 'center',
  },
  shiftTitle: {
    fontSize: 16,
    fontWeight: '600',
  },
  timeText: {
    fontSize: 14,
    color: '#888',
    marginTop: 4,
  },
  noShiftText: {
    marginTop: 20,
    textAlign: 'center',
    color: '#999',
    fontSize: 16,
  },
});

export default MyShiftScreen;
