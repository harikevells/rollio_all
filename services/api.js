import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert } from 'react-native';
import { Platform } from 'react-native';
import RNBlobUtil from 'react-native-blob-util';

const HOST = Platform.OS === 'android' ? 'http://192.168.0.240:3001' : 'http://localhost:3001';
export const BASE_URL = `${HOST}/api/keros_app`;

// const BASE_URL = 'http://172.20.10.3:3001/api/keros_app';
// const BASE_URL = 'http://34.229.179.156:3001/api/keros_app';


export const getAuthHeaders = async () => {
  const token = await AsyncStorage.getItem('userToken');
  console.log('Using auth token:', token);
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
};

// Enhanced login function with better error handling
export const login = async (email, password, device) => {
  console.log('Attempting login with email:', email, password, device);
  try {
    console.log('🔐 Attempting login to:', `${BASE_URL}/login`);
    const response = await axios.post(`${BASE_URL}/login`, {
      email, password, deviceName: device?.deviceName || '',
      deviceVersion: device?.deviceVersion || '',
      deviceType: device?.deviceType || ''
    });

    // Store the complete user data in AsyncStorage
    if (response.data) {
      await AsyncStorage.setItem('userData', JSON.stringify(response.data));
      await AsyncStorage.setItem('userToken', response.data.token);

      console.log('✅ User data stored successfully:', {
        name: response.data.name,
        employeeId: response.data.employeeId,
        site: response.data.site,
        shift: response.data.shift,
        hasSiteData: !!response.data.site,
        siteName: response.data.site?.siteName
      });

      // Verification (keep this for debug)
      const storedData = await AsyncStorage.getItem('userData');
      const parsedData = JSON.parse(storedData);
      console.log('🔍 Verification - Stored site data:', parsedData?.site);
    }

    return response.data;
  } catch (error) {
    console.log('❌ Login error details:', {
      status: error.response?.status,
      data: error.response?.data,
      message: error.message,
      url: `${BASE_URL}/login`
    });
    throw error;
  }
};

// Get today's attendance status
export const getTodayAttendance = async () => {
  try {
    const headers = await getAuthHeaders();
    const response = await axios.get(`${BASE_URL}/attendance/today`, { headers });
    // console.log('API: getTodayAttendance response:', response.data);
    return response.data;
  } catch (error) {
    console.error('Error fetching today attendance:', error?.response?.data || error.message);
    throw error;
  }
};

// Updated checkIn function
export const checkIn = async ({ latitude, longitude, shift_id, site_id }) => {
  try {
    const headers = await getAuthHeaders(); // includes Authorization + Content-Type
    const payload = {
      latitude,
      longitude,
      shift_id,
      site_id,
    };

    console.log('📥 checkIn payload:', payload);

    const response = await axios.post(`${BASE_URL}/checkin`, payload, { headers });
    console.log('📤 checkIn response:', response.data);
    // siteFetch(response.data?.site?.siteName)

    // return the server payload (expected: { status: 'Success', message: '...', attendance: {...} })
    return response.data;
  } catch (error) {
    // Better error normalization
    const serverData = error?.response?.data;
    const message = serverData?.message || error.message || 'Unknown error during check-in';
    console.error('❌ Check-in API error:', serverData || message);

    // Return the same shape your QR screen checks for (status/message)
    return {
      status: 'Error',
      message,
      original: serverData || null,
    };
  }
};




// Updated checkOut function
export const checkOut = async ({ latitude, longitude, shift_id, site_id, autoCheckOut }) => {
  // alert("checkOut api called");
  try {
    const headers = await getAuthHeaders();
    const userDataString = await AsyncStorage.getItem('userData');
    const userData = userDataString ? JSON.parse(userDataString) : null;

    const payload = {
      latitude,
      longitude,
      shift_id: shift_id || userData?.shift?.shift_id,
      site_id: site_id || userData?.site?.site_id,
      autoCheckOut,
    };

    console.log('📍 Check-out Payload:', payload);
    const response = await axios.put(`${BASE_URL}/checkout`, payload, { headers });
    console.log('✅ Check-Out API success:', response.data);
    return response.data;
  } catch (error) {
    console.error('❌ Check-out API error:', error?.response?.data || error.message);
    return {
      status: 'Error',
      message: error?.response?.data?.message || error.message || 'Unknown error during check-out'
    };
  }
};


// --- Test functions (keep for debugging) ---

export const testAPIConnection = async () => {
  try {
    const response = await axios.get(`${BASE_URL}/`);
    return { success: true, data: response.data };
  } catch (error) {
    return {
      success: false,
      error: error.message,
      url: BASE_URL
    };
  }
};

export const testCheckinEndpoint = async () => {
  try {
    const headers = await getAuthHeaders();
    // Use an unauthenticated GET request to test if the endpoint exists (will likely 401/403)
    const response = await axios.get(`${BASE_URL}/checkin`, { headers });
    return { success: true, data: response.data };
  } catch (error) {
    return {
      success: false,
      error: error.message,
      status: error.response?.status,
      url: `${BASE_URL}/checkin`
    };
  }
};

export const testCheckoutEndpoint = async () => {
  try {
    const headers = await getAuthHeaders();
    // Use an unauthenticated GET request to test if the endpoint exists (will likely 401/403)
    const response = await axios.get(`${BASE_URL}/checkout`, { headers });
    return { success: true, data: response.data };
  } catch (error) {
    return {
      success: false,
      error: error.message,
      status: error.response?.status,
      url: `${BASE_URL}/checkout`
    };
  }
};

// services/api.js

// helper: "Jan" -> "january"
const monthShortToApi = (m) => {
  const map = {
    Jan: 'january', Feb: 'february', Mar: 'march', Apr: 'april',
    May: 'may', Jun: 'june', Jul: 'july', Aug: 'august',
    Sep: 'september', Oct: 'october', Nov: 'november', Dec: 'december',
  };
  return map[m] || m?.toLowerCase();
};

// ✅ now supports employeeId + monthShort ("Oct") params
export const fetchAttendanceStatus = async (employeeId = null, monthShort = null) => {
  try {
    const userData = await AsyncStorage.getItem('userData');
    if (!userData) return null;
    const user = JSON.parse(userData);

    // defaults
    const targetUserId = employeeId ? employeeId : user.userId;
    console.log('Fetching attendance for userId:', targetUserId);
    const currentMonthShort = new Date().toLocaleString('en-US', { month: 'short' });
    const monthParam = monthShortToApi(monthShort || currentMonthShort);

    const resp = await axios.get(
      `${BASE_URL}/attendance/monthly-summary`,
      {
        headers: { Authorization: `Bearer ${user.token}` },
        params: { userId: targetUserId, month: monthParam }, // 👈 pass query params
      }
    );

    const data = resp.data;

    // today record (optional)
    const today = new Date();
    const todayFormatted = today.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }); // "27 Oct"
    const todayRecord = Array.isArray(data.workingHistory)
      ? data.workingHistory.find(e => e.date === todayFormatted)
      : null;

    // employees (fallback)
    let employees = Array.isArray(data.employees) ? data.employees : [];
    if (!employees.length) {
      try { employees = await getUsersList(); } catch { employees = []; }
    }

    return {
      userId: targetUserId,
      todayRecord,
      employees,
      attendanceData: data,
      workingHistory: data.workingHistory || [],
      totalDays: data.totalDays,
      attendedDays: data.attendedDays,
      absentDays: data.absentDays,
      percentage: data.percentage,
    };
  } catch (err) {
    console.error('Error in fetchAttendanceStatus:', err?.response?.data || err.message);
    return null;
  }
};


export const applyLeave = async (leaveData) => {
  console.log('Applying leave with data:', leaveData);
  try {
    const headers = await getAuthHeaders(); // ✅ Use the same helper
    const response = await axios.post(`${BASE_URL}/leave/apply`, leaveData, { headers });
    return response.data;
  } catch (error) {
    console.error('Leave apply error:', error?.response?.data || error.message);
    throw error;
  }
};

// export const reportIncident = async (incidentData) => {
//   try {
//     const headers = await getAuthHeaders();

//     const formData = new FormData();
//     formData.append('reportedDate', incidentData.reportedDate);
//     formData.append('proposal', incidentData.proposal);
//     formData.append('reportedTo', incidentData.reportedTo);
//     formData.append('description', incidentData.description);
//     formData.append('title', incidentData.title);
//     formData.append('incidentDate', incidentData.incidentDate);
//     formData.append('cctvNumber', 'RO1');
//     formData.append('voice', null);

//     if (incidentData.image?.uri) {
//       formData.append('image', {
//         uri: incidentData.image.uri,
//         name: incidentData.image.fileName || 'incident.jpg',
//         type: incidentData.image.type || 'image/jpeg',
//       });
//     }

//     const response = await axios.post(`${BASE_URL}/incident/upload`, formData, {
//       headers: {
//         ...headers,
//         'Content-Type': 'multipart/form-data',
//       },
//     });

//     return response.data;
//   } catch (err) {
//     console.error('Incident Report Error:', err);
//     throw err;
//   }
// };
// services/api.js (only the updated function shown)
export const reportIncident = async (incidentData) => {
  try {
    const headers = await getAuthHeaders();

    const formData = new FormData();
    // basic fields
    formData.append('reportedDate', incidentData.reportedDate);
    formData.append('proposal', incidentData.proposal);
    // if backend expects array values use reportedTo[] multiple times
    if (Array.isArray(incidentData.reportedTo)) {
      incidentData.reportedTo.forEach((item) => {
        formData.append('reportedTo[]', item);
      });
    } else if (incidentData.reportedTo) {
      // fallback: single string
      formData.append('reportedTo', incidentData.reportedTo);
    }

    formData.append('description', incidentData.description);
    formData.append('title', incidentData.title);
    formData.append('incidentDate', incidentData.incidentDate);

    // extra fields
    if (incidentData.cctvNumber) {
      formData.append('cctvNumber', incidentData.cctvNumber);
    }

    // image file
    if (incidentData.image && incidentData.image.uri) {
      formData.append('image', {
        uri: incidentData.image.uri,
        name: incidentData.image.fileName || 'incident.jpg',
        type: incidentData.image.type || 'image/jpeg',
      });
    }

    // voice file (optional)
    if (incidentData.voice && incidentData.voice.uri) {
      // ensure type and name
      formData.append('voice', {
        uri: incidentData.voice.uri,
        name: incidentData.voice.fileName || 'voice.mp3',
        type: incidentData.voice.type || 'audio/mpeg',
      });
    }

    const response = await axios.post(`${BASE_URL}/incident/upload`, formData, {
      headers: {
        ...headers,
        'Content-Type': 'multipart/form-data',
      },
    });

    return response.data;
  } catch (err) {
    console.error('Incident Report Error:', err.response?.data || err.message || err);
    throw err;
  }
};


export const fetchUserProfile = async () => {
  try {
    const headers = await getAuthHeaders();
    const response = await axios.get(`${BASE_URL}/view-profile`, { headers });
    console.log('User Profile Response:', response.data);
    return response.data.user; // returning only the `user` object
  } catch (error) {
    console.error('Error fetching profile:', error?.response?.data || error.message);
    throw error;
  }
};


export const getUserIncidents = async () => {
  try {
    const userData = await AsyncStorage.getItem('userData');
    const user = JSON.parse(userData);
    // const headers = await getAuthHeaders();

    const response = await axios.get(`${BASE_URL}/incident/user/${user.userId}`, {
      headers: {
        Authorization: `Bearer ${user.token}`,
      },
    });
    return response.data;
  } catch (error) {
    console.error('Error fetching user incidents:', error?.response?.data || error.message);
    throw error;
  }
};



export const getSupervisors = async () => {
  try {
    const headers = await getAuthHeaders(); // Get token from AsyncStorage
    const response = await axios.get(`${BASE_URL}/supervisors`, { headers });
    return response.data.supervisors; // return only the list
  } catch (error) {
    console.error('Error fetching supervisors:', error?.response?.data || error.message);
    throw error;
  }
};

export const getNotifications = async () => {
  try {
    const headers = await getAuthHeaders();
    const response = await axios.get(`${BASE_URL}/notifications`, { headers });
    return response.data.notifications;
  } catch (error) {
    console.error('Error fetching notifications:', error?.response?.data || error.message);
    throw error;
  }
};

export const markNotificationAsRead = async (notificationId) => {
  try {
    const headers = await getAuthHeaders();
    const response = await axios.patch(
      `${BASE_URL}/notifications/read/${notificationId}`,
      {}, // If your API doesn’t require a request body
      { headers }
    );
    return response.data;
  } catch (error) {
    console.error('Error marking notification as read:', error?.response?.data || error.message);
    throw error;
  }
};

export const getOverallReport = async (employeeId, month) => {
  console.log('Fetching overall report for:', { employeeId, month });
  try {
    const headers = await getAuthHeaders();
    const monthParam = (month || new Date().toLocaleString('default', { month: 'long' }))
      .toLowerCase();
    console.log('Using month parameter:', monthParam);
    const response = await axios.get(
      `${BASE_URL}/overall-report/${employeeId}`, // 💥 Path updated here
      {
        headers,
        params: { month: monthParam }, // <-- ✅ pass ?month=october
      }
    );

    console.log('Overall Report Response:', response.data);
    return response.data;
  } catch (error) {
    console.error('Error fetching overall report:', error?.response?.data || error.message);
    throw error;
  }
};

export const getUserById = async (employeeId) => {
  console.log('Fetching user by ID:', employeeId);
  try {
    const headers = await getAuthHeaders(); // Get token from AsyncStorage
    const response = await axios.get(`${BASE_URL}/user-by-id/${employeeId}`, { headers });
    return response.data; // Returns employee details + schedules
  } catch (error) {
    console.error('Error fetching user by ID:', error?.response?.data || error.message);
    throw error;
  }
};
// ✅ Face Verification API
// ✅ Face Verification API
export const verifyFace = async (employeeId, imageUri) => {
  try {
    const token = await AsyncStorage.getItem('userToken'); // Get stored token

    const formData = new FormData();
    formData.append('employeeId', employeeId);
    formData.append('image', {
      uri: imageUri,
      name: 'verify.jpg', // You can make this dynamic if needed
      type: 'image/jpeg',
    });

    const response = await axios.post(
      'http://127.0.0.1:5000/api/verify', // Your Flask endpoint
      formData,
      {
        headers: {
          Authorization: `Bearer ${token}`, // Optional if API requires it
          'Content-Type': 'multipart/form-data',
        },
      }
    );

    return response.data;
  } catch (error) {
    console.error(
      'Face verification error:',
      error?.response?.data || error.message
    );
    throw error;
  }
};

export const completeTaskBlock = async ({ taskId, blockNumber, latitude, longitude }) => {
  try {
    const headers = await getAuthHeaders(); // get token

    const response = await axios.post(
      `${BASE_URL}/complete`,
      {
        taskId,
        blockNumber,
        latitude,
        longitude,
      },
      { headers }
    );

    return response.data;
  } catch (error) {
    console.error('Error completing task block:', error?.response?.data || error.message);
    throw error;
  }
};


export const getTasksList = async () => {
  try {
    const headers = await getAuthHeaders();
    const response = await axios.get(`${BASE_URL}/tasks-list`, { headers });
    return response.data;
  } catch (error) {
    console.error('Error fetching tasks list:', error?.response?.data || error.message);
    throw error;
  }
};


export const getUserTasks = async () => {
  try {
    const headers = await getAuthHeaders(); // get auth headers
    const response = await axios.get(`${BASE_URL}/tasks/user`, { headers });
    return response.data; // This will include status + data array
  } catch (error) {
    console.error('Error fetching user tasks:', error?.response?.data || error.message);
    throw error;
  }
};

export const completeTask = async ({ taskId, spinNumber, blockNumber, latitude, longitude }) => {
  console.log('Completing task with:', { taskId, spinNumber, blockNumber, latitude, longitude });
  try {
    const res = await axios.post(`${BASE_URL}/complete`, {
      taskId,
      spinNumber,
      blockNumber,
      latitude,
      longitude,
    });
    return res.data;
  } catch (err) {
    console.error("Error completing task:", err);
    throw err;
  }
};

export const getTaskMappingsByDate = async (date) => {
  console.log('Fetching task mappings for date:', date);

  try {
    // get logged in user
    const storedUserData = await AsyncStorage.getItem('userData');
    const user = JSON.parse(storedUserData);

    if (!user?.employeeId) {
      throw new Error("Employee ID not found in storage");
    }

    const res = await axios.get(`${BASE_URL}/task-mappings/date?employeeId=EMP001`, {
      params: {
        employeeId: user.employeeId,
        date // YYYY-MM-DD
      },
    });

    return res.data; // { tasks: [...] }
  } catch (err) {
    console.error("Error fetching task mappings by date:", err);
    throw err;
  }
};

export const getUserData = async () => {
  const response = await AsyncStorage.getItem('userData');
  return response;
}

// ✅ Get Users List
export const getUsersList = async () => {
  try {
    const headers = await getAuthHeaders(); // get token from AsyncStorage
    const response = await axios.get(`${BASE_URL}/users-list`, { headers });
    return response.data; // returns array of users
  } catch (error) {
    console.error('Error fetching users list:', error?.response?.data || error.message);
    throw error;
  }
};
export const getSitesList = async () => {
  try {
    const headers = await getAuthHeaders();
    const res = await axios.get(`${BASE_URL}/sites-list`, { headers });
    // Many APIs return an array directly; if your API returns { sites: [...] }, adjust accordingly
    return Array.isArray(res.data) ? res.data : res.data.sites || [];
  } catch (err) {
    console.error('getSitesList error', err?.response?.data || err.message);
    throw err;
  }
};

export const createTask = async (payload) => {
  try {
    const headers = await getAuthHeaders();
    console.log('createTask payload:', payload);
    const response = await axios.post(`${BASE_URL}/tasks-create`, payload, { headers });
    return response.data;
  } catch (err) {
    console.error('createTask error', err?.response?.data || err.message);
    throw err;
  }
};

export const updateTask = async (taskId, payload) => {
  if (!taskId) throw new Error('taskId is required for updateTask');
  try {
    const headers = await getAuthHeaders();
    console.log(`updateTask payload for id=${taskId}:`, payload);
    const response = await axios.put(`${BASE_URL}/tasks-update/${taskId}`, payload, { headers });
    return response.data;
  } catch (err) {
    console.error('updateTask error', err?.response?.data || err.message);
    throw err;
  }
};

export const getClockingPointsList = async () => {
  try {
    const headers = await getAuthHeaders();
    // The endpoint is /clocking-points-list as shown in the Postman screenshot
    const response = await axios.get(`${BASE_URL}/clocking-points-list`, { headers });

    // The Postman screenshot shows data inside a 'data' array.
    // Return the data array for the screen to consume.
    const list = response.data.data || [];
    console.log(`Fetched ${list.length} clocking points.`);
    return list;
  } catch (error) {
    console.error('Error fetching clocking points list:', error?.response?.data || error.message);
    throw error;
  }
};

export const createClockingPoint = async (payload) => {
  try {
    const headers = await getAuthHeaders();
    console.log('Attempting to create clocking point with payload:', payload);

    const response = await axios.post(`${BASE_URL}/clocking-points-create`, payload, { headers });

    console.log('✅ Clocking Point created successfully:', response.data.message);
    return response.data;
  } catch (error) {
    // 🌟 ENHANCED ERROR LOGGING 🌟
    console.error('❌ Error creating clocking point:', {
      status: error.response?.status,
      data: error.response?.data,
      message: error.message,
      payload: payload // Log the payload again on error
    });
    // The server error message is usually in error.response.data.message
    throw new Error(error.response?.data?.message || 'Server error while creating clocking point');
  }
};
export const getSitesAndPointsList = async () => {
  try {
    const headers = await getAuthHeaders();
    // Endpoint is /site-point-mapped as seen in the Postman image
    const response = await axios.get(`${BASE_URL}/sites-mapped`, { headers });

    // Assuming the response structure is { success: true, data: [...] }
    const list = response.data || [];
    console.log(`Fetched ${list.length} mapped sites/points.`);
    return list;
  } catch (error) {
    console.error('❌ Error fetching sites and points list:', error?.response?.data || error.message);
    throw error;
  }
};

export const getClockingPointStatus = async () => {
  try {
    const headers = await getAuthHeaders();
    const userDataString = await AsyncStorage.getItem('userData');
    const userData = userDataString ? JSON.parse(userDataString) : null;
    console.log('User data for clocking point status:', userData);

    const employeeId =
      userData?.employeeId || userData?.employee_id || userData?._id || userData?.id;
    const siteId =
      userData?.site?.siteId || userData?.site?.site_id || userData?.siteId || userData?.site?._id;
    // const shiftId =
    //   userData?.shift?.shift_id || userData?.shift?.shiftId || userData?.shift_id;
    console.log('Fetching clocking point status...', employeeId, siteId);

    if (!employeeId || !siteId) {
      throw new Error('Missing user data (employeeId, siteId, or shiftId) for status check.');
    }

    const params = {
      employeeId,
      siteId,
      // shift_id: shiftId,  // shift_id is still snake, since you used that before
    };
    console.log('Clocking point status params:', params);

    const url = `${BASE_URL}/clocking-point-status?siteId=${siteId}&employeeId=${employeeId}`;
    console.log('Fetching clocking point status from (corrected):', url, 'params:', params);

    const response = await axios.get(url, { headers, params });
    console.log('Clocking point status response (corrected)123:', response.data);
    return response.data;
  } catch (error) {
    console.error('❌ Error fetching clocking point status (corrected):', error?.response?.data || error.message);
    throw error;
  }
};
// Add this to your api.js file

// ✅ Clocking Points Verification API
export const verifyClockingPoint = async (payload) => {
  console.log('Verifying clocking point with payload:', payload);
  try {
    const headers = await getAuthHeaders();

    console.log('📍 Sending clocking point verification:', payload);

    const response = await axios.post(`${BASE_URL}/clocking-points-verify`, payload, { headers });

    console.log('✅ Clocking point verification success:', response.data);
    return response.data;
  } catch (error) {
    console.error('❌ Clocking point verification error:', error?.response?.data || error.message);
    throw error;
  }
};

export const updateClockingPoint = async (pointId, payload) => {
  try {
    const response = await axios.put(
      `${BASE_URL}/clocking-points-update/${pointId}`,
      payload,
      {
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );
    return response.data;
  } catch (error) {
    Alert.alert('Error', 'Failed to update clocking point.');
    throw error.response?.data || error.message;
  }
};

// --- PAYSLIP / PAYMENTS ---
// GET: /payments/user/:userId/year/:year  -> returns { status, message, data:[...] }
export const getPayslipsByYear = async (year) => {
  try {
    const headers = await getAuthHeaders();

    const stored = await AsyncStorage.getItem('userData');
    const user = stored ? JSON.parse(stored) : {};
    const userId =
      user?.userId || user?._id || user?.employeeId || user?.employee_id;

    if (!userId) throw new Error('Missing userId in storage');

    const url = `${BASE_URL}/payments/user/${userId}/year/${year}`;
    const resp = await axios.get(url, { headers });

    // resp.data is the entire response object from the server:
    // { status, message, data: { employee, year, payments, summary } }
    // Return the inner `data` object directly for convenience.
    return resp.data?.data || null;
  } catch (err) {
    console.error('getPayslipsByYear error:', err?.response?.data || err.message);
    throw err;
  }
};

// Optional: if backend ever exposes /payments/:id/pdf (fallback)
export const getPayslipPdfUrl = (paymentId) =>
  `${BASE_URL.replace('/api/keros_app', '')}/payslips/${paymentId}.pdf`;



export const downloadIncidentReportPdf = async (incidentId) => {
  try {
    // build url
    const url = `${BASE_URL}/incident/pdf/${incidentId}`;
    console.log('📄 downloadIncidentReportPdf url:', url);

    // get auth headers (contains Authorization bearer token)
    const headers = await getAuthHeaders();

    const { fs, config } = RNBlobUtil;
    const downloadsDir = fs.dirs.DownloadDir; // Android: /storage/emulated/0/Download
    const fileName = `Incident_Report_${incidentId}.pdf`;
    const targetPath = `${downloadsDir}/${fileName}`;

    console.log('📁 Will save to:', targetPath);

    const options = {
      fileCache: true,
      addAndroidDownloads: {
        useDownloadManager: true, // use native download manager (shows notification)
        notification: true,
        path: targetPath,
        description: 'Downloading incident report',
        mime: 'application/pdf',
        mediaScannable: true,
      },
    };

    const res = await config(options).fetch('GET', url, headers);
    const savedPath = res.path?.() || res.path?.() || res.data; // defensive

    console.log('✅ downloadIncidentReportPdf savedPath:', savedPath);

    return {
      success: true,
      path: savedPath,
      message: 'Downloaded to Downloads folder',
    };
  } catch (err) {
    console.error('❌ downloadIncidentReportPdf error:', err?.response || err);
    return {
      success: false,
      message: err?.message || 'Failed to download',
    };
  }
};

// Add this to services/api.js (place near other get* functions)

/**
 * Get site users / employees for a given site_id
 * Endpoint: GET /sites/site-employees?site_id=SITE-xxxx
 * Returns: { summary: {...}, users: [...] }
 */
export const getSiteEmployees = async (siteId) => {
  if (!siteId) {
    throw new Error('getSiteEmployees: siteId is required');
  }

  try {
    const headers = await getAuthHeaders();
    // use params instead of manually building query string (axios will encode)
    const url = `${BASE_URL}/sites/site-employees`;
    const resp = await axios.get(url, { headers, params: { site_id: siteId } });

    // Expecting response shape like:
    // { message: "...", summary: {...}, users: [...] }
    const data = resp.data || {};

    const summary = data.summary || null;
    const users = Array.isArray(data.users) ? data.users : [];

    return { summary, users };
  } catch (err) {
    // Extract sensible error message
    const server = err?.response?.data;
    const message = server?.message || err.message || 'Failed to fetch site employees';
    console.error('getSiteEmployees error:', { message, server });
    // Re-throw so caller can handle and show error UI
    throw new Error(message);
  }
};


/**
 * Get clocking points for a site
 * Endpoint: GET /sites/site-clockingpoints?site_id=SITE-xxxx
 * Returns: { summary: {...}, data: [...] }
 */
export const getSiteClockingPoints = async (siteId) => {
  if (!siteId) throw new Error('getSiteClockingPoints: siteId is required');
  try {
    const headers = await getAuthHeaders();
    const url = `${BASE_URL}/sites/site-clockingpoints`;
    const resp = await axios.get(url, { headers, params: { site_id: siteId } });

    // expected shape: { success, message, summary, data: [...] }
    const payload = resp.data || {};
    const summary = payload.summary || null;
    const data = Array.isArray(payload.data) ? payload.data : payload.data?.data || [];

    return { summary, data };
  } catch (err) {
    const server = err?.response?.data;
    const message = server?.message || err.message || 'Failed to fetch clocking points';
    console.error('getSiteClockingPoints error:', { message, server });
    throw new Error(message);
  }
};

/**
 * Get site verification status
 * Endpoint: GET /sites/site-verification-status?site_id=SITE-xxxx
 * Returns: { summary, clockingPoints, employees, totalRecords }
 */
// services/api.js (add or replace this function)

export const getSiteVerificationStatus = async (siteId, fromDate, toDate) => {
  if (!siteId) throw new Error('getSiteVerificationStatus: siteId is required');

  // helper: accept Date or string, return YYYY-MM-DD
  const toISODate = (d) => {
    if (!d) return '';
    if (typeof d === 'string') {
      // already YYYY-MM-DD?
      if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
      const parsed = new Date(d);
      if (!isNaN(parsed)) {
        const yyyy = parsed.getFullYear();
        const mm = `${parsed.getMonth() + 1}`.padStart(2, '0');
        const dd = `${parsed.getDate()}`.padStart(2, '0');
        return `${yyyy}-${mm}-${dd}`;
      }
      return d;
    }
    const dt = new Date(d);
    const yyyy = dt.getFullYear();
    const mm = `${dt.getMonth() + 1}`.padStart(2, '0');
    const dd = `${dt.getDate()}`.padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  try {
    const headers = await getAuthHeaders();
    const url = `${BASE_URL}/sites/site-verification-status`;

    const params = { site_id: siteId };

    // attach dates only if provided
    if (fromDate) params.fromDate = toISODate(fromDate);
    if (toDate) params.toDate = toISODate(toDate);

    const resp = await axios.get(url, { headers, params });

    // expected shape: { success, message, summary, clockingPoints, employees, totalRecords }
    const payload = resp.data || {};
    const summary = payload.summary || null;
    const clockingPoints = Array.isArray(payload.clockingPoints) ? payload.clockingPoints : [];
    const employees = Array.isArray(payload.employees) ? payload.employees : [];
    const totalRecords = payload.totalRecords || (employees.length || 0);

    return { summary, clockingPoints, employees, totalRecords };
  } catch (err) {
    const server = err?.response?.data;
    const message = server?.message || err?.message || 'Failed to fetch site verification status';
    console.error('getSiteVerificationStatus error:', { message, server });
    throw new Error(message);
  }
};


// services/api.js
// ...existing imports and exports above

/**
 * Get site attendance for a given site and date range.
 * API: GET /sites/site-attendance?site_id=...&formDate=DD-MM-YYYY&ToDate=DD-MM-YYYY
 *
 * @param {string} siteId
 * @param {string|Date} fromDate (Date object or "DD-MM-YYYY" string)
 * @param {string|Date} toDate   (Date object or "DD-MM-YYYY" string)
 * @returns {object} the response.data from server (summary + employees)
 */
// services/api.js
// ...other imports & helpers above
export const getSiteAttendance = async (siteId, fromDate, toDate) => {
  console.log('getSiteAttendance called with:', { siteId, fromDate, toDate });
  try {
    if (!siteId) throw new Error('siteId is required');

    // Accept Date object or string. Convert to YYYY-MM-DD (API example: 2025-11-01)
    const toISODate = (d) => {
      if (!d) return '';
      if (typeof d === 'string') {
        // if already in ISO-ish form "YYYY-MM-DD" return as-is (basic validation)
        if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
        // try parsing other string formats
        const parsed = new Date(d);
        if (!isNaN(parsed)) {
          const yyyy = parsed.getFullYear();
          const mm = `${parsed.getMonth() + 1}`.padStart(2, '0');
          const dd = `${parsed.getDate()}`.padStart(2, '0');
          return `${yyyy}-${mm}-${dd}`;
        }
        return d; // fallback
      }
      const dt = new Date(d);
      const yyyy = dt.getFullYear();
      const mm = `${dt.getMonth() + 1}`.padStart(2, '0');
      const dd = `${dt.getDate()}`.padStart(2, '0');
      return `${yyyy}-${mm}-${dd}`;
    };

    const fromStr = toISODate(fromDate);
    const toStr = toISODate(toDate);

    const headers = await getAuthHeaders();
    const url = `${BASE_URL}/sites/site-attendance`;
    const resp = await axios.get(url, {
      headers,
      params: {
        site_id: siteId,
        fromDate: fromStr, // <--- note param names match your last example
        toDate: toStr,
      },
    });

    return resp.data;
  } catch (err) {
    console.error('getSiteAttendance error:', err?.response?.data || err.message || err);
    // normalize thrown error
    const message = err?.response?.data?.message || err?.message || 'Failed to fetch site attendance';
    throw new Error(message);
  }
};

/**
 * Update location status (POST /location/status)
 * body: { locationstatus: 'on'|'off' }
 */
export const updateLocationStatus = async (locationstatus, lat, long) => {
  try {
    const headers = await getAuthHeaders();
    const payload = { locationstatus, location_latitude: lat, location_longitude: long };
    console.log('updateLocationStatus payload:', payload);

    const resp = await axios.post(`${BASE_URL}/location/status`, payload, { headers });
    console.log('updateLocationStatus response:', resp.data);
    return resp.data;
  } catch (err) {
    console.error('updateLocationStatus error:', err?.response?.data || err.message);
    // Normalize return shape (similar to your other APIs)
    return {
      status: 'Error',
      message: err?.response?.data?.message || err.message || 'Failed to update location status',
      original: err?.response?.data || null,
    };
  }
};

// ... (rest of the existing api.js content)

/**
 * =================================================================
 * SITE CREATION/MANAGEMENT APIs
 * (Based on Postman screenshots: site_list, sites, sites_update, site_remove)
 * =================================================================
 */

/**
 * Fetches the list of all sites.
 * Endpoint: GET /sites-list
 * Postman response structure suggests an array of sites.
 */
export const fetchSitesList = async () => {
  try {
    const headers = await getAuthHeaders();
    console.log('Fetching sites list...');
    // The Postman screenshot shows the endpoint as GET /sites-list
    const response = await axios.get(`${BASE_URL}/sites-list`, { headers });

    // Assuming the API returns an array of sites, or an object containing an array.
    // Based on Postman image_70c083.png, it looks like a direct JSON array response.
    const sites = Array.isArray(response.data) ? response.data : response.data.sites || response.data.data || [];
    console.log('Sites list response data:', sites);
    console.log(`✅ Fetched ${sites.length} sites.`);
    return sites;
  } catch (error) {
    console.error('❌ fetchSitesList error:', error?.response?.data || error.message);
    throw error;
  }
};

/**
 * Creates a new site.
 * Endpoint: POST /sites
 * Payload format: { sitename, latitude, longitude, geofencingdistance, boundary: [{latitude, longitude}] }
 */
export const createSite = async (siteData) => {
  try {
    const headers = await getAuthHeaders();
    console.log('Creating new site with payload:', siteData);

    // The Postman screenshot shows POST /sites (image_70b945.png)
    const response = await axios.post(`${BASE_URL}/sites`, siteData, { headers });

    console.log('✅ Site created successfully:', response.data);
    return response.data;
  } catch (error) {

    // --- ENHANCED ERROR LOGGING FOR 403/401 ---
    const serverResponse = error.response;
    const errorMessage = serverResponse?.data?.message || error.message;

    console.error('❌ createSite error details:', {
      status: serverResponse?.status,
      message: errorMessage,
      data: serverResponse?.data,
      url: `${BASE_URL}/sites`,
    });

    // Throw a specific error message if it's a 403/401
    if (serverResponse?.status === 403) {
      throw new Error(`Access Denied (403): You do not have permission for site creation. Server message: ${errorMessage}`);
    }
    if (serverResponse?.status === 401) {
      throw new Error(`Unauthorized (401): Invalid or missing authentication token. Server message: ${errorMessage}`);
    }
    // Throw the generic error message for all other errors
    throw new Error(errorMessage || 'Unknown error during site creation.');
  }
};
/**
 * Updates an existing site.
 * Endpoint: PUT /sites-update/:siteId
 * Payload format: { sitename, latitude, longitude, geofencingdistance, boundary: [{latitude, longitude}] }
 */
export const updateSite = async (siteId, siteData) => {
  if (!siteId) throw new Error('Site ID is required for updateSite.');
  try {
    const headers = await getAuthHeaders();
    console.log(`Updating site ID ${siteId} with payload:`, siteData);

    // The Postman screenshot shows PUT /sites-update/:siteId (image_70b923.png)
    const response = await axios.put(`${BASE_URL}/sites/${siteId}`, siteData, { headers });

    console.log(`✅ Site ID ${siteId} updated successfully:`, response.data);
    return response.data;
  } catch (error) {
    console.error('❌ updateSite error:', error?.response?.data || error.message);
    throw error;
  }
};

/**
 * Deletes a site.
 * Endpoint: DELETE /site-remove/:siteId
 */
export const removeSite = async (siteId) => {
  if (!siteId) throw new Error('Site ID is required for removeSite.');
  try {
    const headers = await getAuthHeaders();
    console.log(`Deleting site ID ${siteId}...`);

    // The Postman screenshot shows DELETE /site-remove/:siteId (image_70b52a.png)
    const response = await axios.delete(`${BASE_URL}/sites/${siteId}`, { headers });

    console.log(`✅ Site ID ${siteId} deleted successfully:`, response.data.message);
    return response.data;
  } catch (error) {
    console.error('❌ removeSite error:', error?.response?.data || error.message);
    throw error;
  }
};






