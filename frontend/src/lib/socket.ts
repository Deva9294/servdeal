import { io, Socket } from 'socket.io-client';

const getSocketUrl = () => {
  if (process.env.NEXT_PUBLIC_SOCKET_URL) return process.env.NEXT_PUBLIC_SOCKET_URL;
  if (process.env.NEXT_PUBLIC_API_URL) return process.env.NEXT_PUBLIC_API_URL.replace(/\\/api\\/v1\\/?$/, '');
  if (typeof window !== 'undefined' && window.location.host === 'servdeal-frontend.onrender.com') return 'https://servdeal-backend.onrender.com';
  if (typeof window !== 'undefined' && window.location.host.endsWith('.onrender.com')) return `https://${window.location.host.replace('.onrender.com', '')}-backend.onrender.com`;
  return 'http://localhost:5000';
};
let socket: Socket | null = null;

const readToken = () => {
  if (typeof window === 'undefined') return '';
  const cookieToken = document.cookie.split('; ').find((item) => item.startsWith('token='))?.split('=').slice(1).join('=');
  return localStorage.getItem('token') || cookieToken || '';
};

export const getSocket = () => {
  if (!socket) {
    socket = io(getSocketUrl(), {
      autoConnect: false,
      transports: ['websocket', 'polling'],
      withCredentials: true,
      auth: { token: readToken() },
    });
  } else {
    socket.auth = { token: readToken() };
  }
  return socket;
};
