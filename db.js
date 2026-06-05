require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({
  host:                    process.env.DB_HOST,
  port:                    parseInt(process.env.DB_PORT) || 5432,
  database:                process.env.DB_NAME,
  user:                    process.env.DB_USER,
  password:                process.env.DB_PASSWORD,
  max:                     20,           // max simultaneous DB connections
  idleTimeoutMillis:       30000,       // close idle connections after 30s
  connectionTimeoutMillis: 2000,        // fail fast if DB is unreachable
});

// Log unexpected pool errors (don't crash the app)
pool.on('error', (err) => {
  console.error('[db] unexpected pool error:', err.message);
});

// Helper: run a query
// Usage: const { rows } = await db.query('SELECT ...', [params])
module.exports = pool;
