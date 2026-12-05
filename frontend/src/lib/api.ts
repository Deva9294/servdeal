import axios from 'axios';

const getApiUrl = () => {
  if (typeof window !== 'undefined') {
    const host = window.location.host;
    if (host === 'servdeal-frontend.onrender.com') {
      return 'https://servdeal-backend.onrender.com/api/v1';
    }
    if (host.endsWith('.onrender.com')) {
      return `https://${host.replace('.onrender.com', '')}-backend.onrender.com/api/v1`;
    }
  }
  if (process.env.NEXT_PUBLIC_API_URL) return process.env.NEXT_PUBLIC_API_URL;
  return 'http://localhost:5000/api/v1';
};

const api = axios.create({
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const baseURL = getApiUrl();
  // Explicitly build absolute URL — do not rely on axios baseURL merging
  if (config.url && !config.url.startsWith('http')) {
    const cleanBase = baseURL.replace(/\/$/, '');
    const cleanUrl = config.url.replace(/^\//, '');
    config.url = `${cleanBase}/${cleanUrl}`;
  }
  if (typeof window !== 'undefined') {
    // Try cookie first, then localStorage
    const getCookie = (name: string) => {
      const value = `; ${document.cookie}`;
      const parts = value.split(`; ${name}=`);
      if (parts.length === 2) return parts.pop()?.split(';').shift();
      return null;
    };
    const token = getCookie('token') || localStorage.getItem('token');
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    const status = err.response?.status;
    const url = err.config?.url || '';
    // Skip redirect for /auth/me (handled by AuthInit) and for non-401 errors
    // A single dashboard/API request returning 401 must not destroy the whole
    // login session. AuthInit validates the session through /auth/me and only
    // clears credentials when that dedicated check confirms the token is invalid.
    // Keep the original error for the calling screen to handle.
    return Promise.reject(err);
  }
);

export default api;
