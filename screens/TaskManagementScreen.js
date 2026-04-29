import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, Dimensions, ActivityIndicator,TouchableOpacity } from 'react-native';
import { Calendar } from 'react-native-calendars';
import Ionicons from 'react-native-vector-icons/Ionicons';
import Header from '../components/Header';
import Footer from '../components/Footer';
import { getTasksByUserId } from '../services/api'; // Adjust path
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation } from '@react-navigation/native';

import { getTaskMappingsByDate } from '../services/api'; 
const { width } = Dimensions.get('window');

const TaskManagementScreen = () => {
  const [selectedDate, setSelectedDate] = useState('');
  const [taskData, setTaskData] = useState({});
  const [loading, setLoading] = useState(true);

  const navigation = useNavigation();
  useEffect(() => {
  const fetchTasks = async () => {
    try {
      setLoading(true);

      // fetch API (no need to pass date)
      const data = await getTaskMappingsByDate();
console.log("Fetched task data:000", data);
      if (data?.tasks) {
        setTaskData(data.tasks);
      } else {
        setTaskData({});
      }

      // set today's date
      const today = new Date().toISOString().split('T')[0];
      setSelectedDate(today);

    } catch (err) {
      console.error("Task fetch error:", err);
    } finally {
      setLoading(false);
    }
  };

  fetchTasks();
}, []);

  useEffect(() => {
    const fetchTasks = async () => {
      try {
        setLoading(true);

        const storedUserData = await AsyncStorage.getItem('userData');
        const user = JSON.parse(storedUserData);

        if (!user?.employeeId) {
          console.error("No employee ID found");
          setLoading(false);
          return;
        }

//         // const data = await getTasksByUserId(user?.employeeId);
//         const data = {
//   "tasks": {
//     "2025-08-02": [
//       {
//         "taskId": "68a96f8aecd02b52b6c94d0e",
//         "taskName": "Task 1",
//         "site": "Kevell Corp",
//         "shift": "Shift 1 (9.00 AM - 7.00 PM)",
//         "status": "completed"
//       },
//       {
//         "taskId": "68a96f8aecd02b52b6c94d0e",
//         "taskName": "Task 2",
//         "site": "Kevells",
//         "shift": "Shift 1 (9.00 AM - 7.00 PM)",
//         "status": "pending"
//       }
//     ],
//     "2025-08-03": [
//       {
//         "taskId": 3,
//         "taskName": "Task 3",
//         "site": "Kevell Corp",
//         "shift": "Shift 2 (7.00 PM - 3.00 AM)",
//         "status": "missed"
//       }
//     ],
//     "2025-08-05": [
//       {
//         "taskId": 4,
//         "taskName": "Task 4",
//         "site": "Kevells",
//         "shift": "Shift 1 (9.00 AM - 7.00 PM)",
//         "status": "pending"
//       },
//       {
//         "taskId": 5,
//         "taskName": "Task 5",
//         "site": "Kevell Corp",
//         "shift": "Shift 2 (7.00 PM - 3.00 AM)",
//         "status": "completed"
//       }
//     ]
//   }
// }




//         // Assuming API returns { "2025-08-20": [ {taskId, taskName, site, shift, status}, ... ] }
//         setTaskData(data.tasks);

        const today = new Date().toISOString().split('T')[0];
        setSelectedDate(today);

      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    fetchTasks();
  }, []);

  const tasks = taskData[selectedDate] || [];

  const renderStatusIcon = (status) => {
    switch (status) {
      case 'completed':
        return <Ionicons name="checkmark-circle" size={20} color="green" />;
      case 'pending':
        return <Ionicons name="remove-circle" size={20} color="orange" />;
      case 'missed':
        return <Ionicons name="close-circle" size={20} color="red" />;
      default:
        return <Ionicons name="time" size={20} color="gray" />;
    }
  };

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#073452" />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <Header title="Task" />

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
  data={tasks}
  keyExtractor={(item, index) => `${item.taskId}-${index}`}
  contentContainerStyle={{ paddingBottom: 80 }}
  renderItem={({ item, index }) => (
    <TouchableOpacity
      onPress={() => navigation.navigate('TaskDetail', { task: item })}
    >
      {console.log('Rendering Task:', item)}
      <View style={styles.taskCard}>
        <View style={styles.taskHeader}>
          <Text style={styles.taskTitle}>{ `Task ${index + 1}`}</Text>
          {renderStatusIcon(item.status)}
        </View>
        <Text style={styles.taskText}>
          <Text style={styles.bold}>Site : </Text>{item.taskName}
        </Text>
        <Text style={styles.taskText}>
          <Text style={styles.bold}>Shift : </Text>{item.shift}
        </Text>
      </View>
    </TouchableOpacity>
  )}
  ListEmptyComponent={
    <Text style={styles.noTaskText}>No tasks assigned</Text>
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
  taskCard: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 14,
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#eee',
    elevation: 2,
  },
  taskHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  taskTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#073452',
  },
  taskText: {
    fontSize: 14,
    marginTop: 2,
    color: '#333',
  },
  bold: {
    fontWeight: '600',
  },
  noTaskText: {
    marginTop: 20,
    textAlign: 'center',
    color: '#999',
    fontSize: 16,
  },
});

export default TaskManagementScreen;
