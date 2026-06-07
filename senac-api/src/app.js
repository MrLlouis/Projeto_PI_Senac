require('dotenv').config();

const express      = require('express');
const helmet       = require('helmet');
const cors         = require('cors');
const compression  = require('compression');
const rateLimit    = require('express-rate-limit');
const morgan       = require('morgan');
const path         = require('path');

const logger = require('./utils/logger');
const { error: apiError } = require('./utils/response');

// ─── Rotas ────────────────────────────────────────────────────────
const authRoutes    = require('./routes/auth');
const usuariosRoutes = require('./routes/usuarios');
const certRoutes    = require('./routes/certificados');
const miscRoutes    = require('./routes/misc');
const mobileRoutes  = require('./routes/mobile');

const app = express();
app.set('trust proxy', 1);

// Log simples para diagnosticar Expo/mobile e hospedagem.
app.use((req, _res, next) => {
  if (req.path.startsWith('/api/mobile') || req.path.startsWith('/mobile') || req.path === '/health') {
    logger.info(`[REQ] ${req.method} ${req.originalUrl} origin=${req.headers.origin || '-'} ip=${req.ip}`);
  }
  next();
});

// ─── Liberação explícita para mobile/Expo antes de qualquer middleware ─────
// Em React Native, quando CORS, firewall ou preflight falham, o Axios costuma
// mostrar apenas "Network Error". Estes headers deixam a API permissiva em dev.
app.use((req, res, next) => {
  if ((process.env.NODE_ENV || 'development') !== 'production') {
    res.header('Access-Control-Allow-Origin', req.headers.origin || '*');
    res.header('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type,Authorization,Accept,X-Requested-With');
    res.header('Access-Control-Allow-Credentials', 'true');
  }

  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }

  next();
});

// ─── Segurança ────────────────────────────────────────────────────
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' }, // permite servir uploads
}));

const allowedOrigins = (process.env.ALLOWED_ORIGINS || '*')
  .split(',')
  .map(o => o.trim())
  .filter(Boolean);

const isDev = (process.env.NODE_ENV || 'development') !== 'production';

const corsOptions = {
  origin: (origin, cb) => {
    // App mobile/React Native geralmente envia request sem Origin.
    if (!origin) return cb(null, true);

    // Em desenvolvimento, libera localhost, Expo, Capacitor, Ionic e IPs da rede local.
    // Isso evita "Network Error" por CORS quando o app abre pelo celular/Expo.
    if (isDev) {
      if (/^https?:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d+)?$/.test(origin)) return cb(null, true);
      if (/^(capacitor|ionic):\/\/localhost$/.test(origin)) return cb(null, true);
      if (/^https?:\/\/(10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+)(:\d+)?$/.test(origin)) return cb(null, true);
      if (allowedOrigins.includes('*')) return cb(null, true);
    }

    if (allowedOrigins.includes('*') || allowedOrigins.includes(origin)) return cb(null, true);

    // Não derruba a conexão em desenvolvimento; apenas registra e permite.
    // No mobile, bloquear aqui aparece como "Network Error" no Axios.
    if (isDev) {
      logger.warn(`CORS: origem não cadastrada liberada em dev → ${origin}`);
      return cb(null, true);
    }

    return cb(new Error(`CORS: origem não permitida → ${origin}`));
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Accept', 'X-Requested-With'],
  exposedHeaders: ['Content-Disposition'],
  credentials: true,
  optionsSuccessStatus: 204,
};

app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

// ─── Rate limiting ────────────────────────────────────────────────
const globalLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  max:      parseInt(process.env.RATE_LIMIT_MAX)        || 100,
  standardHeaders: true,
  legacyHeaders:   false,
  message: { sucesso: false, erro: 'Muitas requisições. Tente novamente em breve.' },
  skip: (req) => req.method === 'OPTIONS' || req.path.startsWith('/mobile/ping') || req.path.startsWith('/mobile/health') || req.path.startsWith('/api/mobile/ping') || req.path.startsWith('/api/mobile/health'),
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 min
  max: 15,
  message: { sucesso: false, erro: 'Muitas tentativas de autenticação. Aguarde 15 minutos.' },
});

app.use('/api', globalLimiter);
app.use('/api/auth/login',    authLimiter);
app.use('/api/auth/register', authLimiter);

// ─── Parsing e compressão ─────────────────────────────────────────
app.use(compression());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ─── Logging HTTP ─────────────────────────────────────────────────
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('combined', {
    stream: { write: (msg) => logger.info(msg.trim()) },
  }));
}

// ─── Arquivos estáticos (uploads) ─────────────────────────────────
const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';
app.use('/uploads', express.static(path.resolve(UPLOAD_DIR)));

// ─── Frontend estático (opcional) ─────────────────────────────────
// Se existir a pasta 'public/frontend', serve o front junto com a API.
// Para usar: coloque o projeto frontend em <raiz>/public/frontend/
// e acesse http://localhost:3000/
const fs = require('fs');
const FRONTEND_DIRS = [
  path.resolve(__dirname, '../../senac-frontend'),
  path.resolve(__dirname, '../public/frontend'),
];
const FRONTEND_DIR = FRONTEND_DIRS.find(dir => fs.existsSync(dir));
if (FRONTEND_DIR) {
  app.use(express.static(FRONTEND_DIR, { extensions: ['html'] }));
  logger.info(`📂  Frontend servido de: ${FRONTEND_DIR}`);
}

// ─── Health check ─────────────────────────────────────────────────
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    version: process.env.npm_package_version || '1.0.0',
    env: process.env.NODE_ENV,
  });
});


app.get('/api/health', (_req, res) => {
  res.json({ sucesso: true, status: 'ok', modulo: 'api', timestamp: new Date().toISOString() });
});

app.get('/ping', (_req, res) => {
  res.json({ sucesso: true, status: 'online', rota: '/ping', timestamp: new Date().toISOString() });
});

app.get('/api/ping', (_req, res) => {
  res.json({ sucesso: true, status: 'online', rota: '/api/ping', timestamp: new Date().toISOString() });
});

app.get('/api/db-status', async (_req, res) => {
  try {
    const { checkDatabase } = require('./config/database');
    const db = await checkDatabase();
    res.json({ sucesso: true, banco: 'online', db });
  } catch (err) {
    res.status(503).json({ sucesso: false, banco: 'offline', erro: err.message });
  }
});

app.get('/api/mobile/ping', (req, res) => {
  const proto = req.protocol;
  const host = req.get('host');
  res.json({
    sucesso: true,
    status: 'online',
    mensagem: 'Backend acessível pelo mobile',
    apiBaseUrl: `${proto}://${host}/api/mobile`,
    uploadBaseUrl: `${proto}://${host}/uploads`,
    recebidoDe: req.ip,
    timestamp: new Date().toISOString(),
  });
});


// Atalhos sem /api para facilitar teste no navegador do celular.
app.get('/mobile/ping', (req, res) => {
  const proto = req.protocol;
  const host = req.get('host');
  res.json({
    sucesso: true,
    status: 'online',
    mensagem: 'Backend acessível pelo mobile',
    apiBaseUrl: `${proto}://${host}/api/mobile`,
    uploadBaseUrl: `${proto}://${host}/uploads`,
    recebidoDe: req.ip,
    timestamp: new Date().toISOString(),
  });
});

app.get('/mobile/health', (_req, res) => {
  res.json({ sucesso: true, status: 'ok', modulo: 'mobile' });
});

app.get('/api/mobile/config', (req, res) => {
  const proto = req.protocol;
  const host = req.get('host');
  res.json({
    sucesso: true,
    apiBaseUrl: `${proto}://${host}/api/mobile`,
    uploadBaseUrl: `${proto}://${host}/uploads`,
    endpoints: {
      health: '/api/mobile/health',
      login: '/api/mobile/login',
      register: '/api/mobile/register',
      cursos: '/api/mobile/cursos',
      uploadCertificado: '/api/mobile/certificados/upload',
      historico: '/api/mobile/historico-certificados',
      horas: '/api/mobile/horas',
      resumoHoras: '/api/mobile/resumo-horas'
    }
  });
});


// ─── Diagnóstico direto para Expo/mobile ────────────────────────────────
// Use no navegador do celular: http://IP_DO_PC:3000/api/mobile/conexao
app.get(['/api/mobile/conexao', '/api/mobile/diagnostico', '/api/conexao', '/conexao'], async (req, res) => {
  const proto = req.protocol;
  const host = req.get('host');
  const result = {
    sucesso: true,
    backend: 'online',
    expo: 'conectado_ao_backend',
    apiBaseUrlCorretaNoExpo: `${proto}://${host}`,
    apiMobile: `${proto}://${host}/api/mobile`,
    ping: `${proto}://${host}/api/mobile/ping`,
    uploads: `${proto}://${host}/uploads`,
    banco: 'desconhecido',
    erroBanco: null,
    cursosCadastrados: null,
    timestamp: new Date().toISOString(),
  };

  try {
    const { query } = require('./config/database');
    const db = await query('SELECT NOW() AS agora');
    const cursos = await query('SELECT COUNT(*)::INT AS total FROM cursos');
    result.banco = 'online';
    result.agoraBanco = db.rows[0]?.agora;
    result.cursosCadastrados = cursos.rows[0]?.total ?? 0;
  } catch (err) {
    result.banco = 'offline';
    result.erroBanco = err.message;
  }

  res.json(result);
});

// ─── Rotas da API ─────────────────────────────────────────────────
// Compatibilidade importante para Expo/mobile:
// O app mobile atual normaliza EXPO_PUBLIC_API_URL adicionando /api automaticamente.
// Se o .env for preenchido como http://IP:3000/api/mobile, ele acaba chamando
// http://IP:3000/api/mobile/api/..., então registramos aliases seguros abaixo.
app.use('/api/mobile',                  mobileRoutes);
app.use('/api/mobile/api',              mobileRoutes);
app.use('/api/mobile/api/mobile',       mobileRoutes);
app.use('/api/mobile/mobile',           mobileRoutes);
app.use('/api/mobile/api/mobile/api',   mobileRoutes);

// Aliases para as tentativas de fallback do app mobile quando a baseURL é /api.
app.use('/api/aluno',                   mobileRoutes);
app.use('/api/alunos/me',               mobileRoutes);
app.use('/api/mobile/aluno',            mobileRoutes);
app.use('/api/mobile/alunos/me',        mobileRoutes);

// Aliases sem /api para testes diretos no navegador do celular.
app.use('/mobile',                      mobileRoutes);

app.use('/api/auth',               authRoutes);
app.use('/api/usuarios',           usuariosRoutes);
app.use('/api/certificados',       certRoutes);
app.use('/api',                    miscRoutes); // dashboard, historico, cursos, etc.

// ─── Fallback para páginas do frontend ─────────────────────────────
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/uploads') || !FRONTEND_DIR) return next();

  const requestedPath = req.path === '/' ? '/index.html' : req.path;
  const htmlPath = path.join(FRONTEND_DIR, requestedPath);

  if (htmlPath.startsWith(FRONTEND_DIR) && fs.existsSync(htmlPath) && fs.statSync(htmlPath).isFile()) {
    return res.sendFile(htmlPath);
  }

  return res.sendFile(path.join(FRONTEND_DIR, 'index.html'));
});

// ─── 404 ──────────────────────────────────────────────────────────
app.use((_req, res) => {
  apiError(res, 'Endpoint não encontrado', 404);
});

// ─── Error handler global ─────────────────────────────────────────
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  logger.error('Erro não tratado', { message: err.message, stack: err.stack });
  apiError(res, process.env.NODE_ENV === 'production'
    ? 'Erro interno do servidor'
    : err.message, 500);
});

module.exports = app;
