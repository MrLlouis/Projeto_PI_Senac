const authService = require('../services/authService');
const { success, created, error, unauthorized } = require('../utils/response');
const logger = require('../utils/logger');

async function login(req, res) {
  try {
    const { email, senha } = req.body;
    const ip        = req.ip;
    const userAgent = req.headers['user-agent'];

    const result = await authService.login(email, senha, ip, userAgent);
    return success(res, result);
  } catch (err) {
    logger.warn('Tentativa de login falhou', { email: req.body?.email, error: err.message });
    return error(res, err.message, err.status || 401);
  }
}

async function register(req, res) {
  try {
    const { nome, email, senha } = req.body;
    const result = await authService.register(nome, email, senha);
    return created(res, result);
  } catch (err) {
    return error(res, err.message, err.status || 400);
  }
}

async function refresh(req, res) {
  try {
    const authHeader = req.headers['authorization'];
    if (!authHeader?.startsWith('Bearer ')) {
      return unauthorized(res, 'Refresh token não fornecido');
    }
    const token = authHeader.split(' ')[1];
    const result = await authService.refreshTokens(token);
    return success(res, result);
  } catch (err) {
    return unauthorized(res, err.message);
  }
}

async function logout(req, res) {
  try {
    await authService.logout(req.user.id);
    return success(res, { mensagem: 'Logout realizado com sucesso' });
  } catch (err) {
    logger.error('Erro no logout', { error: err.message });
    return success(res, { mensagem: 'Logout realizado' }); // nunca falha para o cliente
  }
}

async function me(req, res) {
  return success(res, { usuario: req.user });
}

module.exports = { login, register, refresh, logout, me };
