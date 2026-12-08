const http = require('http');
const { Server } = require('socket.io');
const { ExpressPeerServer } = require('peer');
const { WebSocketServer } = require('ws');
const app = require('./app');
const env = require('./config/env');

const server = http.createServer(app);

// Initialize Socket.io signaling server (destroyUpgrade: false so /peerjs upgrades are not aborted)
const io = new Server(server, {
  destroyUpgrade: false,
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
    credentials: true
  }
});

// Initialize PeerJS server with noServer: true so ws never returns 400 on /socket.io upgrades
let peerWss = null;
let peerWsPath = '/peerjs/peerjs';
const peerServer = ExpressPeerServer(server, {
  debug: true,
  path: '/',
  createWebSocketServer: (options) => {
    peerWsPath = options.path || '/peerjs/peerjs';
    peerWss = new WebSocketServer({ noServer: true });
    return peerWss;
  }
});
peerServer.on('connection', (client) => {
  console.log(`[PeerServer] Client connected: ${client.getId()}`);
});
peerServer.on('disconnect', (client) => {
  console.log(`[PeerServer] Client disconnected: ${client.getId()}`);
});
app.use('/peerjs', peerServer);

// Route WebSocket upgrades cleanly between PeerJS and Socket.io
server.on('upgrade', (req, socket, head) => {
  const pathname = (req.url || '').split('?')[0];
  if (pathname === peerWsPath || pathname.startsWith('/peerjs')) {
    if (peerWss) {
      peerWss.handleUpgrade(req, socket, head, (ws) => {
        peerWss.emit('connection', ws, req);
      });
    } else {
      socket.destroy();
    }
  } else if (!pathname.startsWith('/socket.io')) {
    socket.destroy();
  }
});

const { initSocketEmitter } = require('./utils/socketEmitter');
const { verifyToken } = require('./utils/jwt');
const bookingService = require('./services/bookingService');
initSocketEmitter(io);
app.set('io', io);

// Track which room each socket belongs to, active participants, and collaborative classroom state
const socketRoomMap = {};
const roomParticipants = {}; // { [roomId]: [ { socketId, userId, userName, role, peerId, handRaised } ] }
const roomWhiteboard = {};   // { [roomId]: Array<Stroke> }
const roomCodePad = {};      // { [roomId]: { code: string, language: string } }

// Parse optional JWT or mock token on Socket.io handshake
io.use((socket, next) => {
  const rawToken = socket.handshake.auth?.token;
  if (!rawToken || rawToken === 'null') {
    return next();
  }

  if (typeof rawToken === 'string' && rawToken.startsWith('mock-token-')) {
    const role = rawToken.split('mock-token-')[1];
    socket.user = { id: `mock-user-id-${role}`, role };
    return next();
  }

  try {
    socket.user = verifyToken(rawToken);
  } catch (err) {
    console.warn(`[Signaling] Invalid socket JWT for ${socket.id}: ${err.message}`);
  }
  return next();
});

// WebRTC Socket.io signaling & live classroom coordination
io.on('connection', (socket) => {
  console.log(`[Signaling] Peer connected: ${socket.id}`);

  // Room coordination
  socket.on('join-room', async (roomIdOrData, peerIdParam) => {
    let roomId, peerId, userId, userName, role, token;
    if (typeof roomIdOrData === 'object' && roomIdOrData !== null) {
      roomId = roomIdOrData.roomId || roomIdOrData.bookingId;
      peerId = roomIdOrData.peerId;
      userId = roomIdOrData.userId;
      userName = roomIdOrData.userName;
      role = roomIdOrData.role;
      token = roomIdOrData.token;
    } else {
      roomId = roomIdOrData;
      peerId = peerIdParam;
    }

    if (!roomId || !peerId) {
      console.warn(`[Signaling] Missing roomId or peerId in join-room:`, roomIdOrData, peerIdParam);
      return;
    }

    // Fallback token verification if passed in join-room payload
    if (!socket.user && token && typeof token === 'string' && !token.startsWith('mock-token-')) {
      try {
        socket.user = verifyToken(token);
      } catch (err) {
        console.warn(`[Signaling] Invalid join-room token: ${err.message}`);
      }
    }

    // Authorize real JWT users against the booking record
    if (socket.user && socket.user.id && !String(socket.user.id).startsWith('mock-')) {
      const access = await bookingService.verifyRoomParticipant(socket.user.id, socket.user.role, roomId);
      if (!access.allowed) {
        socket.emit('room-error', { message: access.reason || 'Unauthorized room access.' });
        return;
      }
      userId = socket.user.id;
      role = socket.user.role || role;
    }

    socket.join(roomId);
    socketRoomMap[socket.id] = roomId;

    if (!roomParticipants[roomId]) {
      roomParticipants[roomId] = [];
    }

    // Existing peers before adding newcomer (for deterministic room sync)
    const existingParticipants = roomParticipants[roomId].filter(p => p.socketId !== socket.id);

    // Keep participant tracked by socketId (so two tabs on same user still work for testing)
    const newParticipant = {
      socketId: socket.id,
      userId: userId || `guest_${socket.id}`,
      userName: userName || 'Participant',
      role: role || 'student',
      peerId,
      handRaised: false
    };
    roomParticipants[roomId] = [...existingParticipants, newParticipant];

    console.log(`[Signaling] Socket ${socket.id} (user: ${newParticipant.userId}, peer: ${peerId}) joined room: ${roomId}`);
    console.log(`[Signaling] Active participants in room ${roomId}: ${roomParticipants[roomId].length}`);

    // Update booking meeting status in Supabase
    bookingService.updateMeetingStatus(
      roomId,
      roomParticipants[roomId].length >= 2 ? 'connected' : 'connecting'
    );

    // Send existing participants & collaborative classroom state to the newcomer
    socket.emit('room-participants', existingParticipants);
    if (roomWhiteboard[roomId]?.length) {
      socket.emit('whiteboard-sync', { strokes: roomWhiteboard[roomId] });
    }
    if (roomCodePad[roomId]) {
      socket.emit('code-sync', roomCodePad[roomId]);
    }

    // Notify all other users already in the room that a newcomer joined with their peerId
    socket.to(roomId).emit('user-connected', peerId);
    socket.to(roomId).emit('participant-joined', newParticipant);
  });

  // Relay manual call request / re-negotiation request
  socket.on('request-call', ({ bookingId, fromPeerId, toPeerId }) => {
    console.log(`[Signaling] Requesting call in ${bookingId} from ${fromPeerId} to ${toPeerId}`);
    socket.to(bookingId).emit('call-requested', { fromPeerId, toPeerId, fromSocketId: socket.id });
  });

  // Relay WebRTC SDP offer, answer, or ICE candidate
  socket.on('signal', ({ bookingId, signalData, toSocketId }) => {
    console.log(`[Signaling] Relaying signal from ${socket.id} to room ${bookingId}`);
    if (toSocketId) {
      io.to(toSocketId).emit('signal', {
        signalData,
        fromSocketId: socket.id
      });
    } else {
      socket.to(bookingId).emit('signal', {
        signalData,
        fromSocketId: socket.id
      });
    }
  });

  // Relay microphone or camera mute/toggle changes
  socket.on('media-state-change', ({ bookingId, mediaType, enabled }) => {
    console.log(`[Signaling] Media state changed in room ${bookingId} (${mediaType}: ${enabled})`);
    socket.to(bookingId).emit('peer-media-state-change', {
      fromSocketId: socket.id,
      mediaType,
      enabled
    });
  });

  // Relay screen sharing state changes
  socket.on('screen-share-change', ({ bookingId, isSharing }) => {
    console.log(`[Signaling] Screen share changed in room ${bookingId} (isSharing: ${isSharing})`);
    socket.to(bookingId).emit('peer-screen-share-change', {
      fromSocketId: socket.id,
      isSharing
    });
  });

  // Relay in-call chat messages (supports text + file/link/code attachments)
  socket.on('send-message', ({ bookingId, message, senderName, role, timestamp, attachment }) => {
    console.log(`[Signaling] Chat message in room ${bookingId} from ${senderName}`);
    socket.to(bookingId).emit('receive-message', {
      message,
      senderName,
      role,
      timestamp,
      ...(attachment ? { attachment } : {})
    });
  });

  // Collaborative Whiteboard events
  socket.on('whiteboard-draw', ({ bookingId, stroke }) => {
    if (!bookingId || !stroke) return;
    if (!roomWhiteboard[bookingId]) roomWhiteboard[bookingId] = [];
    // Cap stored strokes to avoid unbounded memory growth during long sessions
    if (roomWhiteboard[bookingId].length > 2000) {
      roomWhiteboard[bookingId].shift();
    }
    roomWhiteboard[bookingId].push(stroke);
    socket.to(bookingId).emit('whiteboard-draw', { stroke, fromSocketId: socket.id });
  });

  socket.on('whiteboard-undo', ({ bookingId }) => {
    if (!bookingId || !roomWhiteboard[bookingId]?.length) return;
    roomWhiteboard[bookingId].pop();
    io.to(bookingId).emit('whiteboard-sync', { strokes: roomWhiteboard[bookingId] });
  });

  socket.on('whiteboard-clear', ({ bookingId }) => {
    if (!bookingId) return;
    roomWhiteboard[bookingId] = [];
    socket.to(bookingId).emit('whiteboard-clear');
  });

  // Collaborative Code Pad events
  socket.on('code-change', ({ bookingId, code, language }) => {
    if (!bookingId || typeof code !== 'string') return;
    roomCodePad[bookingId] = {
      code,
      language: language || roomCodePad[bookingId]?.language || 'javascript'
    };
    socket.to(bookingId).emit('code-sync', { ...roomCodePad[bookingId], fromSocketId: socket.id });
  });

  socket.on('code-language-change', ({ bookingId, language }) => {
    if (!bookingId || !language) return;
    roomCodePad[bookingId] = {
      code: roomCodePad[bookingId]?.code || '',
      language
    };
    socket.to(bookingId).emit('code-language-change', { language, fromSocketId: socket.id });
  });

  // Raise Hand & Quick Reactions
  socket.on('raise-hand', ({ bookingId, raised, userName }) => {
    if (!bookingId) return;
    if (roomParticipants[bookingId]) {
      roomParticipants[bookingId] = roomParticipants[bookingId].map(p =>
        p.socketId === socket.id ? { ...p, handRaised: !!raised } : p
      );
    }
    socket.to(bookingId).emit('peer-hand-raise', {
      fromSocketId: socket.id,
      raised: !!raised,
      userName
    });
  });

  socket.on('send-reaction', ({ bookingId, emoji, senderName }) => {
    if (!bookingId || !emoji) return;
    socket.to(bookingId).emit('receive-reaction', {
      id: `${Date.now()}_${socket.id}`,
      emoji,
      senderName
    });
  });

  // Peer disconnecting or leaving room
  const handleLeave = (socketId) => {
    const roomId = socketRoomMap[socketId];
    if (roomId && roomParticipants[roomId]) {
      const leavingUser = roomParticipants[roomId].find(p => p.socketId === socketId);
      roomParticipants[roomId] = roomParticipants[roomId].filter(p => p.socketId !== socketId);
      if (roomParticipants[roomId].length === 0) {
        delete roomParticipants[roomId];
        delete roomWhiteboard[roomId];
        delete roomCodePad[roomId];
        bookingService.updateMeetingStatus(roomId, 'disconnected');
      } else {
        bookingService.updateMeetingStatus(
          roomId,
          roomParticipants[roomId].length >= 2 ? 'connected' : 'connecting'
        );
      }
      console.log(`[Signaling] Socket ${socketId} left room ${roomId}`);
      socket.to(roomId).emit('user-disconnected', {
        socketId,
        userId: leavingUser?.userId,
        userName: leavingUser?.userName,
        peerId: leavingUser?.peerId
      });
      delete socketRoomMap[socketId];
    }
  };

  socket.on('leave-room', () => handleLeave(socket.id));
  socket.on('disconnect', () => handleLeave(socket.id));
});

const PORT = env.PORT;
const { initEmailService } = require('./utils/sendEmail');

server.listen(PORT, () => {
  console.log(`=============================================================`);
  console.log(`   CampusConnect Server is running on port ${PORT}`);
  console.log(`   Local API URL: http://localhost:${PORT}/api/health`);
  console.log(`=============================================================`);
  initEmailService();
});
