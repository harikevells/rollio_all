import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  Platform,
  ActivityIndicator,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { getNotifications,markNotificationAsRead } from '../services/api'; 

// import { markNotificationAsRead } from '../services/api'; // adjust path as needed
// ✅ Import your API function

const { width, height } = Dimensions.get('window');

const NotificationScreen = ({ navigation }) => {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchData = async () => {
    try {
      const data = await getNotifications();

      // Optional: format message/date/title if needed
      const formatted = data.map((item) => ({
        id: item._id,
        title: item.type === 'Leave'
          ? item.message.includes('rejected')
            ? 'Leave Rejected'
            : 'Leave Update'
          : item.type === 'Incident'
            ? 'New Incident'
            : 'Notification',
        message: item.message,
        date: new Date(item.createdAt).toLocaleDateString('en-GB'),
        read: item.isRead,
      }));

      setNotifications(formatted);
    } catch (error) {
      console.error('Notification fetch error:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

 const markAsRead = async (id) => {
  try {
    await markNotificationAsRead(id); // 🔁 API PATCH request
    setNotifications((prev) =>
      prev.map((item) => (item.id === id ? { ...item, read: true } : item))
    );
  } catch (error) {
    console.error('Failed to mark notification as read:', error);
  }
};

  const unreadCount = notifications.filter((n) => !n.read).length;

  const renderItem = ({ item }) => (
    <TouchableOpacity onPress={() => markAsRead(item.id)} style={styles.card}>
      <View style={styles.row}>
        <View
          style={[
            styles.dot,
            { backgroundColor: item.read ? '#ccc' : 'limegreen' },
          ]}
        />
        <View style={styles.textWrapper}>
          <Text style={[styles.cardTitle, !item.read && styles.bold]}>
            {item.title}
          </Text>
          <Text style={styles.message}>{item.message}</Text>
        </View>
        <Text style={styles.date}>{item.date}</Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={28} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Notifications</Text>
        <View style={{ width: 28 }} />
      </View>

      {/* Title */}
      <View style={styles.titleContainer}>
        <Text style={styles.title}>Notifications</Text>
        <Text style={styles.subTitle}>
          You have {unreadCount} unread notification
          {unreadCount !== 1 ? 's' : ''}
        </Text>
      </View>

      {/* List or Loader */}
      {loading ? (
        <ActivityIndicator size="large" color="#073452" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={{ paddingHorizontal: 16 }}
          showsVerticalScrollIndicator={false}
        />
      )}
    </View>
  );
};

export default NotificationScreen;


const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  header: {
    backgroundColor: '#F8970A',
    paddingTop: Platform.OS === 'ios' ? height * 0.07 : height * 0.08,
    paddingBottom: height * 0.03,
    paddingHorizontal: 16,
    borderBottomLeftRadius: 40,
    borderBottomRightRadius: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: {
    color: '#fff',
    fontSize: width * 0.05,
    fontWeight: '600',
  },
  titleContainer: {
    marginTop: 24,
    marginBottom: 12,
    paddingHorizontal: 16,
  },
  title: {
    fontSize: width * 0.05,
    fontWeight: 'bold',
    color: '#000',
  },
  subTitle: {
    fontSize: width * 0.037,
    color: '#555',
    marginTop: 4,
  },
  card: {
    borderBottomWidth: 0.6,
    borderColor: '#ddd',
    paddingVertical: 16,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginTop: 4,
  },
  textWrapper: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 15,
    color: '#000',
  },
  bold: {
    fontWeight: 'bold',
  },
  message: {
    marginTop: 4,
    fontSize: 13,
    color: '#444',
  },
  date: {
    fontSize: 12,
    color: '#999',
    alignSelf: 'flex-start',
    marginLeft: 6,
  },
});
