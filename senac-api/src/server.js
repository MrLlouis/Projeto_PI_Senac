require('dotenv').config();

const fs = require('fs');
const os = require('os');
const path = require('path');
const cors = require('cors');
const app = require('./app');
const { pool } = require('./config/database');
const logger = require('./utils/logger');

const PORT = parseInt(process.env.PORT || process.env.API_PORT || '3000', 10);
// Em hospedagem online e no Expo/celular, precisa escutar em 0.0.0.0.
const HOST = process.env.HOST || '0.0.0.0';
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || './uploads');

// ─── CORS explícito para Expo/mobile ──────────────────────────────
// Mantido também no server.js porque o Expo precisa acessar a API fora do navegador.
// Deve ficar antes de o servidor começar a escutar.
app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Accept', 'X-Requested-With']
}));

app.options('*', cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Accept', 'X-Requested-With']
}));

function getLocalNetworkUrls(port) {
  const urls = [];
  const interfaces = os.networkInterfaces();

  Object.values(interfaces).forEach((items = []) => {
    items.forEach((item) => {
      if (item.family === 'IPv4' && !item.internal) {
        urls.push(`http://${item.address}:${port}`);
      }
    });
  });

  return urls;
}

async function ensureRuntimeFolders() {
  if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    logger.info(`📁  Pasta de uploads criada: ${UPLOAD_DIR}`);
  }
}

async function testDatabaseConnection() {
  const client = await pool.connect();
  try {
    await client.query('SELECT 1');
    logger.info('✅  Conexão com PostgreSQL estabelecida');
  } finally {
    client.release();
  }
}

async function startServer() {
  await ensureRuntimeFolders();

  try {
    await testDatabaseConnection();
  } catch (err) {
    // Não derruba o servidor por falha no banco.
    // Assim o mobile ainda consegue testar /api/mobile/ping e o erro real fica visível no console.
    logger.error('⚠️  PostgreSQL não conectado. A API vai iniciar para teste de rede, mas rotas com banco podem falhar.', { error: err.message });
    logger.error('    Verifique DB_HOST, DB_PORT, DB_NAME, DB_USER e DB_PASSWORD no .env');
  }

  const server = app.listen(PORT, HOST, () => {
    logger.info(`🚀  Servidor rodando em http://0.0.0.0:${PORT}`);
    logger.info(`💻  Local: http://localhost:${PORT}`);
    logger.info(`📱  API mobile disponível em http://SEU-IP-LOCAL:${PORT}/api/mobile`);
    logger.info(`📱  Teste mobile: http://SEU-IP-LOCAL:${PORT}/api/mobile/ping`);
    logger.info(`📋  Health geral: http://localhost:${PORT}/health`);
    logger.info(`📎  Uploads públicos: http://localhost:${PORT}/uploads`);

    const networkUrls = getLocalNetworkUrls(PORT);
    if (networkUrls.length) {
      logger.info('🌐  URLs detectadas para o celular/Expo. Copie uma no app mobile como API_BASE_URL:');
      networkUrls.forEach((url) => {
        logger.info(`    API: ${url}/api/mobile`);
        logger.info(`    Teste: ${url}/api/mobile/ping`);
      });
    }

    logger.info(`🌍  Ambiente: ${process.env.NODE_ENV || 'development'}`);
  });

  server.on('error', (err) => {
    logger.error('❌ Erro ao iniciar servidor', { error: err.message, code: err.code, port: PORT, host: HOST });
    process.exit(1);
  });

  const shutdown = async (signal) => {
    logger.info(`${signal} recebido. Encerrando servidor...`);
    server.close(async () => {
      try {
        await pool.end();
        logger.info('Servidor encerrado. Pool fechado.');
        process.exit(0);
      } catch (err) {
        logger.error('Erro ao fechar pool do banco', { error: err.message });
        process.exit(1);
      }
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer();
