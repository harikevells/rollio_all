import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  Dimensions,
  Platform,
  Image,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';

const { height, width } = Dimensions.get('window');

/**
 * LocationDisclosureScreen
 * 
 * Prominent Disclosure Screen for Background Location Access
 * Required by Google Play Store Policy
 * Must be shown BEFORE requesting location permission
 */
const LocationDisclosureScreen = ({ onAccept, onDeny }) => {
  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={true}>
        {/* Header Section */}
        <View style={styles.headerSection}>
          <View style={styles.iconContainer}>
            <Ionicons name="location-outline" size={60} color="#FF6B35" />
          </View>
          <Text style={styles.mainTitle}>Location Access Required</Text>
          <Text style={styles.subtitle}>
            Why we need your location
          </Text>
        </View>

        {/* Information Section */}
        <View style={styles.infoSection}>
          <Text style={styles.sectionHeader}>📍 What We'll Use Your Location For:</Text>
          
          <View style={styles.bulletItem}>
            <Ionicons name="checkmark-circle" size={24} color="#28A745" />
            <View style={styles.bulletContent}>
              <Text style={styles.bulletTitle}>Real-Time Attendance Tracking</Text>
              <Text style={styles.bulletDesc}>
                Automatically verify your check-in and check-out when you're at your work location
              </Text>
            </View>
          </View>

          <View style={styles.bulletItem}>
            <Ionicons name="checkmark-circle" size={24} color="#28A745" />
            <View style={styles.bulletContent}>
              <Text style={styles.bulletTitle}>Geofence Monitoring</Text>
              <Text style={styles.bulletDesc}>
                Monitor when you enter and exit your designated work site
              </Text>
            </View>
          </View>

          <View style={styles.bulletItem}>
            <Ionicons name="checkmark-circle" size={24} color="#28A745" />
            <View style={styles.bulletContent}>
              <Text style={styles.bulletTitle}>Safety & Security</Text>
              <Text style={styles.bulletDesc}>
                Help detect suspicious activity and ensure employee safety
              </Text>
            </View>
          </View>

          {/* Important Rules */}
          <View style={styles.rulesContainer}>
            <Text style={styles.sectionHeader}>⚠️ Important Policy:</Text>
            
            <View style={styles.ruleItem}>
              <Ionicons name="checkmark" size={20} color="#28A745" />
              <Text style={styles.ruleText}>✅ Location data is securely stored</Text>
            </View>

            <View style={styles.ruleItem}>
              <Ionicons name="checkmark" size={20} color="#28A745" />
              <Text style={styles.ruleText}>✅ Data is NOT shared with third parties</Text>
            </View>

            <View style={styles.ruleItem}>
              <Ionicons name="close" size={20} color="#E74739" />
              <Text style={styles.ruleText}>❌ Does NOT track everywhere you go</Text>
            </View>

            <View style={styles.ruleItem}>
              <Ionicons name="checkmark" size={20} color="#28A745" />
              <Text style={styles.ruleText}>✅ Background location access is used ONLY when monitoring your work location</Text>
            </View>
          </View>

          {/* Technical Details */}
          <View style={styles.technicalSection}>
            <Text style={styles.sectionHeader}>🔒 Technical Details:</Text>
            <Text style={styles.technicalText}>
              We collect your location data to provide real-time tracking even when the app is closed. This helps us monitor your safety and detect suspicious activity.
            </Text>
            <Text style={styles.technicalText}>
              Your location data is securely stored and not shared with third parties. You can revoke this permission anytime in Settings.
            </Text>
          </View>
        </View>

        {/* Bottom CTA Buttons */}
        <View style={styles.ctaContainer}>
          <TouchableOpacity
            style={[styles.button, styles.denyButton]}
            onPress={onDeny}
            activeOpacity={0.7}
          >
            <Ionicons name="close" size={20} color="#666" style={styles.buttonIcon} />
            <Text style={styles.denyButtonText}>Not Now</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.button, styles.acceptButton]}
            onPress={onAccept}
            activeOpacity={0.7}
          >
            <Ionicons name="checkmark" size={20} color="#FFF" style={styles.buttonIcon} />
            <Text style={styles.acceptButtonText}>Allow Location Access</Text>
          </TouchableOpacity>
        </View>

        {/* Disclaimer */}
        <View style={styles.disclaimerSection}>
          <Text style={styles.disclaimerText}>
            By tapping "Allow Location Access", you agree to enable background location tracking for work attendance purposes. You can manage location permissions anytime in your device settings.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 30,
  },
  
  // Header
  headerSection: {
    alignItems: 'center',
    marginBottom: 30,
  },
  iconContainer: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: 'rgba(255, 107, 53, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  mainTitle: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#1A1A1A',
    marginBottom: 8,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
  },

  // Info Section
  infoSection: {
    marginBottom: 20,
  },
  sectionHeader: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1A1A1A',
    marginBottom: 15,
    marginTop: 10,
  },

  // Bullet points
  bulletItem: {
    flexDirection: 'row',
    marginBottom: 15,
    alignItems: 'flex-start',
  },
  bulletContent: {
    marginLeft: 12,
    flex: 1,
  },
  bulletTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1A1A1A',
    marginBottom: 4,
  },
  bulletDesc: {
    fontSize: 13,
    color: '#666',
    lineHeight: 18,
  },

  // Rules
  rulesContainer: {
    backgroundColor: '#F5F5F5',
    borderRadius: 10,
    padding: 15,
    marginTop: 20,
    marginBottom: 15,
    borderLeftWidth: 4,
    borderLeftColor: '#FF6B35',
  },
  ruleItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  ruleText: {
    marginLeft: 10,
    fontSize: 13,
    color: '#1A1A1A',
    flex: 1,
  },

  // Technical
  technicalSection: {
    backgroundColor: '#F0F8FF',
    borderRadius: 10,
    padding: 15,
    marginBottom: 20,
    borderLeftWidth: 4,
    borderLeftColor: '#2196F3',
  },
  technicalText: {
    fontSize: 13,
    color: '#1A1A1A',
    lineHeight: 18,
    marginBottom: 10,
  },

  // CTA Buttons
  ctaContainer: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 20,
  },
  button: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 50,
  },
  buttonIcon: {
    marginRight: 8,
  },
  denyButton: {
    backgroundColor: '#F0F0F0',
    borderWidth: 1,
    borderColor: '#DDD',
  },
  denyButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
  },
  acceptButton: {
    backgroundColor: '#FF6B35',
    shadowColor: '#FF6B35',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5,
  },
  acceptButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  // Disclaimer
  disclaimerSection: {
    backgroundColor: '#FFF5F0',
    borderRadius: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FFE0CC',
  },
  disclaimerText: {
    fontSize: 12,
    color: '#666',
    lineHeight: 16,
    textAlign: 'center',
  },
});

export default LocationDisclosureScreen;
