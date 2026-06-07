const { Pool } = require('pg');

function buildPoolConfig() {
  const common = {
    max: parseInt(process.env.DB_POOL_MAX || '20', 10),
    idleTimeoutMillis: parseInt(process.env.DB_IDLE_TIMEOUT_MS || '30000', 10),
    connectionTimeoutMillis: parseInt(process.env.DB_CONNECTION_TIMEOUT_MS || '10000', 10),
  };

  // Produção/online: Render, Railway, Neon, Supabase etc. normalmente usam DATABASE_URL.
  if (process.env.DATABASE_URL) {
    const sslMode = String(process.env.DB_SSL || process.env.PGSSLMODE || '').toLowerCase();
    const needsSsl = sslMode === 'true' || sslMode === 'require' || /render|railway|neon|supabase|amazonaws|azure|google/i.test(process.env.DATABASE_URL);

    return {
      connectionString: process.env.DATABASE_URL,
      ssl: needsSsl ? { rejectUnauthorized: false } : false,
      ...common,
    };
  }

  const sslMode = String(process.env.DB_SSL || '').toLowerCase();
  return {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    database: process.env.DB_NAME || 'senac_certificados',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
    ssl: sslMode === 'true' || sslMode === 'require' ? { rejectUnauthorized: false } : false,
    ...common,
  };
}

const pool = new Pool(buildPoolConfig());

pool.on('error', (err) => {
  console.error('Erro inesperado no pool do PostgreSQL:', err.message);
});

const query = (text, params) => pool.query(text, params);
const getClient = () => pool.connect();

async function checkDatabase() {
  const { rows } = await pool.query('SELECT NOW() AS agora');
  return rows[0];
}

module.exports = { query, getClient, pool, checkDatabase };
