import axios from 'axios';
import { storage } from '../utils/storage';
import { getApiBaseUrl } from '../utils/webrtcConfig';

const apiClient = axios.create({
  baseURL: getApiBaseUrl(),
  headers: {
    'Content-Type': 'application/json'
  }
});

// Request interceptor to attach JWT token to headers automatically
apiClient.interceptors.request.use(
  (config) => {
    const token = storage.getToken();
    if (token && token !== 'null') {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to surface backend error messages cleanly
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const serverMessage = error.response?.data?.message;
    if (serverMessage) {
      return Promise.reject(new Error(serverMessage));
    }
    return Promise.reject(error);
  }
);

export default apiClient;
