const router  = require('express').Router();
const bcrypt  = require('bcryptjs');
const jwt     = require('jsonwebtoken');
const db      = require('../db');

// POST /auth/register
// Body: { email, password }
router.post('/register', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'email and password are required' });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: 'Password must be 8+ characters' });
  }

  try {
    const hash = await bcrypt.hash(password, 12);

    const { rows } = await db.query(
      `INSERT INTO users (tenant_id, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, email, role, created_at`,
      [req.tenant.id, email.toLowerCase().trim(), hash]
    );

    res.status(201).json({ user: rows[0] });

  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Email already registered in this store' });
    }
    console.error('[auth] register error:', err.message);
    res.status(500).json({ error: 'Registration failed' });
  }
});

// POST /auth/login
// Body: { email, password }
router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'email and password are required' });
  }

  try {
    const { rows } = await db.query(
      `SELECT id, password_hash, role, email
       FROM users
       WHERE tenant_id = $1 AND email = $2
       LIMIT 1`,
      [req.tenant.id, email.toLowerCase().trim()]
    );

    const user = rows[0];
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    // Sign JWT — token is scoped to this tenant
    const token = jwt.sign(
      {
        userId:   user.id,
        tenantId: req.tenant.id,  // ← locked to this store
        role:     user.role,
        email:    user.email,
      },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      token,
      user: { id: user.id, email: user.email, role: user.role }
    });

  } catch (err) {
    console.error('[auth] login error:', err.message);
    res.status(500).json({ error: 'Login failed' });
  }
});

// GET /auth/me — get current user info
const authMw = require('../middleware/auth');
router.get('/me', authMw, (req, res) => {
  res.json({ user: req.user, store: req.tenant.subdomain });
});

module.exports = router;
