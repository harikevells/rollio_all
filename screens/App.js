// App.js
import React, { useEffect, useState, createContext } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import AsyncStorage from '@react-native-async-storage/async-storage';
import I18n from './screens/i18n';

// Import your screens
import LoginScreen from './screens/LoginScreen';
import CameraScreen from './screens/FaceDetectionScreen';
import WorrkingHoursScreen from './screens/WorkingHours';
import LeaveScreen from './screens/LeaveScreen';
import PayslipScreen from './screens/PayslipScreen';
import TaskScreen from './screens/TaskScreen';
import AddTaskScreen from './screens/AddTaskScreen';
import GetLocationScreen from './screens/GetLocationScreen';
import IncidentReportScreen from './screens/IncidentReportScreen';
import OverallReport from './screens/OverallReportScreen';
import Notifications from './screens/NotificationsScreen';
import MyShiftScreen from './screens/MyShiftScreen';
import Reportscreen from './screens/Reportscreen';
import MyProfile from './screens/MyProfile';
import HomeScreen from './screens/HomeScreen';
import FaceRecognitionScreen from './screens/FaceRecognitionScreen';
import FaceVerifiedScreen from './screens/FaceVerifiedScreen';
import Tasks from './screens/TaskManagementScreen';
import TaskScreenList from './screens/TaskCreationlist';
import ClockingScreenList from './screens/ClockingPointsList';
import TaskDetail from './screens/TaskDetailsScreen';
import StepDetailScreen from './screens/StepDetailScreen';
import QRScanScreen from './screens/QRscanScreen';
import AddClocking from './screens/AddClockingScreen';
import MapLocation from './screens/LocationMapSceen';
import ClockingListScreen from './screens/ClockingListScreen';
import QRForClocking from './screens/QRforClocking';
import SiteHome from './screens/SiteHomeScreen';
import LanguageScreen from './screens/LanguageScreen';
import SplashScreen from './screens/SplashScreen';

const Stack = createNativeStackNavigator();

export const LocaleContext = createContext({
  locale: I18n.locale || 'en',
  setLocale: (_l) => {},
});

const LOCALE_KEY = 'APP_LOCALE';

function LocaleProvider({ children }) {
  const [locale, setLocaleState] = useState(I18n.locale || 'en');

  useEffect(() => {
    (async () => {
      try {
        const saved = await AsyncStorage.getItem(LOCALE_KEY);
        if (saved) {
          I18n.locale = saved;
          setLocaleState(saved);
        }
      } catch (e) {
        // ignore
      }
    })();
  }, []);

  const setLocale = async (newLocale) => {
    I18n.locale = newLocale;
    setLocaleState(newLocale);
    try {
      await AsyncStorage.setItem(LOCALE_KEY, newLocale);
    } catch (e) {
      // ignore
    }
  };

  return (
    <LocaleContext.Provider value={{ locale, setLocale }}>
      {children}
    </LocaleContext.Provider>
  );
}

export default function App() {
  const [showSplash, setShowSplash] = useState(true);

  if (showSplash) {
    return (
      <SafeAreaProvider>
        <SplashScreen onFinish={() => setShowSplash(false)} duration={2500} backgroundColor="#ffffff" />
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <Stack.Navigator initialRouteName="Login" screenOptions={{ headerShown: false }}>
          <Stack.Screen name="Login" component={LoginScreen} />
          <Stack.Screen name="Home" component={HomeScreen} />
          <Stack.Screen name="CameraScreen" component={CameraScreen} />
          <Stack.Screen name="Attendance" component={WorrkingHoursScreen} />
          <Stack.Screen name="Payslip" component={PayslipScreen} />
          <Stack.Screen name="TaskScreen" component={TaskScreen} />
          <Stack.Screen name="TaskScreenList" component={TaskScreenList} />
          <Stack.Screen name="ClockingScreenList" component={ClockingScreenList} />
          <Stack.Screen name="ClockingListScreen" component={ClockingListScreen} />
          <Stack.Screen name="QRForClocking" component={QRForClocking} />
          <Stack.Screen name="AddClocking" component={AddClocking} />
          <Stack.Screen name="MapLocation" component={MapLocation} />
          <Stack.Screen name="IncidentReport" component={IncidentReportScreen} />
          <Stack.Screen name="OverallReport" component={OverallReport} />
          <Stack.Screen name="AddTask" component={AddTaskScreen} />
          <Stack.Screen name="GetLocation" component={GetLocationScreen} />
          <Stack.Screen name="MyShift" component={MyShiftScreen} />
          <Stack.Screen name="Notifications" component={Notifications} />
          <Stack.Screen name="Leave" component={LeaveScreen} />
          <Stack.Screen name="Report" component={Reportscreen} />
          <Stack.Screen name="MyProfile" component={MyProfile} />
          <Stack.Screen name="FaceRecognitionScreen" component={FaceRecognitionScreen} />
          <Stack.Screen name="FaceVerifiedScreen" component={FaceVerifiedScreen} />
          <Stack.Screen name="Tasks" component={Tasks} />
          <Stack.Screen name="TaskDetail" component={TaskDetail} />
          <Stack.Screen name="StepDetail" component={StepDetailScreen} />
          <Stack.Screen name="QRScanScreen" component={QRScanScreen} options={{ title: 'Scan QR Code' }} />

          {/* Wrap SiteHome with LocaleProvider so only SiteHome (and its children) use selected locale */}
          <Stack.Screen
            name="SiteHome"
            component={(props) => (
              <LocaleProvider>
                <SiteHome {...props} />
              </LocaleProvider>
            )}
          />

          {/* Wrap LanguageScreen with LocaleProvider so it can change locale */}
          <Stack.Screen
            name="LanguageScreen"
            component={(props) => (
              <LocaleProvider>
                <LanguageScreen {...props} />
              </LocaleProvider>
            )}
          />

          <Stack.Screen name="ClockingScreenList" component={ClockingScreenList} />
          <Stack.Screen name="TaskScreenList" component={TaskScreenList} />
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
