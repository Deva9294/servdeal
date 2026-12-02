import { io, Socket } from 'socket.io-client';

const URL = process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:5000';
let socket: Socket | null = null;

const readToken = () => {
  if (typeof window === 'undefined') return '';
  const cookieToken = document.cookie.split('; ').find((item) => item.startsWith('token='))?.split('=').slice(1).join('=');
  return localStorage.getItem('token') || cookieToken || '';
};

export const getSocket = () => {
  if (!socket) {
    socket = io(URL, {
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
