const express = require('express');
const router = express.Router();

const DEFAULT_STUNS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' }
];

let meteredCache = { expiresAt: 0, servers: null };

const getStaticIceServers = () => {
  const servers = [];

  const stunEnv = (process.env.STUN_SERVER || process.env.VITE_STUN_SERVER || '').trim();
  if (stunEnv) {
    stunEnv.split(',').map(s => s.trim()).filter(Boolean).forEach(url => {
      servers.push({ urls: url });
    });
  }

  DEFAULT_STUNS.forEach(s => {
    if (!servers.some(existing => existing.urls === s.urls)) {
      servers.push(s);
    }
  });

  if (process.env.ICE_SERVERS_JSON) {
    try {
      const parsed = JSON.parse(process.env.ICE_SERVERS_JSON);
      if (Array.isArray(parsed)) {
        parsed.forEach(item => {
          if (item && item.urls) servers.push(item);
        });
      }
    } catch (err) {
      console.warn('[WebRTC] Invalid ICE_SERVERS_JSON:', err.message);
    }
  }

  const turnUrl = (process.env.TURN_SERVER || process.env.VITE_TURN_SERVER || '').trim();
  if (turnUrl) {
    const turnUrls = turnUrl.split(',').map(s => s.trim()).filter(Boolean);
    const turnConfig = { urls: turnUrls.length === 1 ? turnUrls[0] : turnUrls };
    const turnUser = (process.env.TURN_USERNAME || process.env.VITE_TURN_USERNAME || '').trim();
    const turnCred = (process.env.TURN_CREDENTIAL || process.env.VITE_TURN_CREDENTIAL || '').trim();
    if (turnUser) turnConfig.username = turnUser;
    if (turnCred) turnConfig.credential = turnCred;
    servers.push(turnConfig);
  }

  return servers;
};

const fetchMeteredTurnServers = async () => {
  const domain = (process.env.METERED_APP_DOMAIN || '').trim().replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const apiKey = (process.env.METERED_API_KEY || '').trim();
  if (!domain || !apiKey) return [];

  if (meteredCache.servers && Date.now() < meteredCache.expiresAt) {
    return meteredCache.servers;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3000);
  try {
    const resp = await fetch(`https://${domain}/api/v1/turn/credentials?apiKey=${encodeURIComponent(apiKey)}`, {
      signal: controller.signal
    });
    if (!resp.ok) {
      throw new Error(`Metered TURN API HTTP ${resp.status}`);
    }
    const data = await resp.json();
    const list = Array.isArray(data) ? data.filter(item => item && item.urls) : [];
    if (list.length > 0) {
      meteredCache = {
        expiresAt: Date.now() + 10 * 60 * 1000,
        servers: list
      };
    }
    return list;
  } catch (err) {
    console.warn('[WebRTC] Failed to fetch Metered TURN credentials:', err.message);
    return [];
  } finally {
    clearTimeout(timeout);
  }
};

router.get('/ice-servers', async (req, res) => {
  const staticServers = getStaticIceServers();
  const meteredServers = await fetchMeteredTurnServers();

  // Merge Metered TURN servers + static servers, avoiding duplicates
  const combined = [...staticServers];
  meteredServers.forEach(ms => {
    const key = JSON.stringify(ms.urls);
    if (!combined.some(existing => JSON.stringify(existing.urls) === key)) {
      combined.push(ms);
    }
  });

  const hasTurn = combined.some(s => {
    const urls = Array.isArray(s.urls) ? s.urls : [s.urls];
    return urls.some(u => typeof u === 'string' && (u.startsWith('turn:') || u.startsWith('turns:')));
  });

  res.json({
    success: true,
    iceServers: combined,
    hasTurn
  });
});

module.exports = router;
