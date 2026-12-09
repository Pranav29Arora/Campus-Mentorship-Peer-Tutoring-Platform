const dns = require('dns');
const http = require('http');
const https = require('https');
const { createClient } = require('@supabase/supabase-js');
const env = require('./env');

if (!env.SUPABASE_URL || !env.SUPABASE_KEY) {
  console.warn('⚠️ Supabase credentials missing in backend environment variables.');
}

const fallbackResolver = new dns.Resolver();
fallbackResolver.setServers(['8.8.8.8', '1.1.1.1']);
const dnsCache = new Map(); // hostname -> { address, expiresAt }

/**
 * Custom DNS lookup that tries the OS resolver first and falls back to public DNS
 * (8.8.8.8 / 1.1.1.1) when local campus/ISP DNS returns ENOTFOUND for *.supabase.co.
 */
const resilientLookup = (hostname, options, callback) => {
  const opts = typeof options === 'function' ? {} : (options || {});
  const cb = typeof options === 'function' ? options : callback;

  const reply = (address) => {
    if (opts.all) {
      cb(null, [{ address, family: 4 }]);
    } else {
      cb(null, address, 4);
    }
  };

  dns.lookup(hostname, opts, (err, address, family) => {
    if (!err) {
      return cb(null, address, family);
    }

    const cached = dnsCache.get(hostname);
    if (cached && cached.expiresAt > Date.now()) {
      return reply(cached.address);
    }

    fallbackResolver.resolve4(hostname, (resolveErr, addresses) => {
      if (resolveErr || !addresses?.length) {
        return cb(err);
      }
      const chosen = addresses[0];
      dnsCache.set(hostname, { address: chosen, expiresAt: Date.now() + 5 * 60 * 1000 });
      return reply(chosen);
    });
  });
};

const httpAgent = new http.Agent({ keepAlive: true, lookup: resilientLookup });
const httpsAgent = new https.Agent({ keepAlive: true, lookup: resilientLookup });

/**
 * Fetch implementation backed by Node http/https with resilient DNS lookup,
 * returning a standard Web Response object for @supabase/supabase-js.
 */
const supabaseFetch = async (input, init = {}) => {
  const rawUrl = typeof input === 'string'
    ? input
    : input instanceof URL
      ? input.toString()
      : input.url;

  const urlObj = new URL(rawUrl);
  const method = (init.method || (typeof input === 'object' && input.method) || 'GET').toUpperCase();

  const reqHeaders = {};
  const mergedHeaders = new Headers(
    init.headers || (typeof input === 'object' && input.headers ? input.headers : undefined)
  );
  mergedHeaders.forEach((value, key) => {
    reqHeaders[key] = value;
  });

  let bodyBuffer = null;
  if (init.body !== undefined && init.body !== null && method !== 'GET' && method !== 'HEAD') {
    if (Buffer.isBuffer(init.body)) {
      bodyBuffer = init.body;
    } else if (init.body instanceof ArrayBuffer || ArrayBuffer.isView(init.body)) {
      bodyBuffer = Buffer.from(init.body.buffer || init.body);
    } else {
      bodyBuffer = Buffer.from(String(init.body));
    }
    if (!reqHeaders['content-length']) {
      reqHeaders['content-length'] = String(bodyBuffer.length);
    }
  }

  const transport = urlObj.protocol === 'http:' ? http : https;
  const agent = urlObj.protocol === 'http:' ? httpAgent : httpsAgent;

  return new Promise((resolve, reject) => {
    const req = transport.request(
      urlObj,
      {
        method,
        headers: reqHeaders,
        agent,
        signal: init.signal
      },
      (res) => {
        const chunks = [];
        res.on('data', chunk => chunks.push(chunk));
        res.on('end', () => {
          const buffer = Buffer.concat(chunks);
          const responseHeaders = new Headers();
          Object.entries(res.headers).forEach(([k, v]) => {
            if (Array.isArray(v)) {
              v.forEach(item => responseHeaders.append(k, item));
            } else if (v !== undefined) {
              responseHeaders.set(k, String(v));
            }
          });

          const status = res.statusCode || 500;
          const isNullBodyStatus = status === 204 || status === 205 || status === 304;
          resolve(
            new Response(isNullBodyStatus ? null : buffer, {
              status,
              statusText: res.statusMessage || '',
              headers: responseHeaders
            })
          );
        });
      }
    );

    req.on('error', reject);
    if (bodyBuffer) {
      req.write(bodyBuffer);
    }
    req.end();
  });
};

const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_KEY, {
  auth: {
    persistSession: false,
    autoRefreshToken: false
  },
  global: {
    fetch: supabaseFetch
  }
});

module.exports = supabase;
