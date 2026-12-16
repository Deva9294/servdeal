import axios from 'axios';
import { API_URL } from '@/lib/constants';

const api = axios.create({
  baseURL: API_URL.replace(/\/$/, ''),
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    // Try cookie first, then localStorage.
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
    // AuthInit owns session validation. A single endpoint returning 401 must
    // not clear a valid session or redirect the user unexpectedly.
    return Promise.reject(err);
  }
);

export default api;
