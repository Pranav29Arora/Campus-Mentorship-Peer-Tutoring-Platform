import { io } from 'socket.io-client';
import { storage } from '../utils/storage';

const getSocketUrl = () => {
  const apiBase = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5001/api';
  try {
    const url = new URL(apiBase);
    const isStandardPort = (url.protocol === 'https:' && (!url.port || url.port === '443'))
      || (url.protocol === 'http:' && (!url.port || url.port === '80'));
    return isStandardPort
      ? `${url.protocol}//${url.hostname}`
      : `${url.protocol}//${url.hostname}:${url.port}`;
  } catch (e) {
    return 'http://localhost:5001';
  }
};

let socket = null;

export const getAppSocket = () => {
  if (!socket) {
    const url = getSocketUrl();
    const token = storage.getToken();
    socket = io(url, {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 20,
      reconnectionDelay: 2000,
      auth: token && token !== 'null' ? { token } : undefined
    });

    socket.on('connect', () => {
      console.log(`[Realtime Socket] Connected: ${socket.id}`);
    });

    socket.on('disconnect', (reason) => {
      console.log(`[Realtime Socket] Disconnected: ${reason}`);
    });
  }
  return socket;
};
