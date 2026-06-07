const bcrypt = require('bcryptjs');
const { query } = require('../config/database');
const {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  getRefreshTokenTTLSeconds,
} = require('../utils/jwt');

const BCRYPT_ROUNDS = 12;

/**
 * Faz login do usuário, retorna accessToken + refreshToken
 */
async function login(email, senha, ipAddress, userAgent) {
  // Busca usuário ativo
  const { rows } = await query(
    `SELECT id, uuid, nome, email, senha_hash, role, ativo
     FROM usuarios WHERE email = $1 LIMIT 1`,
    [email]
  );

  const user = rows[0];
  if (!user) throw Object.assign(new Error('Credenciais inválidas'), { status: 401 });
  if (!user.ativo) throw Object.assign(new Error('Conta desativada'), { status: 403 });

  const senhaValida = await bcrypt.compare(senha, user.senha_hash);
  if (!senhaValida) throw Object.assign(new Error('Credenciais inválidas'), { status: 401 });

  const payload = { id: user.id, uuid: user.uuid, email: user.email,
                    nome: user.nome, role: user.role };

  const accessToken  = generateAccessToken(payload);
  const refreshToken = generateRefreshToken({ id: user.id, uuid: user.uuid });

  // Persiste refresh token
  const ttl = getRefreshTokenTTLSeconds();
  await query(
    `INSERT INTO refresh_tokens (token, usuario_id, expires_at, ip_address, user_agent)
     VALUES ($1, $2, NOW() + $3 * INTERVAL '1 second', $4, $5)`,
    [refreshToken, user.id, ttl, ipAddress, userAgent]
  );

  // Registra no histórico
  await query(
    `INSERT INTO historico_atividades (usuario_id, tipo, descricao, ip_address)
     VALUES ($1, 'login', 'Login realizado', $2)`,
    [user.id, ipAddress]
  );

  return { accessToken, refreshToken, usuario: payload };
}

/**
 * Registra novo usuário
 */
async function register(nome, email, senha) {
  // Verifica duplicidade
  const { rows: existing } = await query(
    'SELECT id FROM usuarios WHERE email = $1', [email]
  );
  if (existing.length) {
    throw Object.assign(new Error('Email já cadastrado'), { status: 409 });
  }

  const senhaHash = await bcrypt.hash(senha, BCRYPT_ROUNDS);
  const { rows } = await query(
    `INSERT INTO usuarios (nome, email, senha_hash, role)
     VALUES ($1, $2, $3, 'aluno') RETURNING id, uuid, nome, email, role`,
    [nome, email, senhaHash]
  );

  const user = rows[0];
  const payload = { id: user.id, uuid: user.uuid, email: user.email,
                    nome: user.nome, role: user.role };

  const accessToken  = generateAccessToken(payload);
  const refreshToken = generateRefreshToken({ id: user.id, uuid: user.uuid });

  const ttl = getRefreshTokenTTLSeconds();
  await query(
    `INSERT INTO refresh_tokens (token, usuario_id, expires_at)
     VALUES ($1, $2, NOW() + $3 * INTERVAL '1 second')`,
    [refreshToken, user.id, ttl]
  );

  return { accessToken, refreshToken, usuario: payload };
}

/**
 * Renova o access token usando um refresh token válido
 */
async function refreshTokens(token) {
  // Verifica JWT
  let decoded;
  try {
    decoded = verifyRefreshToken(token);
  } catch {
    throw Object.assign(new Error('Refresh token inválido'), { status: 401 });
  }

  // Verifica no banco (não revogado, não expirado)
  const { rows } = await query(
    `SELECT rt.id, u.id AS uid, u.uuid, u.nome, u.email, u.role, u.ativo
     FROM refresh_tokens rt
     JOIN usuarios u ON u.id = rt.usuario_id
     WHERE rt.token = $1 AND rt.revogado = FALSE AND rt.expires_at > NOW()`,
    [token]
  );

  if (!rows.length) {
    throw Object.assign(new Error('Refresh token expirado ou revogado'), { status: 401 });
  }

  const row = rows[0];
  if (!row.ativo) {
    throw Object.assign(new Error('Conta desativada'), { status: 403 });
  }

  // Rotaciona: revoga o antigo, emite novo par
  await query('UPDATE refresh_tokens SET revogado = TRUE WHERE token = $1', [token]);

  const payload = { id: row.uid, uuid: row.uuid, email: row.email,
                    nome: row.nome, role: row.role };

  const accessToken     = generateAccessToken(payload);
  const newRefreshToken = generateRefreshToken({ id: row.uid, uuid: row.uuid });

  const ttl = getRefreshTokenTTLSeconds();
  await query(
    `INSERT INTO refresh_tokens (token, usuario_id, expires_at)
     VALUES ($1, $2, NOW() + $3 * INTERVAL '1 second')`,
    [newRefreshToken, row.uid, ttl]
  );

  return { accessToken, refreshToken: newRefreshToken };
}

/**
 * Faz logout: revoga o refresh token do usuário
 */
async function logout(usuarioId) {
  await query(
    `UPDATE refresh_tokens SET revogado = TRUE
     WHERE usuario_id = $1 AND revogado = FALSE`,
    [usuarioId]
  );

  await query(
    `INSERT INTO historico_atividades (usuario_id, tipo, descricao)
     VALUES ($1, 'logout', 'Logout realizado')`,
    [usuarioId]
  );
}

module.exports = { login, register, refreshTokens, logout };
