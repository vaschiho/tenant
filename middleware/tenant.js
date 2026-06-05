const db = require('../db');

// In-memory cache: avoids a DB hit on every single request
// Stores results for 60 seconds then re-fetches
const cache = new Map();
const CACHE_TTL_MS = 60_000;

// Subdomains customers cannot use as store names
const RESERVED = new Set([
  'www', 'api', 'admin', 'mail', 'static',
  'cdn', 'app', 'dashboard', 'login', 'signup',
  'blog', 'help', 'support', 'status', 'dev'
]);

async function lookupTenant(host) {
  const now = Date.now();

  // Return cached result if still fresh
  if (cache.has(host)) {
    const entry = cache.get(host);
    if (now - entry.at < CACHE_TTL_MS) return entry.tenant;
  }

  const BASE = process.env.BASE_DOMAIN; // "stores.com"
  let tenant = null;

  if (host.endsWith('.' + BASE)) {
    // Subdomain path: "unlife.stores.com" → subdomain = "unlife"
    const subdomain = host.slice(0, -(BASE.length + 1));

    if (RESERVED.has(subdomain)) {
      cache.set(host, { tenant: null, at: now });
      return null;
    }

    const { rows } = await db.query(
      `SELECT id, subdomain, plan, status
       FROM tenants
       WHERE subdomain = $1
         AND status = 'active'
       LIMIT 1`,
      [subdomain]
    );
    tenant = rows[0] || null;

  } else if (host !== BASE) {
    // Custom domain path (future): "shop.unlife.com"
    const { rows } = await db.query(
      `SELECT id, subdomain, plan, status
       FROM tenants
       WHERE custom_domain = $1
         AND status = 'active'
       LIMIT 1`,
      [host]
    );
    tenant = rows[0] || null;
  }

  // Cache the result (even null — stops hammering DB for bad hosts)
  cache.set(host, { tenant, at: now });
  return tenant;
}

// Export as Express middleware
module.exports = async function tenantMiddleware(req, res, next) {
  try {
    // Strip port if present: "localhost:3000" → "localhost"
    const host = (req.headers.host || '')
      .split(':')[0]
      .toLowerCase()
      .trim();

    if (!host) {
      return res.status(400).json({ error: 'Missing host header' });
    }

    const tenant = await lookupTenant(host);

    if (!tenant) {
      return res.status(404).json({ error: 'Store not found' });
    }

    // Attach tenant to request — available in ALL routes below
    req.tenant = tenant;
    next();

  } catch (err) {
    console.error('[tenant] lookup error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
};
