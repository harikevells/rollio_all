import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  Dimensions,
  Alert, 
  ActivityIndicator, 
  Platform, 
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation, useFocusEffect } from '@react-navigation/native'; 

// --- IMPORT REQUIRED COMPONENTS AND API ---
import Header from '../components/Header';
import { fetchSitesList, removeSite } from '../services/api'; 

const SCREEN_HEIGHT = Dimensions.get('window').height;
const FOOTER_HEIGHT = 65; 
import Footer from '../components/Footer'; // Adjust path as necessary


// --- PLACEHOLDER FOOTER ---
// const Footer = () => {
//   const navigation = useNavigation();
//   const FooterTab = ({ icon, label, onPress, active }) => (
//     <TouchableOpacity style={premiumStyles.tab} onPress={onPress}>
//       <Icon name={icon} size={24} color={active ? '#073452' : '#95A5A6'} />
//       <Text style={[premiumStyles.label, active && { color: '#073452', fontWeight: 'bold' }]}>{label}</Text>
//     </TouchableOpacity>
//   );

//   return (
//     <View style={premiumStyles.appFooter}>
//       <FooterTab icon="home" label="Home" onPress={() => navigation.navigate('Home')} active={false} />
//       <FooterTab icon="chart-bar" label="Report" onPress={() => navigation.navigate('Report')} active={false} />
//       <FooterTab icon="credit-card" label="Payslip" onPress={() => navigation.navigate('Payslip')} active={false} />
//       <FooterTab icon="map-marker-radius" label="Site" onPress={() => navigation.navigate('SiteList')} active={true} />
//     </View>
//   );
// };
// --- END: PLACEHOLDER FOOTER ---


const SiteListScreen = () => {
  const navigation = useNavigation();
  const [expandedId, setExpandedId] = useState(null);
  const [sites, setSites] = useState([]); 
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadSites = async () => {
    if (!sites.length) setLoading(true); 
    setRefreshing(true);
    try {
      const data = await fetchSitesList();
      
      const mappedSites = data.map(site => ({
        id: site._id,
        name: site.sitename || site.siteName, 
        lat: String(site.latitude),
        long: String(site.longitude),
        radius: String(site.geofencingdistance || site.geofencingDistance), 
        boundaries: Array.isArray(site.boundary) ? site.boundary.map((b, index) => ({
             id: `${site._id}-${index}`, 
             lat: String(b.latitude),
             long: String(b.longitude),
         })) : [],
      }));
      setSites(mappedSites);
    } catch (error) {
      console.error('Failed to load sites:', error);
      Alert.alert('Error', 'Failed to fetch sites list. Please check your network or API service.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      loadSites();
      return () => {};
    }, [])
  );

  const toggleExpand = (id) => {
    setExpandedId(expandedId === id ? null : id);
  };

  const handleAddSite = () => navigation.navigate('SiteCreation', { siteToEdit: null });
  
  const handleEdit = (item) => {
      navigation.navigate('SiteCreation', { siteToEdit: item });
  };
  
  const handleDelete = (item) => {
    console.log('Attempting to delete site:', item);
      Alert.alert(
          'Confirm Deletion',
          `Are you sure you want to permanently delete the site: ${item.name}?`,
          [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Delete', style: 'destructive', onPress: () => confirmDelete(item.id) },
          ],
          { cancelable: true }
      );
  };
  
const confirmDelete = async (siteId) => {
    console.log('Attempting to delete sitee:', siteId);

    setLoading(true); // Show loading/activity during deletion
    try {
        // --- API CALL: REMOVE SITE ---
        await removeSite(siteId); // <-- The function you provided is called here
        Alert.alert('Success', 'Site deleted successfully!');
        // Refresh the list
        loadSites();
    } catch (error) {
        console.error('Deletion failed:', error);
        const errorMessage = error?.message || 'Failed to delete site. Please check API status.';
        Alert.alert('Error', errorMessage);
    } finally {
        setLoading(false);
    }
};

  const InfoChip = ({ label, value, highlight = false }) => (
      <View style={premiumStyles.infoCol}>
          <Text style={premiumStyles.infoLabel}>{label}</Text>
          <Text style={[premiumStyles.infoValue, highlight && premiumStyles.highlightValue]}>
              {value}
          </Text>
      </View>
  );

  const renderItem = ({ item }) => (
    <TouchableOpacity 
        style={premiumStyles.card} 
        onPress={() => toggleExpand(item.id)} 
        activeOpacity={0.9}
    >
        {/* Card Header & Actions */}
        <View style={premiumStyles.cardHeader}>
            <View style={premiumStyles.nameWrapper}>
                <Icon name="map-marker-radius" size={16} color="#073452" style={{marginRight: 6}}/>
                <Text style={premiumStyles.siteName}>{item.name}</Text>
            </View>
            <View style={premiumStyles.cardActions}>
                <TouchableOpacity 
                    onPress={() => handleEdit(item)} 
                    style={premiumStyles.actionIconWrapper}
                >
                    <Icon name="pencil-outline" size={18} color="#073452"/>
                </TouchableOpacity>
                <TouchableOpacity 
                    onPress={() => handleDelete(item)}
                    style={premiumStyles.actionIconWrapper}
                >
                    <Icon name="trash-can-outline" size={18} color="#E74C3C" />
                </TouchableOpacity>
            </View>
        </View>
        
        <View style={premiumStyles.divider} />

        {/* Core Info Row */}
        <View style={premiumStyles.infoRow}>
            <InfoChip label="Lat" value={item.lat} />
            <InfoChip label="Long" value={item.long} />
            <InfoChip label="Radius" value={`${item.radius}m`} highlight={true} />
            <InfoChip label="Boundaries" value={item.boundaries.length} />
        </View>

        {/* Toggle Arrow */}
        <View style={premiumStyles.toggleWrapper}>
             <Icon 
                name={expandedId === item.id ? "chevron-up" : "chevron-down"} 
                size={22} 
                color="#073452" 
             />
        </View>


        {/* Expanded Boundary List (Accordion Content) */}
        {(expandedId === item.id && item.boundaries.length > 0) && (
            <View style={premiumStyles.boundaryList}>
                <Text style={premiumStyles.boundaryHeader}>Geofence Boundary Points</Text>
                {item.boundaries.map((b, index) => (
                    <View key={b.id} style={premiumStyles.boundaryItem}>
                        <Text style={premiumStyles.boundaryIndexText}>{index + 1}.</Text>
                        <Text style={premiumStyles.boundaryCoord}>
                            Lat: <Text style={premiumStyles.boundaryCoordVal}>{parseFloat(b.lat).toFixed(6)}</Text>
                        </Text>
                        <Text style={premiumStyles.boundaryCoord}>
                            Long: <Text style={premiumStyles.boundaryCoordVal}>{parseFloat(b.long).toFixed(6)}</Text>
                        </Text>
                    </View>
                ))}
            </View>
        )}
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={premiumStyles.container}>
      
      <Header title="Manage Site Locations" />
      
      <View style={premiumStyles.contentView}>
        
        {loading && sites.length === 0 ? (
            <View style={premiumStyles.centeredMessage}>
                <ActivityIndicator size="large" color="#073452" />
                <Text style={premiumStyles.loadingText}>Loading Geofence Sites...</Text>
            </View>
        ) : sites.length === 0 ? (
             <View style={premiumStyles.centeredMessage}>
                <Text style={premiumStyles.noDataText}>
                    No sites found. Tap the '+' button below to create a new location.
                </Text>
            </View>
        ) : (
            <FlatList
              data={sites}
              keyExtractor={item => item.id}
              renderItem={renderItem}
              contentContainerStyle={premiumStyles.listContent}
              refreshing={refreshing}
              onRefresh={loadSites}
            />
        )}
      </View>
      
      {/* Floating Action Button (FAB) for Add Site */}
      <TouchableOpacity 
          style={premiumStyles.fab}
          onPress={handleAddSite} 
          disabled={loading}
      >
          <Icon name="plus" size={28} color="#fff" />
      </TouchableOpacity>

      <Footer /> 

    </SafeAreaView>
  );
};


const premiumStyles = StyleSheet.create({
  container: { 
      flex: 1, 
      backgroundColor: '#ffffffff', 
  },
  
  contentView: {
    flex: 1,
    paddingBottom: FOOTER_HEIGHT, 
      marginTop: 20

  },
  listContent: { 
      padding: 12, // Reduced padding
      paddingBottom: 20,
  },
  
  // --- Card Styles (Enhanced) ---
  card: {
    backgroundColor: '#fff',
    borderRadius: 10, // Slightly reduced radius
    padding: 15, // Reduced padding
    marginBottom: 12, // Reduced margin
    // Premium Shadow
    ...Platform.select({
        ios: {
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 3 }, // Reduced shadow depth
            shadowOpacity: 0.08,
            shadowRadius: 6,
        },
        android: {
            elevation: 4,
        },
    }),
    borderLeftWidth: 4, // Reduced border width
    borderLeftColor: '#F8970A', 
  },
  
  cardHeader: { 
      flexDirection: 'row', 
      justifyContent: 'space-between', 
      alignItems: 'center',
  },
  nameWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  siteName: { 
      fontSize: 16, // Reduced font size
      fontWeight: '700', 
      color: '#073452', 
      flexShrink: 1,
  },
  cardActions: { 
      flexDirection: 'row',
      marginLeft: 8,
  },
  actionIconWrapper: {
    padding: 4,
    marginLeft: 4,
  },
  
  divider: {
    height: 1,
    backgroundColor: '#f1f4f8',
    marginVertical: 12, // Reduced vertical margin
  },

  // --- Core Info Row (Chip Style) ---
  infoRow: { 
      flexDirection: 'row', 
      justifyContent: 'space-between', 
      alignItems: 'flex-start',
  },
  infoCol: { 
      alignItems: 'center', 
      flex: 1,
      paddingHorizontal: 4, // Reduced horizontal padding
  }, 
  infoLabel: { 
      fontSize: 10, // Reduced font size
      color: '#95A5A6', 
      marginBottom: 4, // Reduced margin
      textTransform: 'uppercase',
      fontWeight: '600',
  },
  infoValue: { 
      fontSize: 13, // Reduced font size
      color: '#333', 
      fontWeight: '700', // Increased weight for emphasis
      textAlign: 'center',
  },
  highlightValue: {
      color: '#F8970A', 
      fontWeight: 'bold',
  },
  
  // --- Toggle ---
  toggleWrapper: {
    alignItems: 'center',
    paddingTop: 8, // Reduced padding
  },

  // --- Expanded Boundary List (Accordion Content) ---
  boundaryList: { 
      marginTop: 12, // Reduced margin
      paddingTop: 8,
      backgroundColor: '#f9f9fb', 
      borderRadius: 6, 
      paddingHorizontal: 12,
      paddingBottom: 4,
  },
  boundaryHeader: {
    fontSize: 13, // Reduced font size
    fontWeight: '700',
    color: '#2c3e50',
    marginBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
    paddingBottom: 4,
  },
  boundaryItem: { 
      flexDirection: 'row', 
      alignItems: 'center', 
      justifyContent: 'flex-start',
      marginBottom: 8,
  },
  boundaryIndexText: { 
    fontSize: 11, // Reduced font size
    fontWeight: 'bold', 
    color: '#888',
    width: 18,
  },
  boundaryCoord: { 
      fontSize: 11, // Reduced font size
      color: '#666', 
      marginRight: 16,
  },
  boundaryCoordVal: { 
      color: '#333', 
      fontWeight: '700',
  },

  // --- Loading/No Data ---
  centeredMessage: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      padding: 20,
  },
  loadingText: {
      marginTop: 10,
      fontSize: 15, // Reduced font size
      color: '#073452',
      fontWeight: '500',
  },
  noDataText: {
      fontSize: 14, // Reduced font size
      color: '#888',
      textAlign: 'center',
      lineHeight: 20,
  },
  
  // --- FAB (Floating Action Button) ---
  fab: {
    position: 'absolute',
    width: 50, // Slightly smaller FAB
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    right: 18,
    bottom: FOOTER_HEIGHT + 18, 
    backgroundColor: '#00a800', 
    borderRadius: 25,
    ...Platform.select({
        ios: {
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 3 },
            shadowOpacity: 0.3,
            shadowRadius: 3,
        },
        android: {
            elevation: 7,
        },
    }),
  },


  // --- Footer Styles (Refined) ---
  appFooter: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderTopColor: '#f1f4f8',
    borderTopWidth: 1,
    paddingVertical: 8, // Reduced padding
    justifyContent: 'space-around',
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: FOOTER_HEIGHT,
    ...Platform.select({
        ios: {
            shadowColor: '#000',
            shadowOffset: { width: 0, height: -1 },
            shadowOpacity: 0.05,
            shadowRadius: 2,
        },
        android: {
            elevation: 8,
        },
    }),
  },
  tab: {
    alignItems: 'center',
    paddingHorizontal: 5,
  },
  label: {
    fontSize: 10, // Reduced font size
    color: '#95A5A6',
    marginTop: 2,
    fontWeight: '500',
  },
});

export default SiteListScreen;