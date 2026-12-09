import { io } from 'socket.io-client';
import { storage } from '../utils/storage';
import { getSignalingServerConfig } from '../utils/webrtcConfig';

let socket = null;

export const getAppSocket = () => {
  if (!socket) {
    const { socketUrl: url } = getSignalingServerConfig();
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
