/**
 * Resolves the API base URL:
 * - Uses VITE_API_BASE_URL if explicitly provided
 * - Defaults to same-origin '/api' in production builds (single-server Render deploy)
 * - Defaults to 'http://localhost:5001/api' during local Vite development
 */
export const getApiBaseUrl = () => {
  const configured = (import.meta.env.VITE_API_BASE_URL || '').trim();
  if (configured) return configured;
  return import.meta.env.PROD ? '/api' : 'http://localhost:5001/api';
};

/**
 * Derives Socket.io & PeerJS server connection details from getApiBaseUrl()
 * and builds WebRTC ICE servers (STUN + optional TURN) from environment variables.
 */
export const getSignalingServerConfig = () => {
  const apiBase = getApiBaseUrl();

  // Same-origin deployment (e.g. Express serving frontend/dist on Render)
  if (apiBase.startsWith('/')) {
    const isSecure = window.location.protocol === 'https:';
    const targetPort = window.location.port
      ? parseInt(window.location.port, 10)
      : (isSecure ? 443 : 80);

    return {
      socketUrl: window.location.origin,
      targetHost: window.location.hostname,
      targetPort,
      isSecure
    };
  }

  const serverUrl = apiBase.replace(/\/api\/?$/, '');
  let targetHost = window.location.hostname;
  let isSecure = window.location.protocol === 'https:';
  let targetPort = isSecure ? 443 : 5001;

  try {
    const urlObj = new URL(serverUrl);
    isSecure = urlObj.protocol === 'https:';
    targetHost = urlObj.hostname || window.location.hostname;

    if (
      (targetHost === 'localhost' || targetHost === '127.0.0.1') &&
      window.location.hostname !== 'localhost' &&
      window.location.hostname !== '127.0.0.1'
    ) {
      targetHost = window.location.hostname;
    }

    targetPort = urlObj.port ? parseInt(urlObj.port, 10) : (isSecure ? 443 : 80);
  } catch (err) {
    console.warn('[WebRTC] Failed to parse VITE_API_BASE_URL, using fallback:', err);
  }

  const protocol = isSecure ? 'https:' : 'http:';
  const isStandardPort = (isSecure && targetPort === 443) || (!isSecure && targetPort === 80);
  const socketUrl = isStandardPort
    ? `${protocol}//${targetHost}`
    : `${protocol}//${targetHost}:${targetPort}`;

  return {
    socketUrl,
    targetHost,
    targetPort,
    isSecure
  };
};

export const getIceServers = () => {
  const servers = [];

  const envStun = (import.meta.env.VITE_STUN_SERVER || '').trim();
  if (envStun) {
    envStun.split(',').map(s => s.trim()).filter(Boolean).forEach(url => {
      servers.push({ urls: url });
    });
  }

  // Always include reliable public STUN fallbacks
  const fallbackStuns = [
    'stun:stun.l.google.com:19302',
    'stun:stun1.l.google.com:19302',
    'stun:stun2.l.google.com:19302'
  ];
  fallbackStuns.forEach(url => {
    if (!servers.some(s => s.urls === url)) {
      servers.push({ urls: url });
    }
  });

  // Wire up TURN server if configured (critical for campus Wi-Fi / symmetric NAT traversal)
  const turnUrl = (import.meta.env.VITE_TURN_SERVER || '').trim();
  if (turnUrl) {
    const turnUrls = turnUrl.split(',').map(s => s.trim()).filter(Boolean);
    const turnConfig = { urls: turnUrls.length === 1 ? turnUrls[0] : turnUrls };
    const turnUser = (import.meta.env.VITE_TURN_USERNAME || '').trim();
    const turnCred = (import.meta.env.VITE_TURN_CREDENTIAL || '').trim();
    if (turnUser) turnConfig.username = turnUser;
    if (turnCred) turnConfig.credential = turnCred;
    servers.push(turnConfig);
  }

  return servers;
};
