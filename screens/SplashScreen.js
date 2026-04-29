// SplashScreen.js
import React, { useEffect } from 'react';
import { View, Image, StyleSheet, StatusBar } from 'react-native';

const SplashScreen = ({ onFinish, duration = 4000, backgroundColor = '#ffffff' }) => {
  useEffect(() => {
    const t = setTimeout(() => onFinish && onFinish(), duration);
    return () => clearTimeout(t);
  }, [duration, onFinish]);

  return (
    <View style={[styles.container, { backgroundColor }]}> 
      <StatusBar barStyle="dark-content" backgroundColor={backgroundColor} />
      <Image
        source={require('../assets/splash.gif')}
        style={styles.gif}
        resizeMode="contain"
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gif: {
    width: 250,
    height: 250,
  },
});

export default SplashScreen;