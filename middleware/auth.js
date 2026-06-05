const jwt = require('jsonwebtoken');

module.exports = function authMiddleware(req, res, next) {
  const header = req.headers.authorization || '';
  const token  = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: 'No token — please log in' });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);

    // CRITICAL: token must belong to THIS tenant
    // Prevents a token from store A working on store B
    if (payload.tenantId !== req.tenant.id) {
      return res.status(403).json({ error: 'Token not valid for this store' });
    }

    // Attach user to request
    req.user = payload; // { userId, tenantId, role, email }
    next();

  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
};
