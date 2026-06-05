const router = require('express').Router();
const db     = require('../db');
const auth   = require('../middleware/auth');

// GET /products — list all products for this store (public)
router.get('/', async (req, res) => {
  try {
    const { rows } = await db.query(
      `SELECT id, name, description, price_cents, stock, active
       FROM products
       WHERE tenant_id = $1 AND active = true
       ORDER BY created_at DESC`,
      [req.tenant.id]
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Could not fetch products' });
  }
});

// GET /products/:id — single product
router.get('/:id', async (req, res) => {
  try {
    const { rows } = await db.query(
      `SELECT * FROM products WHERE id = $1 AND tenant_id = $2`,
      [req.params.id, req.tenant.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Product not found' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Could not fetch product' });
  }
});

// POST /products — create (requires auth)
router.post('/', auth, async (req, res) => {
  const { name, description, price_cents, stock } = req.body;
  if (!name || price_cents == null) {
    return res.status(400).json({ error: 'name and price_cents are required' });
  }
  try {
    const { rows } = await db.query(
      `INSERT INTO products (tenant_id, name, description, price_cents, stock)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [req.tenant.id, name, description || null, price_cents, stock || 0]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Could not create product' });
  }
});

// PATCH /products/:id — update (requires auth)
router.patch('/:id', auth, async (req, res) => {
  const { name, description, price_cents, stock, active } = req.body;
  try {
    const { rows } = await db.query(
      `UPDATE products SET
         name        = COALESCE($3, name),
         description = COALESCE($4, description),
         price_cents = COALESCE($5, price_cents),
         stock       = COALESCE($6, stock),
         active      = COALESCE($7, active)
       WHERE id = $1 AND tenant_id = $2
       RETURNING *`,
      [req.params.id, req.tenant.id, name, description, price_cents, stock, active]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Product not found' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Could not update product' });
  }
});

// DELETE /products/:id (requires auth)
router.delete('/:id', auth, async (req, res) => {
  try {
    const { rowCount } = await db.query(
      `DELETE FROM products WHERE id = $1 AND tenant_id = $2`,
      [req.params.id, req.tenant.id]
    );
    if (!rowCount) return res.status(404).json({ error: 'Product not found' });
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: 'Could not delete product' });
  }
});

module.exports = router;
