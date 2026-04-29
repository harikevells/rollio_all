// App.js
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

// Auth context/provider
import { AuthProvider, AuthContext } from './screens/AuthContext';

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
import AttendanceList from './screens/AttendanceList';
import AttendanceDetail from './screens/AttendanceDetail';
import StaffListing from './screens/StaffListingScreen';
import StaffDetails from './screens/StaffDetailsScreen';
import CheckpointScreen from './screens/SiteCheckpointScreen';
import CheckpointDetail from './screens/CheckPointDetailScreen';
import ClockingReportScreen from './screens/ClockingReportScreen';
import ProfileScreen from './screens/ProfileScreen';
import GuestScreen from './screens/GuestScreen';
import LanguageScreen from './screens/LanguageScreen';

// Import the GIF splash component
import SplashScreen from './screens/SplashScreen';


import SiteCreationScreen from './screens/SiteCreationScreen';
import SiteMapLocationScreen from './screens/SiteMapLocationScreen';
import SiteListScreen from './screens/SiteListScreen';


const Stack = createNativeStackNavigator();

/*
  Two stacks:
  - AuthStack: Login / Signup / Forgot etc.
  - AppStack: all protected screens (home, profile, reports...)
  RootNavigator chooses which stack to render based on AuthContext.isSignedIn
  while AuthContext.isRestoring is true we show the splash.
*/

const AuthStack = () => (
  <Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="Login" component={LoginScreen} />
    {/* Add other auth screens here (Signup, ForgotPassword) if you have them */}
  </Stack.Navigator>
);

const AppStack = () => (
  <Stack.Navigator screenOptions={{ headerShown: false }}>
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
    <Stack.Screen name="SiteHome" component={SiteHome} />
    <Stack.Screen name="AttendanceList" component={AttendanceList} />
    <Stack.Screen name="AttendanceDetail" component={AttendanceDetail} />
    <Stack.Screen name="StaffListing" component={StaffListing} />
    <Stack.Screen name="StaffDetails" component={StaffDetails} />
    <Stack.Screen name="Checkpoint" component={CheckpointScreen} />
    <Stack.Screen name="CheckpointDetail" component={CheckpointDetail} />
    <Stack.Screen name="ClockingReport" component={ClockingReportScreen} />
    <Stack.Screen name="Profile" component={ProfileScreen} />
    <Stack.Screen name="Guest" component={GuestScreen} />
    <Stack.Screen name="Language" component={LanguageScreen} />
    {/* Add any remaining protected screens here */}
    {/* --- NEW ROUTES FOR SITE CREATION --- */}
    <Stack.Screen name="SiteCreation" component={SiteCreationScreen} />
    <Stack.Screen name="SiteMapLocation" component={SiteMapLocationScreen} />
    <Stack.Screen name="SiteList" component={SiteListScreen} />

  </Stack.Navigator>
);

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <NavigationContainer>
          <RootNavigator />
        </NavigationContainer>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

function RootNavigator() {
  const { isSignedIn, isRestoring } = React.useContext(AuthContext);

  // While auth state is restoring (reading token from storage), show SplashScreen
  if (isRestoring) {
    return <SplashScreen duration={1500} backgroundColor="#ffffff" onFinish={() => { }} />;
  }

  // Choose stack based on sign-in state
  return isSignedIn ? <AppStack /> : <AuthStack />;
}

/*
Notes:
- Make sure ./AuthContext exists and exports AuthProvider and AuthContext.
- SplashScreen should be a lightweight component (or native bootsplash) to avoid white flash.
- Navigation resets (navigation.reset / navigation.replace) in Login/Profile will continue working
  because stacks are rendered/removed according to auth state.
- If your file structure differs, adjust import paths accordingly.
*/
