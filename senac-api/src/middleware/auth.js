const { verifyAccessToken } = require('../utils/jwt');
const { unauthorized, forbidden } = require('../utils/response');
const logger = require('../utils/logger');

/**
 * Verifica se o usuário está autenticado via Bearer token
 */
function authenticate(req, res, next) {
  const authHeader = req.headers['authorization'];

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return unauthorized(res, 'Token de acesso não fornecido');
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = verifyAccessToken(token);
    req.user = decoded; // { id, email, role, nome }
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return unauthorized(res, 'Token expirado');
    }
    logger.warn('Token inválido', { error: err.message });
    return unauthorized(res, 'Token inválido');
  }
}

/**
 * Verifica se o usuário possui um dos roles permitidos
 * @param {...string} roles - roles permitidos
 */
function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) return unauthorized(res);
    if (!roles.includes(req.user.role)) {
      return forbidden(res, `Acesso restrito a: ${roles.join(', ')}`);
    }
    next();
  };
}

/**
 * Permite que o próprio usuário acesse, ou um admin/super_admin
 */
function selfOrAdmin(req, res, next) {
  const targetId = parseInt(req.params.id);
  if (req.user.id === targetId ||
      req.user.role === 'coordenador' ||
      req.user.role === 'admin' ||
      req.user.role === 'super_admin') {
    return next();
  }
  return forbidden(res);
}

module.exports = { authenticate, authorize, selfOrAdmin };
