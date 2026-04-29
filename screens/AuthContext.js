// AuthContext.js
import React, { createContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Create context
export const AuthContext = createContext({
  isSignedIn: false,
  userToken: null,
  signIn: async () => {},
  signOut: async () => {},
  restoreToken: async () => {},
});

export const AuthProvider = ({ children }) => {
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [userToken, setUserToken] = useState(null);
  const [isRestoring, setIsRestoring] = useState(true);

  // Restore token once on app start
  useEffect(() => {
    (async () => {
      try {
        const token = await AsyncStorage.getItem('userToken');
        if (token) {
          setUserToken(token);
          setIsSignedIn(true);
        } else {
          setUserToken(null);
          setIsSignedIn(false);
        }
      } catch (e) {
        console.warn('AuthProvider: failed to restore token', e);
        setUserToken(null);
        setIsSignedIn(false);
      } finally {
        setIsRestoring(false);
      }
    })();
  }, []);

  const signIn = async (token, userData) => {
    try {
      await AsyncStorage.setItem('userToken', token);
      if (userData) {
        await AsyncStorage.setItem('userData', JSON.stringify(userData));
      }
      setUserToken(token);
      setIsSignedIn(true);
      return true;
    } catch (e) {
      console.error('AuthProvider.signIn error', e);
      return false;
    }
  };

  const signOut = async () => {
    try {
      // Clear relevant keys, keep other app-level keys if needed
      await AsyncStorage.multiRemove([
        'userToken',
        'userData',
        'check_status',
        'timerStart',
        'lastAutoCheck',
        'geofence_data',
        'checkDate',
        'checkInTime',
        'attendance_data',
        'lastLocation',
        'CurrentSite'
      ]);
      setUserToken(null);
      setIsSignedIn(false);
      return true;
    } catch (e) {
      console.error('AuthProvider.signOut error', e);
      return false;
    }
  };

  return (
    <AuthContext.Provider value={{
      isSignedIn,
      userToken,
      isRestoring,
      signIn,
      signOut
    }}>
      {children}
    </AuthContext.Provider>
  );
};
