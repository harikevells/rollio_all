import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  ScrollView,
  ActivityIndicator,
  Alert,
  Dimensions
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import { WebView } from 'react-native-webview';
import Header from '../components/Header';
import { getUserTasks } from '../services/api';
import Geolocation from '@react-native-community/geolocation';
import AsyncStorage from '@react-native-async-storage/async-storage';

const { width, height } = Dimensions.get('window');

const TaskDetailScreen = ({ route }) => {
  const { task: initialTask } = route.params;
  const [userLocation, setUserLocation] = useState(null);
  const [spinPaths, setSpinPaths] = useState({});
  const [completedSegmentDistances, setCompletedSegmentDistances] = useState({});
  const navigation = useNavigation();
  const webViewRef = useRef(null);

  const [task, setTask] = useState(initialTask || null);
  const [loading, setLoading] = useState(true);
  const [selectedSpin, setSelectedSpin] = useState(null);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [webViewKey, setWebViewKey] = useState(Date.now());

  // Add this useEffect to handle navigation focus
  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      // Refresh WebView when screen comes back into focus
      setWebViewKey(Date.now());
      
      // Re-send data to WebView after a short delay
      setTimeout(() => {
        if (webViewRef.current && mapLoaded) {
          if (userLocation) {
            webViewRef.current.postMessage(
              JSON.stringify({
                type: 'updateLocation',
                latitude: userLocation.latitude,
                longitude: userLocation.longitude,
                accuracy: 20,
              })
            );
          }
          
          if (activeSpin) {
            webViewRef.current.postMessage(
              JSON.stringify({ 
                type: 'updateBlocks', 
                blocks: activeSpin.blocks 
              })
            );
          }
          
          // Send the path for the currently selected spin
          if (spinPaths[selectedSpin]) {
            webViewRef.current.postMessage(
              JSON.stringify({ 
                type: 'updatePath', 
                path: spinPaths[selectedSpin] 
              })
            );
          }
        }
      }, 500);
    });

    return unsubscribe;
  }, [navigation, mapLoaded, userLocation, activeSpin, spinPaths, selectedSpin]);

  // ✅ Fetch task
  useEffect(() => {
    let cancelled = false;

    const fetchTask = async () => {
      try {
        const res = await getUserTasks();
        if (cancelled) return;
        const found = res.data[0];
        setTask(found);

        if (found?.spins?.length) {
          const firstIncomplete = found.spins.find((spin) =>
            spin.blocks.some((block) => block.status !== 'Completed')
          );
          setSelectedSpin(firstIncomplete ? firstIncomplete.id : found.spins[0].id);
        }
      } catch (err) {
        console.error('Failed to load task:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchTask();

    const interval = setInterval(fetchTask, 10000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [task?.taskId]);

  // Load saved paths from storage
  useEffect(() => {
    (async () => {
      try {
        const savedSpinPaths = await AsyncStorage.getItem('spinPaths');
        if (savedSpinPaths) setSpinPaths(JSON.parse(savedSpinPaths));

        const savedComp = await AsyncStorage.getItem('completedSegmentDistances');
        if (savedComp) setCompletedSegmentDistances(JSON.parse(savedComp));
      } catch (e) {
        console.error('Error loading saved data:', e);
      }
    })();
  }, []);

  // Save paths to storage
  useEffect(() => {
    AsyncStorage.setItem('spinPaths', JSON.stringify(spinPaths)).catch(() => {});
  }, [spinPaths]);

  useEffect(() => {
    AsyncStorage.setItem('completedSegmentDistances', JSON.stringify(completedSegmentDistances)).catch(() => {});
  }, [completedSegmentDistances]);

  // Distance calculation function
  function getDistanceFromLatLonInMeters(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const toRad = (value) => (value * Math.PI) / 180;

    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);

    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) *
        Math.cos(toRad(lat2)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  function calculateWalkingDistance(path) {
    if (!path || path.length < 2) return 0;

    let total = 0;
    for (let i = 1; i < path.length; i++) {
      total += getDistanceFromLatLonInMeters(
        path[i - 1].latitude,
        path[i - 1].longitude,
        path[i].latitude,
        path[i].longitude
      );
    }
    return total;
  }

  // ✅ Track and send user location to WebView
  useEffect(() => {
    if (!task || !selectedSpin) return;

    const watchId = Geolocation.watchPosition(
      (pos) => {
        const coords = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        };

        setUserLocation(coords);

        // Update path for the current spin only
        setSpinPaths((prev) => {
          const newPaths = { ...prev };
          if (!newPaths[selectedSpin]) newPaths[selectedSpin] = [];
          newPaths[selectedSpin].push(coords);
          return newPaths;
        });

        // Send location to WebView
        if (webViewRef.current && mapLoaded) {
          webViewRef.current.postMessage(
            JSON.stringify({
              type: 'updateLocation',
              latitude: coords.latitude,
              longitude: coords.longitude,
              accuracy: pos.coords.accuracy || 20,
            })
          );
        }
      },
      (err) => console.error('Location error:', err),
      {
        enableHighAccuracy: true,
        distanceFilter: 5,
        timeout: 20000,
        maximumAge: 0,
      }
    );

    return () => Geolocation.clearWatch(watchId);
  }, [task, selectedSpin, mapLoaded]);

  // Update WebView when selected spin changes
  useEffect(() => {
    if (!webViewRef.current || !mapLoaded || !selectedSpin) return;
    
    // Send blocks for the selected spin
    const activeSpin = task.spins.find((spin) => spin.id === selectedSpin);
    if (activeSpin) {
      webViewRef.current.postMessage(
        JSON.stringify({ 
          type: 'updateBlocks', 
          blocks: activeSpin.blocks 
        })
      );
    }
    
    // Send path for the selected spin
    if (spinPaths[selectedSpin]) {
      webViewRef.current.postMessage(
        JSON.stringify({ 
          type: 'updatePath', 
          path: spinPaths[selectedSpin] 
        })
      );
    }
  }, [selectedSpin, mapLoaded, task, spinPaths]);

  // Calculate distances when blocks are completed
  useEffect(() => {
    if (!task || !selectedSpin) return;

    const activeSpin = task.spins.find((spin) => spin.id === selectedSpin);
    if (!activeSpin) return;

    const newCompleted = { ...completedSegmentDistances };
    let changed = false;

    activeSpin.blocks.forEach((block, index) => {
      const blockKey = `${selectedSpin}-${block.blockNumber}`;
      
      if (block.status === 'Completed' && newCompleted[blockKey] == null) {
        if (index === 0) {
          newCompleted[blockKey] = 0;
          changed = true;
        } else {
          const prevBlock = activeSpin.blocks[index - 1];
          if (prevBlock.latitude && prevBlock.longitude && block.latitude && block.longitude) {
            const distance = getDistanceFromLatLonInMeters(
              prevBlock.latitude,
              prevBlock.longitude,
              block.latitude,
              block.longitude
            );
            newCompleted[blockKey] = Math.round(distance);
            changed = true;
          }
        }
      }
    });

    if (changed) {
      setCompletedSegmentDistances(newCompleted);
    }
  }, [task, selectedSpin]);

  // Get distance for UI display
  function getSegmentDistanceForUI(spinId, blockNumber) {
    const blockKey = `${spinId}-${blockNumber}`;
    return completedSegmentDistances[blockKey] || 0;
  }

  // Get total distance for a spin
  function getTotalSpinDistance(spinId) {
    const activeSpin = task.spins.find((spin) => spin.id === spinId);
    if (!activeSpin) return 0;

    return activeSpin.blocks.reduce((total, block) => {
      const blockKey = `${spinId}-${block.blockNumber}`;
      return total + (completedSegmentDistances[blockKey] || 0);
    }, 0);
  }

  // Leaflet HTML with proper path rendering and live location marker
  const leafletHTML = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8"/>
      <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no"/>
      <link rel="stylesheet" href="https://unpkg.com/leaflet@1.7.1/dist/leaflet.css" />
      <script src="https://unpkg.com/leaflet@1.7.1/dist/leaflet.js"></script>
      <style>
        body, html {
          margin: 0;
          padding: 0;
          width: 100%;
          height: 100%;
          overflow: hidden;
        }
        #map {
          height: 100%;
          width: 100%;
          z-index: 1;
        }
        .loading {
          position: absolute;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%);
          z-index: 1000;
          background: rgba(255,255,255,0.9);
          padding: 20px;
          border-radius: 5px;
          text-align: center;
        }
      </style>
    </head>
    <body>
      <div id="map"></div>
      <div id="loading" class="loading">Loading map...</div>
      <script>
        // Initialize map with default coordinates
        var map = L.map('map').setView([9.935162, 78.131482], 16);
        
        // Add tile layer
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        }).addTo(map);
        
        // Initialize variables
        var markers = [];
        var circles = [];
        var completedPath = L.polyline([], { color: 'green', weight: 4, opacity: 0.8 }).addTo(map);
        var livePath = L.polyline([], { color: 'blue', weight: 3, opacity: 0.6 }).addTo(map);
        var userMarker = null;
        var accuracyCircle = null;
        
        // Hide loading indicator when map is ready
        map.whenReady(function() {
          document.getElementById('loading').style.display = 'none';
          window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'mapReady' }));
        });
        
        function updateLivePath(coordsArray) {
          try {
            var latlngs = coordsArray.map(c => [c.latitude, c.longitude]);
            livePath.setLatLngs(latlngs);
            
            // Auto-center map on user location if we have a path
            if (latlngs.length > 0) {
              map.setView(latlngs[latlngs.length - 1], map.getZoom());
            }
          } catch(e) {
            console.error('Error updating path:', e);
          }
        }
        
        function renderBlocks(blocks) {
          // Clear existing markers
          markers.forEach(m => map.removeLayer(m));
          circles.forEach(c => map.removeLayer(c));
          markers = [];
          circles = [];
          
          var completedCoords = [];
          var allCoords = [];
          
          // Create markers for each block
          blocks.forEach((b, i) => {
            if (!b.latitude || !b.longitude) return;
            
            allCoords.push([b.latitude, b.longitude]);
            
            let color = "gray";
            if (b.status === "Completed") color = "green";
            else if (b.status === "Active" || b.status === "In-Progress") color = "orange";
            
            // Create marker
            var marker = L.marker([b.latitude, b.longitude]).addTo(map);
            marker.bindPopup(
              "<b>Block " + b.blockNumber + "</b><br/>" +
              "Status: " + b.status + "<br/>" +
              "Clocking: " + (b.timeStamp ? b.timeStamp : "N/A")
            );
            markers.push(marker);
            
            // Create circle for geofence if radius exists
            if (b.radius) {
              var circle = L.circle([b.latitude, b.longitude], {
                color: color,
                fillColor: color,
                fillOpacity: 0.15,
                radius: b.radius
              }).addTo(map);
              circles.push(circle);
            }
            
            // Add to completed path if block is completed
            if (b.status === "Completed") {
              completedCoords.push([b.latitude, b.longitude]);
            }
          });
          
          // Update completed path polyline (only for completed blocks)
          completedPath.setLatLngs(completedCoords);
          
          // Adjust map view to show all markers if we have any
          if (allCoords.length > 0) {
            map.fitBounds(allCoords, { padding: [50, 50] });
          }
        }
        
        function updateUserLocation(lat, lng, accuracy) {
          var latLng = [lat, lng];
          
          if (!userMarker) {
            // Create custom icon for user location
            var userIcon = L.divIcon({
              className: 'user-location-marker',
              html: '<div style="background-color: #007AFF; width: 12px; height: 12px; border-radius: 50%; border: 2px solid white; box-shadow: 0 0 0 3px #007AFF;"></div>',
              iconSize: [16, 16],
              iconAnchor: [8, 8]
            });
            
            userMarker = L.marker(latLng, { icon: userIcon, zIndexOffset: 1000 })
              .addTo(map)
              .bindPopup("📍 You are here");
            
            accuracyCircle = L.circle(latLng, {
              radius: accuracy || 20,
              color: '#007AFF',
              fillColor: '#007AFF',
              fillOpacity: 0.15
            }).addTo(map);
          } else {
            userMarker.setLatLng(latLng);
            accuracyCircle.setLatLng(latLng).setRadius(accuracy || 20);
          }
        }
        
        // Handle messages from React Native
        document.addEventListener("message", function(event) {
          try {
            var data = JSON.parse(event.data);
            
            if (data.type === "updateBlocks") {
              renderBlocks(data.blocks);
            } else if (data.type === "zoomTo" && markers[data.index]) {
              map.setView(markers[data.index].getLatLng(), 18);
              markers[data.index].openPopup();
            } else if (data.type === "updateLocation") {
              updateUserLocation(data.latitude, data.longitude, data.accuracy);
            } else if (data.type === "updatePath") {
              updateLivePath(data.path);
            }
          } catch(e) {
            console.error('Error processing message:', e, event.data);
          }
        });
        
        // Also handle the standard postMessage for Android
        window.addEventListener("message", function(event) {
          try {
            var data = JSON.parse(event.data);
            
            if (data.type === "updateBlocks") {
              renderBlocks(data.blocks);
            } else if (data.type === "zoomTo" && markers[data.index]) {
              map.setView(markers[data.index].getLatLng(), 18);
              markers[data.index].openPopup();
            } else if (data.type === "updateLocation") {
              updateUserLocation(data.latitude, data.longitude, data.accuracy);
            } else if (data.type === "updatePath") {
              updateLivePath(data.path);
            }
          } catch(e) {
            console.error('Error processing message:', e, event.data);
          }
        });
      </script>
    </body>
    </html>
  `;

  const zoomToMarker = (index) => {
    if (webViewRef.current) {
      webViewRef.current.postMessage(JSON.stringify({ type: 'zoomTo', index }));
    }
  };

  const handleWebViewMessage = (event) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'mapReady') {
        setMapLoaded(true);
        
        // Send initial data to map
        if (userLocation) {
          webViewRef.current.postMessage(
            JSON.stringify({
              type: 'updateLocation',
              latitude: userLocation.latitude,
              longitude: userLocation.longitude,
              accuracy: 20,
            })
          );
        }
        
        if (activeSpin) {
          webViewRef.current.postMessage(
            JSON.stringify({ 
              type: 'updateBlocks', 
              blocks: activeSpin.blocks 
            })
          );
        }
        
        // Send the path for the currently selected spin
        if (spinPaths[selectedSpin]) {
          webViewRef.current.postMessage(
            JSON.stringify({ 
              type: 'updatePath', 
              path: spinPaths[selectedSpin] 
            })
          );
        }
      }
    } catch (e) {
      console.error('Error processing WebView message:', e);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#2f285c" />
      </View>
    );
  }

  if (!task) {
    return (
      <View style={styles.center}>
        <Text>No task found</Text>
      </View>
    );
  }

  const spins = task.spins || [];
  const activeSpin = spins.find((spin) => spin.id === selectedSpin);

  return (
    <View style={styles.screen}>
      <Header title={task.taskName} />

      {/* Tabs */}
      <View style={styles.tabContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {spins.map((spin, index) => {
            const currentIndex = spins.findIndex((s) => s.blocks.some((block) => block.status !== 'Completed'));
            const disabled = index > currentIndex;
            return (
              <TouchableOpacity
                key={spin.id}
                style={[
                  styles.tab,
                  selectedSpin === spin.id && styles.activeTab,
                  disabled && styles.disabledTab,
                ]}
                disabled={disabled}
                onPress={() => setSelectedSpin(spin.id)}
              >
                <Text
                  style={[
                    styles.tabText,
                    selectedSpin === spin.id && styles.activeTabText,
                    disabled && styles.disabledTabText,
                  ]}
                >
                  {spin.title}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Map */}
      <View style={styles.mapContainer}>
        <WebView
          ref={webViewRef}
          key={webViewKey} 
          originWhitelist={['*']}
          source={{ html: leafletHTML }}
          javaScriptEnabled={true}
          domStorageEnabled={true}
          style={styles.webview}
          onMessage={handleWebViewMessage}
          onError={(syntheticEvent) => {
            const { nativeEvent } = syntheticEvent;
            console.warn('WebView error: ', nativeEvent);
          }}
          onLoadEnd={() => console.log('WebView loaded successfully')}
          mixedContentMode="always"
          setBuiltInZoomControls={false}
          setDisplayZoomControls={false}
        />
      </View>

      {/* Spin Info */}
      {activeSpin && (
        <View style={styles.spinInfo}>
          <Text style={styles.spinTitle}>{activeSpin.title}</Text>
          <Text style={styles.spinDistance}>
            Total Distance: {Math.round(getTotalSpinDistance(selectedSpin))} m
          </Text>
          <Text style={styles.spinDistance}>
            Path Points: {spinPaths[selectedSpin] ? spinPaths[selectedSpin].length : 0}
          </Text>
        </View>
      )}

      {/* Block List */}
      <FlatList
        data={activeSpin?.blocks || []}
        keyExtractor={(item, index) => `block-${index}`}
        renderItem={({ item, index }) => (
          <View style={styles.blockCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.blockTitle}>Block {item.blockNumber}</Text>

              <Text style={styles.blockText}>
                <Text style={styles.label}>Status: </Text>
                {item.status}
              </Text>
              <Text style={styles.blockText}>
                <Text style={styles.label}>Clocking: </Text>
                {item.timeStamp ? item.timeStamp : 'N/A'}
              </Text>

              <Text style={styles.blockText}>
                <Text style={{ marginTop: 6, fontSize: 14, color: '#2f285c' }}>
                  {index === 0
                    ? 'Starting point'
                    : `Distance from Block ${index}: ${Math.round(
                        getSegmentDistanceForUI(selectedSpin, item.blockNumber)
                      )} m`}
                </Text>
              </Text>
            </View>

            {/* Zoom + navigate */}
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <TouchableOpacity onPress={() => zoomToMarker(index)} style={{ marginRight: 18 }}>
                <Ionicons name="locate" size={28} color="#2f285c" />
              </TouchableOpacity>

              {item.status !== 'Completed' && (
                <TouchableOpacity
                  onPress={() =>
                    navigation.navigate('StepDetail', {
                      block: item,
                      blockNumber: item.blockNumber,
                      spin: activeSpin?.title,
                      spinNumber: activeSpin?.spinId,
                      title: activeSpin?.title,
                      taskName: task.taskName,
                      taskId: task.id,
                      latitude: item.latitude,
                      longitude: item.longitude,
                      spinPaths: spinPaths[selectedSpin] || [],
                    })
                  }
                >
                  <Ionicons name="arrow-forward-circle" size={28} color="#2f285c" />
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  tabContainer: { backgroundColor: '#c0bdd2', marginTop: 10 },
  tab: { paddingVertical: 12, paddingHorizontal: 20, marginRight: 6 },
  activeTab: { backgroundColor: '#fff', borderBottomWidth: 2, borderBottomColor: '#2f285c' },
  tabText: { fontSize: 16, color: '#555' },
  activeTabText: { fontWeight: 'bold', color: '#2f285c' },
  disabledTab: { opacity: 0.5 },
  disabledTabText: { color: '#999' },
  mapContainer: {
    height: 300,
    margin: 10,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#ddd',
  },
  webview: {
    flex: 1,
  },
  spinInfo: {
    padding: 16,
    backgroundColor: '#f0f0f0',
    marginHorizontal: 12,
    borderRadius: 8,
    marginBottom: 8,
  },
  spinTitle: { fontSize: 18, fontWeight: 'bold', color: '#2f285c' },
  spinDistance: { fontSize: 16, color: '#555', marginTop: 4 },
  blockCard: {
    backgroundColor: '#fff',
    marginVertical: 8,
    marginHorizontal: 12,
    padding: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#eee',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  blockTitle: { fontSize: 16, fontWeight: '600', marginBottom: 4 },
  blockText: { fontSize: 14, color: '#444', marginTop: 2 },
  label: { color: '#2f285c', fontWeight: '600' },
});

export default TaskDetailScreen;