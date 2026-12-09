import React, { useContext, useEffect, useRef, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Navbar from '../components/common/Navbar';
import Footer from '../components/common/Footer';
import WhiteboardPanel from '../components/video/WhiteboardPanel';
import CodePadPanel from '../components/video/CodePadPanel';
import { AuthContext } from '../context/AuthContext';
import { AppContext } from '../context/AppContext';
import { storage } from '../utils/storage';
import { getSignalingServerConfig, getIceServers, fetchRuntimeIceServers } from '../utils/webrtcConfig';
import { 
  Video, VideoOff, Mic, MicOff, MonitorUp, PhoneOff, Users, 
  MessageSquare, Maximize2, Minimize2, Grid, Tv, Send, 
  Sparkles, X, AlertTriangle, RefreshCw, FlipHorizontal,
  PenTool, Code2, Hand, Smile, Paperclip, FileText, Download, Clock
} from 'lucide-react';
import { io } from 'socket.io-client';
import Peer from 'peerjs';

const QUICK_REACTIONS = ['👍', '👏', '❓', '💡', '🎉'];

// Global media track registry so no camera or microphone track can ever be orphaned across unmounts
const globalActiveMediaTracks = new Set();

const VideoCall = () => {
  const { bookingId } = useParams();
  const { user } = useContext(AuthContext);
  const { bookings, completeBooking, fetchBookings } = useContext(AppContext);
  const navigate = useNavigate();

  // WebRTC & Stream states
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [screenStream, setScreenStream] = useState(null);
  const [peerName, setPeerName] = useState('Remote Participant');
  const [connectionState, setConnectionState] = useState('connecting'); // 'connecting' | 'connected'
  const [cameraPermissionError, setCameraPermissionError] = useState(null);
  const [roomError, setRoomError] = useState(null);
  const [iceNotice, setIceNotice] = useState(null);
  const [audioBlocked, setAudioBlocked] = useState(false);

  // Media & Layout controls
  const [cameraActive, setCameraActive] = useState(true);
  const [micActive, setMicActive] = useState(true);
  const [screenShareActive, setScreenShareActive] = useState(false);
  const [peerScreenShareActive, setPeerScreenShareActive] = useState(false);
  const [peerMediaState, setPeerMediaState] = useState({ camera: true, mic: true });
  const [isMirrored, setIsMirrored] = useState(true); // Mirrored for natural right-profile orientation

  // UI & View Mode controls ('stage' | 'grid' | 'whiteboard' | 'code')
  const [viewMode, setViewMode] = useState('stage');
  const [activeTab, setActiveTab] = useState(null); // null | 'chat' | 'participants'
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [socketInstance, setSocketInstance] = useState(null);

  // Interactive Classroom States (Whiteboard, CodePad, Reactions, Hand Raise, Timer)
  const [whiteboardStrokes, setWhiteboardStrokes] = useState([]);
  const [codePadState, setCodePadState] = useState({ code: '', language: 'javascript' });
  const [handRaised, setHandRaised] = useState(false);
  const [peerHandRaised, setPeerHandRaised] = useState(false);
  const [showReactionPicker, setShowReactionPicker] = useState(false);
  const [floatingReactions, setFloatingReactions] = useState([]);
  const [sessionSeconds, setSessionSeconds] = useState(0);
  const [peerPresent, setPeerPresent] = useState(false);

  // In-call Chat state
  const [chatMessages, setChatMessages] = useState([
    { id: 1, senderName: 'System', text: 'Welcome to the live classroom! Audio, video, screen share, whiteboard, code pad, and file sharing are ready.', time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), isSystem: true }
  ]);
  const [newMessage, setNewMessage] = useState('');
  const [unreadChatCount, setUnreadChatCount] = useState(0);

  // DOM Elements & Connection refs
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const screenVideoRef = useRef(null);
  const fileInputRef = useRef(null);
  const activeTabRef = useRef(null);
  const activeRemotePeerIdRef = useRef(null);
  const socketRef = useRef(null);
  const peerRef = useRef(null);
  const currentCallRef = useRef(null);
  const chatBottomRef = useRef(null);
  const containerRef = useRef(null);
  const localStreamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const isUnmountedRef = useRef(false);
  const activeTracksRef = useRef(new Set());
  const mountedVideoElementsRef = useRef(new Set());
  const initSessionIdRef = useRef(0);
  const isTogglingCameraRef = useRef(false);
  const hasTurnRef = useRef(false);
  const iceCheckTimerRef = useRef(null);

  // Keep activeTabRef synced to avoid stale closures in Socket.io listeners
  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  // Live session elapsed timer
  useEffect(() => {
    const timer = setInterval(() => {
      setSessionSeconds(prev => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const formatTimer = (secs) => {
    const mins = Math.floor(secs / 60).toString().padStart(2, '0');
    const rem = (secs % 60).toString().padStart(2, '0');
    return `${mins}:${rem}`;
  };

  // Current Session info
  const booking = bookings.find(b => b.id === bookingId);
  const isMentor = user?.role === 'mentor';

  // Helper to register every media track in the component and global registries
  const registerStreamTracks = useCallback((stream) => {
    if (!stream) return;
    try {
      stream.getTracks().forEach(track => {
        activeTracksRef.current.add(track);
        globalActiveMediaTracks.add(track);
        track.addEventListener('ended', () => {
          activeTracksRef.current.delete(track);
          globalActiveMediaTracks.delete(track);
        });
      });
    } catch (e) {
      console.warn('[WebRTC] Error registering track:', e);
    }
  }, []);

  // Reliably attach a MediaStream to a <video> element and call .play()
  const attachStream = useCallback((videoEl, stream) => {
    if (!videoEl) return;
    if (videoEl.srcObject !== stream) {
      videoEl.srcObject = stream || null;
    }
    if (stream) {
      videoEl.play().catch(() => {
        // Autoplay policy — will unblock on next user gesture
      });
    }
  }, []);

  // Comprehensive stream cleanup — stops ALL media tracks so the camera hardware LED turns OFF immediately
  const stopAllTracks = useCallback(() => {
    console.log('[WebRTC] Stopping all tracks and releasing camera hardware...');
    isUnmountedRef.current = true;
    initSessionIdRef.current++;

    // 1. Close WebRTC RTCPeerConnection and stop its senders
    if (currentCallRef.current) {
      try {
        if (currentCallRef.current.peerConnection) {
          const pc = currentCallRef.current.peerConnection;
          pc.getSenders().forEach(sender => {
            try {
              if (sender.track) {
                sender.track.stop();
                console.log(`[WebRTC] Stopped sender track: ${sender.track.kind}`);
              }
            } catch (e) {}
          });
          pc.close();
        }
        currentCallRef.current.close();
      } catch (e) {}
      currentCallRef.current = null;
    }

    // 2. Stop every tracked track in our active track registries
    const allTracks = new Set([...activeTracksRef.current, ...globalActiveMediaTracks]);
    allTracks.forEach(track => {
      try {
        track.stop();
        console.log(`[WebRTC] Explicitly stopped track: ${track.kind} (${track.label})`);
      } catch (e) {
        console.warn('[WebRTC] Error stopping track:', e);
      }
    });
    activeTracksRef.current.clear();
    globalActiveMediaTracks.clear();

    // 3. Stop every track in known stream refs and current state
    const streamsToStop = [
      localStreamRef.current,
      screenStreamRef.current,
      remoteStreamRef.current,
      localStream,
      screenStream,
      remoteStream
    ].filter(Boolean);

    streamsToStop.forEach(stream => {
      try {
        stream.getTracks().forEach(track => {
          try {
            track.stop();
            console.log(`[WebRTC] Stopped stream track: ${track.kind} (${track.label})`);
          } catch (e) {}
        });
      } catch (e) {}
    });

    localStreamRef.current = null;
    screenStreamRef.current = null;
    remoteStreamRef.current = null;

    // 4. Detach srcObject & pause all mounted video elements
    mountedVideoElementsRef.current.forEach(videoEl => {
      try {
        videoEl.pause();
        videoEl.srcObject = null;
      } catch (e) {}
    });
    mountedVideoElementsRef.current.clear();

    [localVideoRef, remoteVideoRef, screenVideoRef].forEach(ref => {
      if (ref.current) {
        try {
          ref.current.pause();
          ref.current.srcObject = null;
        } catch (e) {}
      }
    });

    // 5. Update React state so UI reflects no active hardware streams
    setLocalStream(null);
    setRemoteStream(null);
    setScreenStream(null);
    setCameraActive(false);
    setMicActive(false);
    setScreenShareActive(false);

    if (iceCheckTimerRef.current) {
      clearTimeout(iceCheckTimerRef.current);
      iceCheckTimerRef.current = null;
    }

    // 6. Disconnect socket and destroy PeerJS
    if (socketRef.current) {
      try {
        socketRef.current.emit('leave-room', { bookingId, userId: user?.id });
        socketRef.current.disconnect();
      } catch (e) {}
      socketRef.current = null;
    }
    setSocketInstance(null);
    if (peerRef.current) {
      try { peerRef.current.destroy(); } catch (e) {}
      peerRef.current = null;
    }

    console.log('[WebRTC] Cleanup complete — camera hardware released.');
  }, [bookingId, user?.id]);

  useEffect(() => {
    if (user && bookings.length === 0 && fetchBookings) {
      fetchBookings();
    }
  }, [user, bookings.length, fetchBookings]);

  // Update peer name when booking details load without triggering WebRTC re-initialization
  useEffect(() => {
    if (booking) {
      setPeerName(isMentor ? booking.studentName || 'Student' : booking.mentorName);
    }
  }, [booking, isMentor]);

  // Main WebRTC Session Lifecycle — runs once on mount per bookingId
  useEffect(() => {
    isUnmountedRef.current = false;
    initializeLocalStream();

    // Ensure camera is released if the user closes/refreshes the tab or navigates
    const handleBeforeUnload = () => stopAllTracks();
    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', handleBeforeUnload);

    return () => {
      isUnmountedRef.current = true;
      initSessionIdRef.current++;
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', handleBeforeUnload);
      stopAllTracks();
    };
  }, [bookingId]);

  useEffect(() => {
    if (activeTab === 'chat') {
      setUnreadChatCount(0);
      chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeTab, chatMessages]);

  // Keep video & audio elements in sync whenever streams or view mode change
  const safePlayMedia = (el, label, onBlocked) => {
    if (!el) return;
    const playPromise = el.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch((err) => {
        if (err?.name === 'AbortError') return; // Benign when srcObject updates or view switches
        if (err?.name === 'NotAllowedError' && onBlocked) {
          onBlocked();
          return;
        }
        console.warn(`[${label}] Playback warning:`, err?.message || err);
      });
    }
  };

  useEffect(() => {
    if (localVideoRef.current) {
      if (localVideoRef.current.srcObject !== (localStream || null)) {
        localVideoRef.current.srcObject = localStream || null;
      }
      if (localStream) {
        safePlayMedia(localVideoRef.current, 'Video');
      }
    }
  }, [localStream, viewMode]);

  useEffect(() => {
    if (remoteVideoRef.current) {
      if (remoteVideoRef.current.srcObject !== (remoteStream || null)) {
        remoteVideoRef.current.srcObject = remoteStream || null;
      }
      if (remoteStream) {
        safePlayMedia(remoteVideoRef.current, 'Video');
      }
    }
  }, [remoteStream, viewMode]);

  useEffect(() => {
    if (screenVideoRef.current) {
      if (screenVideoRef.current.srcObject !== (screenStream || null)) {
        screenVideoRef.current.srcObject = screenStream || null;
      }
      if (screenStream) {
        safePlayMedia(screenVideoRef.current, 'Video');
      }
    }
  }, [screenStream, viewMode]);

  useEffect(() => {
    if (remoteAudioRef.current && remoteStream) {
      if (remoteAudioRef.current.srcObject !== remoteStream) {
        remoteAudioRef.current.srcObject = remoteStream;
      }
      safePlayMedia(remoteAudioRef.current, 'Audio', () => setAudioBlocked(true));
    }
  }, [remoteStream]);

  // 1. Initialize Local Camera/Microphone Stream (Step a: getUserMedia first)
  const initializeLocalStream = async () => {
    const sessionId = ++initSessionIdRef.current;
    setCameraPermissionError(null);

    // Stop any existing stream before getting a new one
    if (localStreamRef.current) {
      try {
        localStreamRef.current.getTracks().forEach(t => t.stop());
      } catch (e) {}
      localStreamRef.current = null;
    }

    try {
      console.log(`[WebRTC] Room ID (Booking ID): "${bookingId}"`);
      console.log('[WebRTC] Requesting local camera and microphone (getUserMedia)...');
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30, max: 30 },
          facingMode: 'user'
        },
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });

      // StrictMode unmount check
      if (isUnmountedRef.current || sessionId !== initSessionIdRef.current) {
        console.log('[WebRTC] Component unmounted during getUserMedia. Stopping tracks.');
        stream.getTracks().forEach(t => t.stop());
        return;
      }

      registerStreamTracks(stream);
      localStreamRef.current = stream;
      setLocalStream(stream);
      setCameraActive(true);
      setMicActive(true);

      // Now continue to WebRTC setup with stream ready
      setupWebRTCAndSignaling(stream);
    } catch (err) {
      console.error('[WebRTC] Camera/mic access failed:', err);
      if (isUnmountedRef.current || sessionId !== initSessionIdRef.current) return;

      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setCameraPermissionError('Camera/microphone permission was denied. Click the camera icon in the browser address bar and allow access, then click Retry.');
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        setCameraPermissionError('No camera or microphone found. Please connect a device and click Retry.');
      } else if (err.name === 'NotReadableError') {
        setCameraPermissionError('Your camera is being used by another app. Close it and click Retry.');
      } else {
        setCameraPermissionError(`Could not start camera: ${err.message}`);
      }

      // Audio-only graceful fallback
      try {
        const audioOnly = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        if (isUnmountedRef.current || sessionId !== initSessionIdRef.current) {
          audioOnly.getTracks().forEach(t => t.stop());
          return;
        }
        registerStreamTracks(audioOnly);
        localStreamRef.current = audioOnly;
        setLocalStream(audioOnly);
        setCameraActive(false);
        setupWebRTCAndSignaling(audioOnly);
      } catch (audioErr) {
        console.error('[WebRTC] Audio-only fallback failed too:', audioErr);
        const emptyStream = new MediaStream();
        localStreamRef.current = emptyStream;
        setLocalStream(emptyStream);
        setupWebRTCAndSignaling(emptyStream);
      }
    }
  };

  // Helper to attach an active call's listeners consistently for both incoming and outgoing calls
  const attachCallListeners = useCallback((call, bindRemoteStream) => {
    if (currentCallRef.current && currentCallRef.current !== call) {
      try {
        currentCallRef.current.close();
      } catch (e) {}
    }
    currentCallRef.current = call;
    activeRemotePeerIdRef.current = call.peer;

    if (iceCheckTimerRef.current) {
      clearTimeout(iceCheckTimerRef.current);
      iceCheckTimerRef.current = null;
    }

    const pc = call.peerConnection;
    const handleIceChange = () => {
      if (!pc) return;
      const state = pc.iceConnectionState;
      console.log(`[WebRTC] ICE state: ${state}`);
      if (state === 'connected' || state === 'completed') {
        if (iceCheckTimerRef.current) {
          clearTimeout(iceCheckTimerRef.current);
          iceCheckTimerRef.current = null;
        }
        setIceNotice(null);
        setConnectionState('connected');
      } else if (state === 'failed') {
        setConnectionState('connecting');
        setIceNotice(
          hasTurnRef.current
            ? 'Direct peer media path failed. Click Sync Call to re-negotiate.'
            : 'Network firewall/NAT blocked direct video & audio. Configure a TURN server on Render so peers on different networks can connect.'
        );
      } else if (state === 'disconnected') {
        setIceNotice('Peer media connection interrupted. Attempting recovery…');
      }
    };

    if (pc) {
      pc.addEventListener('iceconnectionstatechange', handleIceChange);
      if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
        handleIceChange();
      } else {
        iceCheckTimerRef.current = setTimeout(() => {
          if (isUnmountedRef.current || currentCallRef.current !== call) return;
          const st = pc.iceConnectionState;
          if (st !== 'connected' && st !== 'completed') {
            setIceNotice(
              hasTurnRef.current
                ? 'Media connection is taking longer than expected. Click Sync Call if video/audio has not appeared.'
                : 'Peers are on different networks and no TURN relay server is configured — direct P2P video/audio may be blocked by NAT/firewall.'
            );
          }
        }, 9000);
      }
    }

    call.on('stream', (incomingRemoteStream) => {
      bindRemoteStream(incomingRemoteStream);
    });

    call.on('close', () => {
      console.log('[WebRTC] Peer call closed');
      if (currentCallRef.current === call) {
        if (iceCheckTimerRef.current) {
          clearTimeout(iceCheckTimerRef.current);
          iceCheckTimerRef.current = null;
        }
        setRemoteStream(null);
        remoteStreamRef.current = null;
        activeRemotePeerIdRef.current = null;
        setConnectionState('connecting');
      }
    });

    call.on('error', (err) => {
      console.error('[PeerJS] Call error:', err);
    });
  }, []);

  // Deterministic tie-breaker so only one peer initiates a WebRTC call (prevents simultaneous-call glare)
  const shouldInitiateCall = (myPeerId, remotePeerId) => {
    if (!myPeerId || !remotePeerId) return false;
    return String(myPeerId) > String(remotePeerId);
  };

  // 2. Setup WebRTC & Socket.io Signaling with strict ordering
  const setupWebRTCAndSignaling = async (stream) => {
    const { socketUrl, targetHost, targetPort, isSecure } = getSignalingServerConfig();
    const { iceServers, hasTurn } = await fetchRuntimeIceServers();
    if (isUnmountedRef.current) return;
    hasTurnRef.current = hasTurn;
    const token = storage.getToken();

    console.log(`[WebRTC] Connecting signaling socket to: ${socketUrl}`);
    const socket = io(socketUrl, {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 10,
      auth: token && token !== 'null' ? { token } : undefined
    });
    socketRef.current = socket;
    setSocketInstance(socket);

    console.log(`[WebRTC] Initializing PeerJS: host=${targetHost}, port=${targetPort}, secure=${isSecure}, iceServers=${iceServers.length}, turnEnabled=${hasTurn}`);
    const peer = new Peer(undefined, {
      host: targetHost,
      port: targetPort,
      secure: isSecure,
      path: '/peerjs',
      config: {
        iceServers,
        iceCandidatePoolSize: 10
      }
    });
    peerRef.current = peer;

    // Helper to safely bind incoming stream to state (single useEffect owns .play() cleanly)
    const bindRemoteStream = (remoteMediaStream) => {
      if (!remoteMediaStream) return;
      if (remoteStreamRef.current?.id === remoteMediaStream.id) return;
      console.log('[WebRTC] 5. Stream received from peer! Tracks:', remoteMediaStream.getTracks().map(t => `${t.kind}:${t.enabled}`));
      registerStreamTracks(remoteMediaStream);
      remoteStreamRef.current = remoteMediaStream;
      setRemoteStream(remoteMediaStream);
      const pcState = currentCallRef.current?.peerConnection?.iceConnectionState;
      if (!pcState || pcState === 'connected' || pcState === 'completed') {
        setConnectionState('connected');
      }
    };

    const callRemotePeer = (remotePeerId) => {
      if (!remotePeerId || remotePeerId === peer.id) return;
      if (
        currentCallRef.current &&
        currentCallRef.current.peer === remotePeerId &&
        currentCallRef.current.open &&
        remoteStreamRef.current
      ) {
        return;
      }
      activeRemotePeerIdRef.current = remotePeerId;
      const currentStream = localStreamRef.current || stream;
      console.log(`[WebRTC] Calling peer ${remotePeerId} with local stream...`);
      const outgoingCall = peer.call(remotePeerId, currentStream);
      if (outgoingCall) {
        attachCallListeners(outgoingCall, bindRemoteStream);
      }
    };

    // Step b: Register peer.on("call") to answer with my stream BEFORE joining the room
    peer.on('call', (incomingCall) => {
      console.log('[WebRTC] 4. peer.on("call"): Incoming call received from remote peerId:', incomingCall.peer);
      const currentStream = localStreamRef.current || stream;
      incomingCall.answer(currentStream);
      attachCallListeners(incomingCall, bindRemoteStream);
    });

    peer.on('error', (err) => {
      console.error('[PeerJS] Peer error:', err);
    });

    // Step c: Deterministic single-initiator signaling on user-connected & room-participants
    socket.on('user-connected', (data) => {
      const remotePeerId = typeof data === 'object' && data !== null ? data.peerId : data;
      console.log('[WebRTC] 3. socket.on("user-connected"): Newcomer peerId =', remotePeerId);
      setPeerPresent(true);
      activeRemotePeerIdRef.current = remotePeerId;
      if (shouldInitiateCall(peer.id, remotePeerId)) {
        callRemotePeer(remotePeerId);
      } else {
        // Polite side yields; fallback initiates only if the other peer fails to call within 3.5s
        setTimeout(() => {
          if (!isUnmountedRef.current && !currentCallRef.current && !remoteStreamRef.current && peerRef.current?.id) {
            callRemotePeer(remotePeerId);
          }
        }, 3500);
      }
    });

    socket.on('room-participants', (participants) => {
      if (!Array.isArray(participants) || participants.length === 0) return;
      const remotePeer = participants.find(p => p.peerId && p.peerId !== peer.id);
      if (!remotePeer) return;
      setPeerPresent(true);
      if (remotePeer.userName) setPeerName(remotePeer.userName);
      if (remotePeer.handRaised) setPeerHandRaised(true);
      activeRemotePeerIdRef.current = remotePeer.peerId;
      if (shouldInitiateCall(peer.id, remotePeer.peerId)) {
        callRemotePeer(remotePeer.peerId);
      } else {
        setTimeout(() => {
          if (!isUnmountedRef.current && !currentCallRef.current && !remoteStreamRef.current && peerRef.current?.id) {
            callRemotePeer(remotePeer.peerId);
          }
        }, 3500);
      }
    });

    socket.on('call-requested', ({ fromPeerId }) => {
      const targetPeer = fromPeerId || activeRemotePeerIdRef.current;
      if (targetPeer && shouldInitiateCall(peer.id, targetPeer)) {
        callRemotePeer(targetPeer);
      }
    });

    socket.on('room-error', ({ message }) => {
      stopAllTracks();
      setRoomError(message || 'You are not authorized to access this tutoring room.');
    });

    // Step d: Only after peer.on("open") fires, emit "join-room" with roomId and my peer ID
    peer.on('open', (localPeerId) => {
      console.log('[WebRTC] 1. peer.on("open"): Local peer ID =', localPeerId);
      console.log(`[WebRTC] 2. Emitting "join-room" with roomId = "${bookingId}", peerId = "${localPeerId}"`);
      socket.emit('join-room', {
        roomId: bookingId,
        bookingId,
        peerId: localPeerId,
        userId: user?.id || `user_${Date.now()}`,
        userName: user?.name || 'Participant',
        role: user?.role || 'student',
        token
      });
    });

    // In-call UI, media, and classroom relay listeners
    socket.on('peer-media-state-change', ({ mediaType, enabled }) => {
      setPeerMediaState(prev => ({ ...prev, [mediaType]: enabled }));
    });

    socket.on('peer-screen-share-change', ({ isSharing }) => {
      setPeerScreenShareActive(isSharing);
      if (isSharing) setViewMode('stage');
    });

    socket.on('peer-hand-raise', ({ raised, userName }) => {
      setPeerHandRaised(!!raised);
      if (raised) {
        setChatMessages(prev => [
          ...prev,
          {
            id: Date.now(),
            senderName: 'System',
            text: `${userName || peerName} raised their hand.`,
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            isSystem: true
          }
        ]);
      }
    });

    socket.on('receive-reaction', ({ id, emoji, senderName }) => {
      const reactionId = id || `${Date.now()}_${Math.random()}`;
      setFloatingReactions(prev => [...prev.slice(-8), { id: reactionId, emoji, senderName }]);
      setTimeout(() => {
        setFloatingReactions(prev => prev.filter(r => r.id !== reactionId));
      }, 2600);
    });

    socket.on('whiteboard-sync', ({ strokes }) => {
      if (Array.isArray(strokes)) setWhiteboardStrokes(strokes);
    });

    socket.on('code-sync', (payload) => {
      if (payload && typeof payload.code === 'string') {
        setCodePadState({ code: payload.code, language: payload.language || 'javascript' });
      }
    });

    socket.on('receive-message', ({ message, senderName, role, timestamp, attachment }) => {
      setChatMessages(prev => [
        ...prev,
        {
          id: Date.now(),
          senderName,
          role,
          text: message,
          attachment: attachment || null,
          time: timestamp || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          isSystem: false
        }
      ]);
      setUnreadChatCount(prev => (activeTabRef.current === 'chat' ? 0 : prev + 1));
    });

    socket.on('user-disconnected', () => {
      console.log('[Signaling] Remote peer disconnected from room');
      setPeerPresent(false);
      setConnectionState('connecting');
      setRemoteStream(null);
      remoteStreamRef.current = null;
      activeRemotePeerIdRef.current = null;
      setPeerScreenShareActive(false);
      setPeerHandRaised(false);
      if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
      if (remoteAudioRef.current) remoteAudioRef.current.srcObject = null;
    });
  };

  // Shared helper to swap a video track (camera or screen) or renegotiate if the call began audio-only
  const replaceOrRenegotiateVideoTrack = async (newVideoTrack, fallbackStream) => {
    const pc = currentCallRef.current?.peerConnection;
    if (pc) {
      const senders = pc.getSenders();
      let videoSender = senders.find(s => s.track?.kind === 'video');
      if (!videoSender && newVideoTrack) {
        videoSender = senders.find(s => !s.track && pc.getTransceivers?.().some(t => t.sender === s && t.receiver?.track?.kind === 'video'));
      }
      if (videoSender) {
        await videoSender.replaceTrack(newVideoTrack);
        return;
      }
    }

    // If the session started without a video sender (e.g. audio-only) and we now have a track, re-call the active peer
    if (newVideoTrack && peerRef.current && activeRemotePeerIdRef.current && fallbackStream) {
      try {
        const reCall = peerRef.current.call(activeRemotePeerIdRef.current, fallbackStream);
        if (reCall) {
          attachCallListeners(reCall, (remoteMediaStream) => {
            registerStreamTracks(remoteMediaStream);
            remoteStreamRef.current = remoteMediaStream;
            setRemoteStream(remoteMediaStream);
            setConnectionState('connected');
          });
        }
      } catch (err) {
        console.warn('[WebRTC] Video renegotiation failed:', err);
      }
    }
  };

  // Toggle Camera On/Off (Physically releases camera hardware so laptop LED turns off)
  const toggleCamera = async () => {
    if (isTogglingCameraRef.current) return;
    isTogglingCameraRef.current = true;

    try {
      if (cameraActive) {
        // TURN CAMERA OFF: stop the hardware track so the laptop camera LED turns OFF
        console.log('[WebRTC] Turning camera OFF and releasing hardware...');
        const stream = localStreamRef.current || localStream;
        if (stream) {
          stream.getVideoTracks().forEach(track => {
            try {
              track.stop(); // Releases laptop camera hardware and turns off LED
              activeTracksRef.current.delete(track);
              globalActiveMediaTracks.delete(track);
            } catch (e) {}
            stream.removeTrack(track);
          });
        }

        try {
          await replaceOrRenegotiateVideoTrack(null, null);
        } catch (e) {}

        // Trigger state updates with remaining audio tracks
        const remainingTracks = (localStreamRef.current?.getTracks() || []);
        const freshStream = new MediaStream(remainingTracks);
        localStreamRef.current = freshStream;
        setLocalStream(freshStream);
        setCameraActive(false);

        socketRef.current?.emit('media-state-change', {
          bookingId,
          mediaType: 'camera',
          enabled: false
        });
      } else {
        // TURN CAMERA ON: acquire a new hardware track and replace in WebRTC peer
        console.log('[WebRTC] Turning camera back ON...');
        const newStream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
          audio: false
        });

        const newVideoTrack = newStream.getVideoTracks()[0];
        if (!newVideoTrack) return;

        registerStreamTracks(newStream);

        let stream = localStreamRef.current;
        if (!stream) {
          stream = new MediaStream();
          localStreamRef.current = stream;
        }

        // Remove any old/ended video tracks
        stream.getVideoTracks().forEach(t => stream.removeTrack(t));
        stream.addTrack(newVideoTrack);

        const freshStream = new MediaStream(stream.getTracks());
        localStreamRef.current = freshStream;
        setLocalStream(freshStream);
        setCameraActive(true);
        setCameraPermissionError(null);

        try {
          await replaceOrRenegotiateVideoTrack(newVideoTrack, freshStream);
        } catch (e) {
          console.warn('[WebRTC] replaceTrack error:', e);
        }

        socketRef.current?.emit('media-state-change', {
          bookingId,
          mediaType: 'camera',
          enabled: true
        });
      }
    } catch (err) {
      console.error('[WebRTC] Error toggling camera:', err);
      setCameraPermissionError('Could not access camera. Please check browser permissions.');
    } finally {
      isTogglingCameraRef.current = false;
    }
  };

  // Toggle Microphone Mute/Unmute
  const toggleMic = () => {
    const stream = localStreamRef.current || localStream;
    const newMicState = !micActive;
    if (stream) {
      stream.getAudioTracks().forEach(track => {
        track.enabled = newMicState;
      });
    }
    setMicActive(newMicState);

    socketRef.current?.emit('media-state-change', {
      bookingId,
      mediaType: 'mic',
      enabled: newMicState
    });
  };

  // Real Screen Share (`getDisplayMedia`) Toggle
  const toggleScreenShare = async () => {
    if (screenShareActive) {
      stopScreenSharing();
    } else {
      startScreenSharing();
    }
  };

  const startScreenSharing = async () => {
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: { cursor: 'always' },
        audio: false
      });

      registerStreamTracks(displayStream);
      const screenTrack = displayStream.getVideoTracks()[0];
      setScreenStream(displayStream);
      screenStreamRef.current = displayStream;
      setScreenShareActive(true);
      setViewMode('stage');

      if (screenVideoRef.current) {
        screenVideoRef.current.srcObject = displayStream;
      }

      const outgoingCombined = new MediaStream([
        ...(localStreamRef.current?.getAudioTracks() || []),
        screenTrack
      ]);
      await replaceOrRenegotiateVideoTrack(screenTrack, outgoingCombined);

      socketRef.current?.emit('screen-share-change', {
        bookingId,
        isSharing: true
      });

      // Handle browser's native "Stop Sharing" floating bar event
      screenTrack.onended = () => {
        stopScreenSharing();
      };
    } catch (err) {
      console.warn('[ScreenShare] Screen share cancelled or denied:', err);
      setScreenShareActive(false);
    }
  };

  const stopScreenSharing = async () => {
    const currentScreenStream = screenStreamRef.current || screenStream;
    if (currentScreenStream) {
      currentScreenStream.getTracks().forEach(track => track.stop());
      setScreenStream(null);
      screenStreamRef.current = null;
    }
    setScreenShareActive(false);

    // Restore camera video track in WebRTC sender
    const cameraTrack = localStreamRef.current?.getVideoTracks()[0] || null;
    try {
      await replaceOrRenegotiateVideoTrack(cameraTrack, localStreamRef.current);
    } catch (e) {
      console.warn('[ScreenShare] Error restoring camera track:', e);
    }

    socketRef.current?.emit('screen-share-change', {
      bookingId,
      isSharing: false
    });
  };

  // Toggle Raise Hand
  const toggleHandRaise = () => {
    const nextRaised = !handRaised;
    setHandRaised(nextRaised);
    socketRef.current?.emit('raise-hand', {
      bookingId,
      raised: nextRaised,
      userName: user?.name || 'Participant'
    });
  };

  // Send Quick Emoji Reaction
  const handleSendReaction = (emoji) => {
    const id = `${Date.now()}_self`;
    setFloatingReactions(prev => [...prev.slice(-8), { id, emoji, senderName: 'You' }]);
    setTimeout(() => {
      setFloatingReactions(prev => prev.filter(r => r.id !== id));
    }, 2600);
    setShowReactionPicker(false);

    socketRef.current?.emit('send-reaction', {
      bookingId,
      emoji,
      senderName: user?.name || 'Participant'
    });
  };

  // Share File / Image / Notes Attachment in Chat (up to 1.5 MB)
  const handleFileShare = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > 1.5 * 1024 * 1024) {
      setChatMessages(prev => [
        ...prev,
        {
          id: Date.now(),
          senderName: 'System',
          text: 'File too large. Please share files under 1.5 MB directly in chat.',
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          isSystem: true
        }
      ]);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const attachment = {
        name: file.name,
        type: file.type || 'application/octet-stream',
        size: file.size,
        dataUrl: reader.result
      };
      const msgObj = {
        id: Date.now(),
        senderName: user?.name || 'Participant',
        role: user?.role || 'student',
        text: `Shared file: ${file.name}`,
        attachment,
        time: timeStr,
        isSystem: false
      };
      setChatMessages(prev => [...prev, msgObj]);
      socketRef.current?.emit('send-message', {
        bookingId,
        message: msgObj.text,
        senderName: msgObj.senderName,
        role: msgObj.role,
        timestamp: timeStr,
        attachment
      });
    };
    reader.readAsDataURL(file);
  };

  // Send In-Call Chat Message
  const handleSendMessage = (e) => {
    e.preventDefault();
    if (!newMessage.trim()) return;

    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const msgObj = {
      id: Date.now(),
      senderName: user?.name || 'Participant',
      role: user?.role || 'student',
      text: newMessage.trim(),
      time: timeStr,
      isSystem: false
    };

    setChatMessages(prev => [...prev, msgObj]);

    if (socketRef.current) {
      socketRef.current.emit('send-message', {
        bookingId,
        message: newMessage.trim(),
        senderName: user?.name || 'Participant',
        role: user?.role || 'student',
        timestamp: timeStr
      });
    }

    setNewMessage('');
  };

  // Fullscreen Toggle
  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen().catch(err => {
        console.warn('Fullscreen request failed:', err);
      });
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(err => {
        console.warn('Exit fullscreen failed:', err);
      });
      setIsFullscreen(false);
    }
  };

  // End Meeting Call
  const handleEndCall = async () => {
    console.log('[VideoCall] Ending call requested by user');
    // 1. Immediately turn off camera and audio hardware
    stopAllTracks();

    // 2. If mentor, prompt for session completion
    if (isMentor) {
      if (window.confirm('Tutoring session finished. Would you like to mark this session as completed?')) {
        try {
          await completeBooking(bookingId);
        } catch (e) {
          console.error('[VideoCall] Failed to complete booking:', e);
        }
      }
    }
    // 3. Return to role dashboard
    navigate(`/${user?.role || 'student'}/dashboard`);
  };

  // Callback refs — assign stream srcObject to any visible video element dynamically
  const localVideoCallback = useCallback((el) => {
    localVideoRef.current = el;
    if (el) {
      mountedVideoElementsRef.current.add(el);
      const activeStream = localStreamRef.current || localStream;
      if (activeStream && el.srcObject !== activeStream) {
        el.srcObject = activeStream;
      }
      if (activeStream) {
        el.play().catch(() => {});
      }
    }
  }, [localStream]);

  const remoteVideoCallback = useCallback((el) => {
    remoteVideoRef.current = el;
    if (el) {
      mountedVideoElementsRef.current.add(el);
      const activeStream = remoteStreamRef.current || remoteStream;
      if (activeStream && el.srcObject !== activeStream) {
        el.srcObject = activeStream;
      }
      if (activeStream) {
        el.play().catch(() => {});
      }
    }
  }, [remoteStream]);

  const screenVideoCallback = useCallback((el) => {
    screenVideoRef.current = el;
    if (el) {
      mountedVideoElementsRef.current.add(el);
      const activeStream = screenStreamRef.current || screenStream;
      if (activeStream && el.srcObject !== activeStream) {
        el.srcObject = activeStream;
      }
      if (activeStream) {
        el.play().catch(() => {});
      }
    }
  }, [screenStream]);

  const handleSyncCall = () => {
    setIceNotice(null);
    if (socketRef.current && peerRef.current) {
      console.log('[WebRTC] Manual sync requested by user');
      if (activeRemotePeerIdRef.current) {
        socketRef.current.emit('request-call', {
          bookingId,
          fromPeerId: peerRef.current.id,
          toPeerId: activeRemotePeerIdRef.current
        });
      }
      socketRef.current.emit('join-room', {
        roomId: bookingId,
        bookingId,
        userId: user?.id || `user_${Date.now()}`,
        userName: user?.name || 'Participant',
        role: user?.role || 'student',
        peerId: peerRef.current.id,
        token: storage.getToken()
      });
    }
  };

  const handleEnableAudio = () => {
    if (remoteAudioRef.current) {
      remoteAudioRef.current.play()
        .then(() => setAudioBlocked(false))
        .catch(() => {});
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-dark-bg text-slate-100 font-sans" ref={containerRef}>
      {/* Dedicated Hidden Audio Element for crystal clear, un-muted voice playback */}
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />
      <Navbar />

      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col">

        {/* Room Authorization Error Banner */}
        {roomError && (
          <div className="glass-panel p-4 rounded-2xl border border-rose-500/40 bg-rose-500/10 flex items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-400 flex-shrink-0" />
              <p className="text-sm font-semibold text-rose-300">{roomError}</p>
            </div>
            <button
              onClick={() => navigate(`/${user?.role || 'student'}/dashboard`)}
              className="px-3 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 text-xs font-semibold border border-rose-500/30"
            >
              Back to Dashboard
            </button>
          </div>
        )}

        {/* Camera Permission Error Banner */}
        {cameraPermissionError && (
          <div className="glass-panel p-4 rounded-2xl border border-amber-500/40 bg-amber-500/10 flex items-start gap-3 mb-4">
            <AlertTriangle className="w-5 h-5 text-amber-400 mt-0.5 flex-shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-semibold text-amber-300">{cameraPermissionError}</p>
              <p className="text-xs text-amber-400/70 mt-1">You can still participate via audio only. To enable camera, allow permissions in the browser and click Retry.</p>
            </div>
            <button
              onClick={initializeLocalStream}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-xs font-semibold border border-amber-500/30 transition-all"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Retry
            </button>
          </div>
        )}

        {/* Network ICE / TURN Diagnostic & Audio Autoplay Banners */}
        {iceNotice && (
          <div className="glass-panel p-4 rounded-2xl border border-amber-500/40 bg-slate-900 flex items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-400 flex-shrink-0" />
              <p className="text-xs sm:text-sm font-semibold text-amber-200">{iceNotice}</p>
            </div>
            <button
              onClick={handleSyncCall}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 flex-shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Sync Call
            </button>
          </div>
        )}

        {audioBlocked && (
          <div className="glass-panel p-3.5 rounded-2xl border border-emerald-500/40 bg-slate-900 flex items-center justify-between gap-3 mb-4">
            <p className="text-xs sm:text-sm font-semibold text-emerald-300">
              Browser paused remote audio autoplay. Click Enable Audio to hear {peerName}.
            </p>
            <button
              onClick={handleEnableAudio}
              className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold flex-shrink-0"
            >
              Enable Audio
            </button>
          </div>
        )}

        {/* Header Bar: Room Info & Controls */}
        <div className="glass-panel p-4 rounded-2xl border border-slate-800 bg-slate-900/60 mb-4 flex justify-between items-center flex-wrap gap-4">
          <div className="flex items-center gap-3 text-left">
            <span className="w-10 h-10 rounded-xl bg-gradient-to-tr from-brand-500 to-indigo-600 flex items-center justify-center shadow-md">
              <Tv className="w-5 h-5 text-white" />
            </span>
            <div>
              <h2 className="text-base font-bold text-white leading-tight flex items-center gap-2 flex-wrap">
                {booking?.subject || 'Campus Tutoring Room'}
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-brand-500/10 text-brand-400 border border-brand-500/20 font-bold uppercase tracking-wider">
                  Live Class
                </span>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700 font-mono flex items-center gap-1">
                  <Clock className="w-3 h-3 text-brand-400" />
                  {formatTimer(sessionSeconds)}
                </span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Participant: <strong className="text-slate-200">{peerName}</strong> ({isMentor ? 'Mentee' : 'Mentor'}) • You are <strong className="text-brand-400">{user?.name}</strong> ({isMentor ? 'Mentor' : 'Student'})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Workspace / View Mode Switcher */}
            <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800">
              {[
                { id: 'stage', label: 'Stage', icon: Tv, title: 'Stage View (Speaker / Screen Share)' },
                { id: 'grid', label: 'Grid', icon: Grid, title: 'Grid View (Equal tiles)' },
                { id: 'whiteboard', label: 'Board', icon: PenTool, title: 'Interactive Shared Whiteboard' },
                { id: 'code', label: 'Code', icon: Code2, title: 'Collaborative Code & Notes Pad' }
              ].map(({ id, label, icon: Icon, title }) => (
                <button
                  key={id}
                  onClick={() => setViewMode(id)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    viewMode === id
                      ? 'bg-brand-500 text-white shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                  title={title}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{label}</span>
                </button>
              ))}
            </div>

            {/* Signal & Connection Status */}
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs">
              <span className={`w-2.5 h-2.5 rounded-full ${
                connectionState === 'connected' ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500 animate-ping'
              }`} />
              <span className="font-semibold text-slate-300">
                {connectionState === 'connected' ? 'Connected (WebRTC)' : 'Waiting for peer…'}
              </span>
            </div>

            {/* Sync / Reconnect Call Button if waiting */}
            {connectionState !== 'connected' && (
              <button
                onClick={handleSyncCall}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-500/20 hover:bg-brand-500/30 text-brand-300 border border-brand-500/30 text-xs font-semibold transition-all"
                title="Retry connecting with peer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Sync Call
              </button>
            )}
          </div>
        </div>

        {/* Main Stage Grid & Drawer Section */}
        <div className="relative flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch mb-4 min-h-[500px]">
          
          {/* Floating Emoji Reactions Overlay */}
          {floatingReactions.length > 0 && (
            <div className="pointer-events-none fixed bottom-28 left-1/2 -translate-x-1/2 z-50 flex gap-3">
              {floatingReactions.map(r => (
                <div
                  key={r.id}
                  className="px-3 py-1.5 rounded-full bg-slate-900/90 border border-slate-700 shadow-2xl flex items-center gap-1.5 animate-bounce"
                >
                  <span className="text-xl">{r.emoji}</span>
                  <span className="text-[11px] font-semibold text-slate-200">{r.senderName}</span>
                </div>
              ))}
            </div>
          )}

          {/* Video / Classroom Stage Area */}
          <div className={`${activeTab ? 'lg:col-span-8 xl:col-span-9' : 'lg:col-span-12'} transition-all duration-300 flex flex-col gap-3`}>

            {/* Whiteboard or Collaborative Code Pad Mode */}
            {(viewMode === 'whiteboard' || viewMode === 'code') ? (
              <div className="flex-1 flex flex-col lg:flex-row gap-4 min-h-[460px]">
                <div className="flex-1 flex flex-col">
                  {viewMode === 'whiteboard' ? (
                    <WhiteboardPanel
                      socket={socketInstance}
                      bookingId={bookingId}
                      initialStrokes={whiteboardStrokes}
                      onStrokesChange={setWhiteboardStrokes}
                    />
                  ) : (
                    <CodePadPanel
                      socket={socketInstance}
                      bookingId={bookingId}
                      initialCode={codePadState.code}
                      initialLanguage={codePadState.language}
                      onStateChange={setCodePadState}
                    />
                  )}
                </div>

                {/* Side Video Strip so participants stay visible while collaborating */}
                <div className="flex lg:flex-col gap-3 lg:w-56">
                  <div className="relative flex-1 lg:flex-none aspect-video rounded-2xl overflow-hidden border border-slate-800 bg-slate-950">
                    <video
                      ref={remoteVideoCallback}
                      autoPlay
                      muted
                      playsInline
                      className="w-full h-full object-cover"
                    />
                    {!remoteStream && (
                      <div className="absolute inset-0 bg-slate-950/90 flex items-center justify-center text-[11px] text-amber-400 font-semibold p-2 text-center">
                        Waiting for {peerName}…
                      </div>
                    )}
                    <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-slate-950/80 text-[10px] font-bold text-white flex items-center gap-1">
                      {peerName}
                      {peerHandRaised && <Hand className="w-3 h-3 text-amber-400" />}
                    </span>
                  </div>

                  <div className="relative flex-1 lg:flex-none aspect-video rounded-2xl overflow-hidden border border-slate-800 bg-slate-950">
                    <video
                      ref={localVideoCallback}
                      autoPlay
                      muted
                      playsInline
                      className={`w-full h-full object-cover ${isMirrored ? 'transform -scale-x-100' : ''}`}
                    />
                    {(!localStream || !cameraActive) && (
                      <div className="absolute inset-0 bg-slate-950/90 flex items-center justify-center text-xs text-slate-400 font-bold">
                        Camera Off
                      </div>
                    )}
                    <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-slate-950/80 text-[10px] font-bold text-white flex items-center gap-1">
                      You
                      {handRaised && <Hand className="w-3 h-3 text-amber-400" />}
                    </span>
                  </div>
                </div>
              </div>
            ) : (screenShareActive || peerScreenShareActive) && viewMode === 'stage' ? (
              /* Screen Share Stage View (Both local and remote screen share render real video) */
              <div className="relative flex-1 glass-panel rounded-3xl overflow-hidden border border-emerald-500/30 bg-slate-950 flex items-center justify-center min-h-[420px] shadow-2xl">
                {screenShareActive && screenStream ? (
                  <video
                    ref={screenVideoCallback}
                    autoPlay
                    muted
                    playsInline
                    className="w-full h-full object-contain rounded-3xl"
                  />
                ) : (
                  <video
                    ref={remoteVideoCallback}
                    autoPlay
                    muted
                    playsInline
                    className="w-full h-full object-contain rounded-3xl"
                  />
                )}

                {/* Floating Screen Share Badge */}
                <div className="absolute top-4 left-4 px-3 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 text-xs font-bold flex items-center gap-2 backdrop-blur-md">
                  <MonitorUp className="w-4 h-4" />
                  <span>{screenShareActive ? 'You are Sharing Screen' : `${peerName}'s Screen`}</span>
                </div>

                {/* PiP Local Camera on Right Profile Side */}
                <div className="absolute bottom-4 right-4 w-40 sm:w-48 aspect-video rounded-2xl overflow-hidden border-2 border-slate-700 shadow-2xl bg-slate-900 z-10">
                  <video
                    ref={localVideoCallback}
                    autoPlay
                    muted
                    playsInline
                    className={`w-full h-full object-cover rounded-2xl ${isMirrored ? 'transform -scale-x-100' : ''}`}
                  />
                  {(!localStream || !cameraActive) && (
                    <div className="absolute inset-0 bg-slate-950/90 flex items-center justify-center text-xs text-slate-400 font-bold z-10">
                      {cameraActive ? (user?.name?.charAt(0) || 'Y') : 'Camera Off'}
                    </div>
                  )}
                  <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-slate-950/80 text-[10px] font-bold text-white z-20">
                    You
                  </span>
                  <button
                    onClick={() => setIsMirrored(prev => !prev)}
                    className="absolute top-2 right-2 p-1 rounded-lg bg-slate-950/80 hover:bg-slate-850 text-slate-300 border border-slate-700/60 z-20"
                    title="Flip camera"
                  >
                    <FlipHorizontal className="w-3 h-3 text-brand-400" />
                  </button>
                </div>
              </div>
            ) : viewMode === 'grid' ? (
              /* Balanced Grid View: Remote Peer on Left, Local User Camera on Right Profile Side */
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1">
                
                {/* Tile 1: Remote Peer (Left side) */}
                <div className="relative glass-panel rounded-3xl overflow-hidden border border-slate-800 bg-slate-950 flex items-center justify-center min-h-[320px]">
                  <video
                    ref={remoteVideoCallback}
                    autoPlay
                    muted
                    playsInline
                    className="w-full h-full object-cover rounded-3xl"
                  />
                  {!remoteStream && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-center p-6 bg-slate-950/95 z-10 backdrop-blur-sm">
                      <img
                        src={isMentor ? "https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=150" : "https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150"}
                        alt={peerName}
                        className="w-24 h-24 rounded-full border-2 border-indigo-500 object-cover shadow-lg"
                      />
                      <div>
                        <h4 className="text-base font-bold text-white">{peerName}</h4>
                        <p className="text-xs text-amber-400 mt-1 animate-pulse">Waiting for the other person to join…</p>
                      </div>
                    </div>
                  )}

                  {remoteStream && !peerMediaState.camera && (
                    <div className="absolute inset-0 bg-slate-950/90 flex flex-col items-center justify-center gap-2 text-slate-400 z-10">
                      <VideoOff className="w-8 h-8 text-slate-600" />
                      <span className="text-xs font-semibold">{peerName} turned off camera</span>
                    </div>
                  )}

                  {peerHandRaised && (
                    <div className="absolute top-4 left-4 px-3 py-1 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-300 text-xs font-bold flex items-center gap-1.5 z-20 animate-pulse">
                      <Hand className="w-3.5 h-3.5" />
                      Hand Raised
                    </div>
                  )}

                  <div className="absolute bottom-4 left-4 px-3 py-1 rounded-xl bg-slate-900/80 backdrop-blur-md border border-slate-800 text-xs font-bold text-white flex items-center gap-2 z-20">
                    <span>{peerName}</span>
                    <span className="text-[10px] text-amber-400 font-mono">({isMentor ? 'Mentee' : 'Mentor'})</span>
                    {!peerMediaState.mic && <MicOff className="w-3.5 h-3.5 text-rose-400 ml-1" />}
                  </div>
                </div>

                {/* Tile 2: Local Participant Camera (Right profile side) */}
                <div className="relative glass-panel rounded-3xl overflow-hidden border border-slate-800 bg-slate-950 flex items-center justify-center min-h-[320px]">
                  <video
                    ref={localVideoCallback}
                    autoPlay
                    muted
                    playsInline
                    className={`w-full h-full object-cover rounded-3xl ${isMirrored ? 'transform -scale-x-100' : ''}`}
                  />
                  {(!localStream || !cameraActive) && (
                    <div className="absolute inset-0 bg-slate-950/90 flex flex-col items-center justify-center gap-3 z-10">
                      <div className="w-20 h-20 rounded-full bg-brand-500/20 border-2 border-brand-500 flex items-center justify-center text-xl font-extrabold text-brand-400">
                        {user?.name?.charAt(0) || 'Y'}
                      </div>
                      <span className="text-xs text-slate-400">{cameraActive ? 'Starting camera…' : 'Camera Off'}</span>
                    </div>
                  )}

                  {handRaised && (
                    <div className="absolute top-4 left-4 px-3 py-1 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-300 text-xs font-bold flex items-center gap-1.5 z-20">
                      <Hand className="w-3.5 h-3.5" />
                      Your Hand is Raised
                    </div>
                  )}

                  <div className="absolute bottom-4 left-4 px-3 py-1 rounded-xl bg-slate-900/80 backdrop-blur-md border border-slate-800 text-xs font-bold text-white flex items-center gap-2 z-20">
                    <span>{user?.name} (You)</span>
                    <span className="text-[10px] text-brand-400 font-mono">({user?.role})</span>
                    {!micActive && <MicOff className="w-3.5 h-3.5 text-rose-400 ml-1" />}
                  </div>

                  {/* Flip / Mirror Button */}
                  <div className="absolute top-4 right-4 z-20">
                    <button
                      onClick={() => setIsMirrored(prev => !prev)}
                      className="px-2.5 py-1 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-700/60 text-slate-300 text-xs flex items-center gap-1.5 backdrop-blur-md transition-all shadow-sm"
                      title="Toggle Camera Mirror / Right Profile"
                    >
                      <FlipHorizontal className="w-3.5 h-3.5 text-brand-400" />
                      <span className="text-[11px] font-medium">{isMirrored ? 'Mirrored' : 'Unmirrored'}</span>
                    </button>
                  </div>
                </div>

              </div>
            ) : (
              /* Stage View Default: Main Featured Remote + PiP Local */
              <div className="relative flex-1 glass-panel rounded-3xl overflow-hidden border border-slate-800 bg-slate-950 flex items-center justify-center min-h-[420px]">

                {/* Main Featured Remote Stream (muted here because remoteAudioRef plays unmuted audio cleanly) */}
                <video
                  ref={remoteVideoCallback}
                  autoPlay
                  muted
                  playsInline
                  className="absolute inset-0 w-full h-full object-cover"
                />
                {!remoteStream && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-8 space-y-4 bg-slate-950/95 z-10 backdrop-blur-sm">
                    <div className="relative">
                      <img
                        src={isMentor ? "https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=200" : "https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=200"}
                        alt={peerName}
                        className="w-32 h-32 rounded-full border-4 border-indigo-500/50 object-cover shadow-2xl"
                      />
                      <span className="absolute bottom-1 right-1 w-5 h-5 rounded-full bg-amber-500 border-2 border-slate-950 animate-pulse" />
                    </div>
                    <div>
                      <h3 className="text-xl font-bold text-white">{peerName}</h3>
                      <p className="text-xs text-slate-400 mt-1">
                        {isMentor ? 'Student Mentee' : 'Senior Peer Mentor'} • {booking?.department || 'Academic Peer'}
                      </p>
                      <p className="text-xs text-amber-400 mt-2 animate-pulse">Waiting for the other person to join…</p>
                    </div>
                  </div>
                )}

                {remoteStream && !peerMediaState.camera && (
                  <div className="absolute inset-0 bg-slate-950/90 flex flex-col items-center justify-center gap-2 text-slate-400 z-10">
                    <VideoOff className="w-10 h-10 text-slate-600" />
                    <p className="text-sm font-semibold">{peerName} paused video</p>
                  </div>
                )}

                {peerHandRaised && (
                  <div className="absolute top-4 right-4 px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-300 text-xs font-bold flex items-center gap-1.5 z-20 animate-pulse">
                    <Hand className="w-4 h-4" />
                    {peerName} raised hand
                  </div>
                )}

                {remoteStream && !peerMediaState.mic && (
                  <div className="absolute top-4 left-4 px-3 py-1.5 rounded-xl bg-rose-500/20 border border-rose-500/30 text-rose-400 text-xs font-bold flex items-center gap-1.5 z-20">
                    <MicOff className="w-3.5 h-3.5" />
                    {peerName} Muted
                  </div>
                )}

                {/* PiP Local Video Thumbnail (Right Profile Side) */}
                <div className="absolute bottom-4 right-4 w-40 sm:w-48 aspect-video rounded-2xl overflow-hidden border-2 border-slate-700 shadow-2xl bg-slate-900 z-10">
                  <video
                    ref={localVideoCallback}
                    autoPlay
                    muted
                    playsInline
                    className={`w-full h-full object-cover rounded-2xl ${isMirrored ? 'transform -scale-x-100' : ''}`}
                  />
                  {(!localStream || !cameraActive) && (
                    <div className="absolute inset-0 bg-slate-950/90 flex items-center justify-center text-xs text-slate-400 font-bold z-10">
                      {cameraActive ? (user?.name?.charAt(0) || 'Y') : 'Camera Off'}
                    </div>
                  )}

                  <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-slate-950/80 text-[10px] font-bold text-white z-20 flex items-center gap-1">
                    You
                    {handRaised && <Hand className="w-3 h-3 text-amber-400" />}
                  </span>

                  <button
                    onClick={() => setIsMirrored(prev => !prev)}
                    className="absolute top-2 right-2 p-1 rounded-lg bg-slate-950/80 hover:bg-slate-850 text-slate-300 border border-slate-700/60 z-20"
                    title="Flip camera"
                  >
                    <FlipHorizontal className="w-3 h-3 text-brand-400" />
                  </button>
                </div>

              </div>
            )}

          </div>

          {/* Right Side Drawer (Chat / Participants) */}
          {activeTab && (
            <div className="lg:col-span-4 xl:col-span-3 glass-panel rounded-3xl border border-slate-800 bg-slate-900/90 flex flex-col overflow-hidden shadow-2xl animate-fade-in">
              
              {/* Drawer Header */}
              <div className="p-4 border-b border-slate-800 flex justify-between items-center">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  {activeTab === 'chat' ? (
                    <>
                      <MessageSquare className="w-4 h-4 text-brand-400" />
                      Live In-Call Chat
                    </>
                  ) : (
                    <>
                      <Users className="w-4 h-4 text-indigo-400" />
                      Participants ({connectionState === 'connected' || peerPresent ? 2 : 1})
                    </>
                  )}
                </h3>
                <button
                  type="button"
                  aria-label="Close side drawer"
                  onClick={() => setActiveTab(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Drawer Content */}
              {activeTab === 'chat' ? (
                <div className="flex-1 flex flex-col justify-between p-4 overflow-hidden">
                  
                  {/* Messages Feed */}
                  <div className="flex-1 overflow-y-auto space-y-3 pr-1 text-left text-xs">
                    {chatMessages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`p-3 rounded-2xl ${
                          msg.isSystem
                            ? 'bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-center font-medium'
                            : msg.senderName === user?.name
                            ? 'bg-brand-500/20 border border-brand-500/30 text-slate-100 ml-4'
                            : 'bg-slate-800 border border-slate-700 text-slate-200 mr-4'
                        }`}
                      >
                        {!msg.isSystem && (
                          <div className="flex justify-between items-center mb-1 text-[10px] text-slate-400 font-semibold">
                            <span className="text-white">{msg.senderName}</span>
                            <span>{msg.time}</span>
                          </div>
                        )}
                        <p className="leading-relaxed break-words">{msg.text}</p>
                        {msg.attachment && (
                          <div className="mt-2 pt-2 border-t border-slate-700/60">
                            {msg.attachment.type?.startsWith('image/') && (
                              <img
                                src={msg.attachment.dataUrl}
                                alt={msg.attachment.name}
                                className="max-h-36 rounded-xl mb-2 border border-slate-700"
                              />
                            )}
                            <a
                              href={msg.attachment.dataUrl}
                              download={msg.attachment.name}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900/80 hover:bg-slate-900 text-brand-300 font-semibold text-[11px] border border-slate-700"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              <span className="truncate max-w-[140px]">{msg.attachment.name}</span>
                              <Download className="w-3 h-3" />
                            </a>
                          </div>
                        )}
                      </div>
                    ))}
                    <div ref={chatBottomRef} />
                  </div>

                  {/* Message Input + File Share */}
                  <form onSubmit={handleSendMessage} className="mt-3 flex gap-1.5 items-center">
                    <input
                      ref={fileInputRef}
                      type="file"
                      onChange={handleFileShare}
                      className="hidden"
                      accept="image/*,.pdf,.txt,.js,.py,.cpp,.java,.md,.doc,.docx"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-400 hover:text-white hover:border-slate-700"
                      title="Share study material or screenshot (max 1.5 MB)"
                    >
                      <Paperclip className="w-4 h-4" />
                    </button>
                    <input
                      aria-label="Chat message"
                      name="chatMessage"
                      type="text"
                      value={newMessage}
                      onChange={(e) => setNewMessage(e.target.value)}
                      placeholder="Type message or link..."
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-brand-500"
                    />
                    <button
                      type="submit"
                      aria-label="Send message"
                      className="p-2.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white shadow-md"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>

                </div>
              ) : (
                /* Participants List Drawer */
                <div className="p-4 space-y-3 text-left">
                  
                  {/* Participant 1: Local User */}
                  <div className="p-3 rounded-2xl bg-slate-850 border border-slate-800 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-brand-500 flex items-center justify-center text-xs font-bold text-white">
                        {user?.name?.charAt(0) || 'Y'}
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                          {user?.name} (You)
                          {handRaised && <Hand className="w-3.5 h-3.5 text-amber-400" />}
                        </h4>
                        <p className="text-[10px] text-slate-400 capitalize">{user?.role} Host</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-400">
                      {micActive ? <Mic className="w-3.5 h-3.5 text-emerald-400" /> : <MicOff className="w-3.5 h-3.5 text-rose-400" />}
                      {cameraActive ? <Video className="w-3.5 h-3.5 text-emerald-400" /> : <VideoOff className="w-3.5 h-3.5 text-rose-400" />}
                    </div>
                  </div>

                  {/* Participant 2: Remote Peer */}
                  <div className="p-3 rounded-2xl bg-slate-850 border border-slate-800 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-indigo-500 flex items-center justify-center text-xs font-bold text-white">
                        {peerName.charAt(0)}
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                          {peerName}
                          {peerHandRaised && <Hand className="w-3.5 h-3.5 text-amber-400" />}
                        </h4>
                        <p className="text-[10px] text-slate-400 capitalize">
                          {isMentor ? 'Student Mentee' : 'Senior Mentor'} • {connectionState === 'connected' ? 'Online' : 'Joining…'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-400">
                      {peerMediaState.mic ? <Mic className="w-3.5 h-3.5 text-emerald-400" /> : <MicOff className="w-3.5 h-3.5 text-rose-400" />}
                      {peerMediaState.camera ? <Video className="w-3.5 h-3.5 text-emerald-400" /> : <VideoOff className="w-3.5 h-3.5 text-rose-400" />}
                    </div>
                  </div>

                </div>
              )}

            </div>
          )}

        </div>

        {/* Bottom Meeting Control Dock (Google Meet / Zoom Bar) */}
        <div className="glass-panel p-3.5 rounded-2xl border border-slate-800 bg-slate-900/80 flex justify-between items-center gap-4 flex-wrap">
          
          {/* Left info badge */}
          <div className="hidden sm:flex items-center gap-2 text-xs text-slate-400 font-medium">
            <Sparkles className="w-4 h-4 text-brand-400" />
            <span>CampusConnect Live Classroom</span>
          </div>

          {/* Center Call Control Buttons */}
          <div className="relative flex items-center gap-2.5 sm:gap-3 mx-auto sm:mx-0 flex-wrap justify-center">
            
            {/* Mic Toggle */}
            <button
              onClick={toggleMic}
              className={`p-3.5 rounded-2xl border transition-all duration-200 ${
                micActive
                  ? 'bg-slate-800 border-slate-700 hover:bg-slate-700 text-white shadow-md'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-400 hover:bg-rose-500/20'
              }`}
              title={micActive ? 'Mute Microphone' : 'Unmute Microphone'}
            >
              {micActive ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
            </button>

            {/* Camera Toggle */}
            <button
              onClick={toggleCamera}
              className={`p-3.5 rounded-2xl border transition-all duration-200 ${
                cameraActive
                  ? 'bg-slate-800 border-slate-700 hover:bg-slate-700 text-white shadow-md'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-400 hover:bg-rose-500/20'
              }`}
              title={cameraActive ? 'Turn Camera Off' : 'Turn Camera On'}
            >
              {cameraActive ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
            </button>

            {/* Screen Share Toggle */}
            <button
              onClick={toggleScreenShare}
              className={`p-3.5 rounded-2xl border transition-all duration-200 ${
                screenShareActive
                  ? 'bg-emerald-500 border-emerald-400 text-white shadow-lg shadow-emerald-500/20 animate-pulse'
                  : 'bg-slate-800 border-slate-700 hover:bg-slate-700 text-white shadow-md'
              }`}
              title={screenShareActive ? 'Stop Sharing Screen' : 'Share Screen'}
            >
              <MonitorUp className="w-5 h-5" />
            </button>

            {/* Raise Hand Toggle */}
            <button
              onClick={toggleHandRaise}
              className={`p-3.5 rounded-2xl border transition-all duration-200 ${
                handRaised
                  ? 'bg-amber-500 border-amber-400 text-slate-950 shadow-lg shadow-amber-500/20'
                  : 'bg-slate-800 border-slate-700 hover:bg-slate-700 text-white shadow-md'
              }`}
              title={handRaised ? 'Lower Hand' : 'Raise Hand'}
            >
              <Hand className="w-5 h-5" />
            </button>

            {/* Quick Reaction Picker */}
            <div className="relative">
              <button
                onClick={() => setShowReactionPicker(prev => !prev)}
                className={`p-3.5 rounded-2xl border transition-all duration-200 ${
                  showReactionPicker
                    ? 'bg-indigo-500 border-indigo-400 text-white'
                    : 'bg-slate-800 border-slate-700 hover:bg-slate-700 text-white shadow-md'
                }`}
                title="Send Quick Reaction"
              >
                <Smile className="w-5 h-5" />
              </button>
              {showReactionPicker && (
                <div className="absolute bottom-14 left-1/2 -translate-x-1/2 flex items-center gap-1.5 p-2 rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl z-30">
                  {QUICK_REACTIONS.map(emoji => (
                    <button
                      key={emoji}
                      type="button"
                      aria-label={`Send reaction ${emoji}`}
                      onClick={() => handleSendReaction(emoji)}
                      className="w-9 h-9 rounded-xl hover:bg-slate-800 flex items-center justify-center text-lg transition-transform hover:scale-125"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* End Call Button */}
            <button
              onClick={handleEndCall}
              className="p-3.5 rounded-2xl bg-rose-600 hover:bg-rose-700 border border-rose-500 text-white shadow-lg shadow-rose-600/30 transition-all duration-200 ml-1"
              title="End Call"
            >
              <PhoneOff className="w-5 h-5" />
            </button>

          </div>

          {/* Right Action Drawers */}
          <div className="flex items-center gap-2">
            
            {/* Participants Drawer Toggle */}
            <button
              onClick={() => setActiveTab(activeTab === 'participants' ? null : 'participants')}
              className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-all ${
                activeTab === 'participants'
                  ? 'bg-indigo-500/20 border-indigo-500 text-indigo-400'
                  : 'bg-slate-850 border-slate-800 text-slate-400 hover:text-white'
              }`}
              title="Participants"
            >
              <Users className="w-4 h-4" />
              <span className="hidden md:inline">Participants</span>
            </button>

            {/* In-Call Chat Drawer Toggle */}
            <button
              onClick={() => setActiveTab(activeTab === 'chat' ? null : 'chat')}
              className={`relative p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-all ${
                activeTab === 'chat'
                  ? 'bg-brand-500/20 border-brand-500 text-brand-400'
                  : 'bg-slate-850 border-slate-800 text-slate-400 hover:text-white'
              }`}
              title="In-Call Chat"
            >
              <MessageSquare className="w-4 h-4" />
              <span className="hidden md:inline">Chat</span>
              {unreadChatCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-brand-500 text-white text-[9px] font-bold flex items-center justify-center">
                  {unreadChatCount}
                </span>
              )}
            </button>

            {/* Fullscreen Toggle */}
            <button
              onClick={toggleFullscreen}
              className="p-3 rounded-xl bg-slate-850 border border-slate-800 text-slate-400 hover:text-white transition-all"
              title="Toggle Fullscreen"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

          </div>

        </div>

      </div>

      <Footer />
    </div>
  );
};

export default VideoCall;
