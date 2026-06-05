const router = require('express').Router();
const db     = require('../db');

// Subdomains that are not allowed
const RESERVED = [
  'www','api','admin','mail','static','cdn','app',
  'dashboard','login','signup','blog','help','support'
];

// Only lowercase letters, numbers, hyphens. 3-63 chars.
const SUBDOMAIN_REGEX = /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/;

// POST /stores/register
// Body: { subdomain: "unlife" }
// Called from public signup page — NO tenant middleware needed here
router.post('/register', async (req, res) => {
  const { subdomain } = req.body;

  if (!subdomain) {
    return res.status(400).json({ error: 'subdomain is required' });
  }

  const slug = subdomain.toLowerCase().trim();

  if (RESERVED.includes(slug)) {
    return res.status(400).json({ error: 'That name is reserved' });
  }

  if (!SUBDOMAIN_REGEX.test(slug)) {
    return res.status(400).json({
      error: 'Name must be 3-63 chars: lowercase letters, numbers, hyphens only'
    });
  }

  try {
    const { rows } = await db.query(
      `INSERT INTO tenants (subdomain)
       VALUES ($1)
       RETURNING id, subdomain, plan, status, created_at`,
      [slug]
    );

    const BASE = process.env.BASE_DOMAIN;
    res.status(201).json({
      tenant:  rows[0],
      store_url: `https://${slug}.${BASE}`
    });

  } catch (err) {
    if (err.code === '23505') { // unique constraint violation
      return res.status(409).json({ error: 'That subdomain is already taken' });
    }
    console.error('[stores] register error:', err.message);
    res.status(500).json({ error: 'Could not create store' });
  }
});

// GET /stores/check/:subdomain — check availability
router.get('/check/:subdomain', async (req, res) => {
  const slug = req.params.subdomain.toLowerCase().trim();
  const { rows } = await db.query(
    'SELECT id FROM tenants WHERE subdomain = $1', [slug]
  );
  res.json({
    subdomain: slug,
    available: rows.length === 0 && !RESERVED.includes(slug)
  });
});

module.exports = router;
