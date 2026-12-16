const jwt = require('jsonwebtoken');

// Token de sessão: userId + versão da sessão (tv). Ver authMiddleware.
function signSession(user) {
  return jwt.sign(
    { userId: user.id, tv: user.tokenVersion ?? 0 },
    process.env.JWT_SECRET,
    { expiresIn: '7d', algorithm: 'HS256' }
  );
}

module.exports = { signSession };
