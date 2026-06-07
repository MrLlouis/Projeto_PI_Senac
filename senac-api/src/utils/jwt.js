const jwt = require('jsonwebtoken');

const ACCESS_SECRET  = process.env.JWT_SECRET         || 'dev_access_secret_change_me';
const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'dev_refresh_secret_change_me';
const ACCESS_EXP     = process.env.JWT_EXPIRES_IN     || '15m';
const REFRESH_EXP    = process.env.JWT_REFRESH_EXPIRES_IN || '10h';

/**
 * Gera um access token JWT
 */
function generateAccessToken(payload) {
  return jwt.sign(payload, ACCESS_SECRET, {
    expiresIn: ACCESS_EXP,
    issuer: 'senac-api',
  });
}

/**
 * Gera um refresh token JWT
 */
function generateRefreshToken(payload) {
  return jwt.sign(payload, REFRESH_SECRET, {
    expiresIn: REFRESH_EXP,
    issuer: 'senac-api',
  });
}

/**
 * Verifica e decodifica um access token
 */
function verifyAccessToken(token) {
  return jwt.verify(token, ACCESS_SECRET, { issuer: 'senac-api' });
}

/**
 * Verifica e decodifica um refresh token
 */
function verifyRefreshToken(token) {
  return jwt.verify(token, REFRESH_SECRET, { issuer: 'senac-api' });
}

/**
 * Retorna o número de segundos de expiração do refresh token
 */
function getRefreshTokenTTLSeconds() {
  // Parseia "10h" → 36000 segundos
  const str = REFRESH_EXP;
  const match = str.match(/^(\d+)([smhd])$/);
  if (!match) return 36000;
  const val = parseInt(match[1]);
  const unit = match[2];
  const map = { s: 1, m: 60, h: 3600, d: 86400 };
  return val * (map[unit] || 1);
}

module.exports = {
  generateAccessToken,
  generateRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  getRefreshTokenTTLSeconds,
};
