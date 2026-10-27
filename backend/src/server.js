
const http = require('http');
const { Server } = require('socket.io');
const { ExpressPeerServer } = require('peer');
const app = require('./app');
const env = require('./config/env');

const server = http.createServer(app);

// Initialize PeerJS server
const peerServer = ExpressPeerServer(server, {
  debug: true,
  path: '/'
});

peerServer.on('connection', (client) => {
  console.log(`[PeerServer] Client connected: ${client.getId()}`);
});

peerServer.on('disconnect', (client) => {
  console.log(`[PeerServer] Client disconnected: ${client.getId()}`);
});

app.use('/peerjs', peerServer);

// Initialize Socket.IO signaling server
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
    credentials: true
  }
});

// Track participants by booking/room ID.
// bookingId -> Map(socketId -> participant)
const roomUsers = new Map();

// Remove a participant and notify the remaining room members.
const removeParticipant = (socket, socketId) => {
  for (const [bookingId, participants] of roomUsers.entries()) {
    if (!participants.has(socketId)) {
      continue;
    }

    const leavingUser = participants.get(socketId);
    participants.delete(socketId);

    socket.to(bookingId).emit('user-disconnected', {
      socketId,
      userId: leavingUser.userId,
      userName: leavingUser.userName,
      peerId: leavingUser.peerId
    });

    if (participants.size === 0) {
      roomUsers.delete(bookingId);
    }

    console.log(
      `[Signaling] Socket ${socketId} left room ${bookingId}`
    );

    return;
  }
};

io.on('connection', (socket) => {
  console.log(`[Signaling] Peer connected: ${socket.id}`);

  // Join a video-call room
  socket.on('join-room', (payload = {}) => {
    const { bookingId, userId, userName, peerId } = payload;

    if (!bookingId) {
      console.warn('[Signaling] join-room rejected: missing bookingId');
      return;
    }

    socket.join(bookingId);

    if (!roomUsers.has(bookingId)) {
      roomUsers.set(bookingId, new Map());
    }

    const participants = roomUsers.get(bookingId);

    // Prevent duplicate entries for the same socket.
    // Remove a previous socket for the same user if reconnecting.
    for (const [existingSocketId, participant] of participants.entries()) {
      if (
        participant.userId === userId &&
        existingSocketId !== socket.id
      ) {
        participants.delete(existingSocketId);

        socket.to(bookingId).emit('user-disconnected', {
          socketId: existingSocketId,
          userId: participant.userId,
          userName: participant.userName,
          peerId: participant.peerId
        });
      }
    }

    // Get participants already in the room before adding this socket.
    const existingUsers = [...participants.values()].filter(
      (participant) => participant.socketId !== socket.id
    );

    const newParticipant = {
      socketId: socket.id,
      userId,
      userName,
      peerId
    };

    participants.set(socket.id, newParticipant);

    console.log(
      `[Signaling] User ${userId} (${userName}) joined room: ${bookingId}. ` +
      `Active users: ${participants.size}`
    );

    // Preserve both branch event names for frontend compatibility.
    socket.emit('existing-participants', existingUsers);
    socket.emit('room-users', { users: existingUsers });

    // Notify the other participants that someone joined.
    socket.to(bookingId).emit('user-connected', newParticipant);
  });

  // Relay a manual call request / renegotiation request.
  socket.on('request-call', (payload = {}) => {
    const { bookingId, fromPeerId, toPeerId } = payload;

    if (!bookingId) {
      return;
    }

    console.log(
      `[Signaling] Call requested in ${bookingId} ` +
      `from ${fromPeerId} to ${toPeerId}`
    );

    socket.to(bookingId).emit('call-requested', {
      fromPeerId,
      toPeerId,
      fromSocketId: socket.id
    });
  });

  // Relay WebRTC SDP offers, answers, and ICE candidates.
  socket.on('signal', (payload = {}) => {
    const { bookingId, signalData, toSocketId } = payload;

    if (!signalData) {
      return;
    }

    console.log(
      `[Signaling] Relaying signal from ${socket.id}`
    );

    const signalPayload = {
      signalData,
      fromSocketId: socket.id
    };

    if (toSocketId) {
      io.to(toSocketId).emit('signal', signalPayload);
    } else if (bookingId) {
      socket.to(bookingId).emit('signal', signalPayload);
    }
  });

  // Relay microphone and camera state changes.
  socket.on('media-state-change', (payload = {}) => {
    const { bookingId, mediaType, enabled } = payload;

    if (!bookingId) {
      return;
    }

    console.log(
      `[Signaling] Media state changed in ${bookingId}: ` +
      `${mediaType} = ${enabled}`
    );

    socket.to(bookingId).emit('peer-media-state-change', {
      fromSocketId: socket.id,
      mediaType,
      enabled
    });
  });

  // Relay screen-sharing state changes.
  socket.on('screen-share-change', (payload = {}) => {
    const { bookingId, isSharing } = payload;

    if (!bookingId) {
      return;
    }

    console.log(
      `[Signaling] Screen sharing changed in ${bookingId}: ${isSharing}`
    );

    socket.to(bookingId).emit('peer-screen-share-change', {
      fromSocketId: socket.id,
      isSharing
    });
  });

  // Relay in-call chat messages.
  socket.on('send-message', (payload = {}) => {
    const {
      bookingId,
      message,
      senderName,
      role,
      timestamp
    } = payload;

    if (!bookingId) {
      return;
    }

    console.log(
      `[Signaling] Chat message in room ${bookingId} from ${senderName}`
    );

    socket.to(bookingId).emit('receive-message', {
      message,
      senderName,
      role,
      timestamp
    });
  });

  // Handle an explicit request to leave a room.
  socket.on('leave-room', () => {
    removeParticipant(socket, socket.id);
  });

  // Handle unexpected disconnections.
  socket.on('disconnect', () => {
    console.log(`[Signaling] Peer disconnected: ${socket.id}`);
    removeParticipant(socket, socket.id);
  });
});

const PORT = env.PORT;

server.listen(PORT, () => {
  console.log('=============================================================');
  console.log(`   CampusConnect Server is running on port ${PORT}`);
  console.log(`   Local API URL: http://localhost:${PORT}/api/health`);
  console.log('=============================================================');
});
