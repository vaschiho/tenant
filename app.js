require('dotenv').config();
const express    = require('express');
const helmet     = require('helmet');
const cors       = require('cors');
const rateLimit  = require('express-rate-limit');

const tenantMiddleware = require('./middleware/tenant');
const storeRoutes      = require('./routes/stores');
const authRoutes       = require('./routes/auth');
const productRoutes    = require('./routes/products');

const app  = express();
app.set('trust proxy', 1);
const PORT = process.env.PORT || 3000;

// ── Security headers ──────────────────────────────
app.use(helmet());

// ── CORS — allow your frontend domains ────────────
app.use(cors({
  origin: (origin, callback) => {
    // Allow any subdomain of stores.com + no origin (mobile/Postman)
    const BASE = process.env.BASE_DOMAIN;
    if (!origin || origin.endsWith('.' + BASE) || origin === `https://${BASE}`) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
}));

// ── Rate limiting — 100 requests per IP per 15 mins ──
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: { error: 'Too many requests, slow down' }
});
app.use(limiter);

// ── Parse JSON bodies ─────────────────────────────
app.use(express.json({ limit: '1mb' }));

// ── Health check (no tenant needed) ──────────────
app.get('/healthz', (req, res) => res.json({ ok: true, ts: new Date() }));

// ── Store registration (BEFORE tenant middleware) ─
// Because the store doesn't exist yet at signup time
app.use('/stores', storeRoutes);

// ── Tenant middleware — runs on ALL routes below ──
// Every req.tenant is guaranteed from here on
app.use(tenantMiddleware);

// ── Tenant-scoped routes ──────────────────────────
app.use('/auth',     authRoutes);
app.use('/products', productRoutes);

// ── 404 handler ───────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// ── Global error handler ──────────────────────────
app.use((err, req, res, next) => {
  console.error('[error]', err.message);
  res.status(500).json({ error: 'Internal server error' });
});

// Bind to localhost only — Nginx is the public gateway
app.listen(PORT, '127.0.0.1', () => {
  console.log(`[app] listening on port ${PORT}`);
});

module.exports = app;
