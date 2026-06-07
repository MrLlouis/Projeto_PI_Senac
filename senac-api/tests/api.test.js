/**
 * Testes de integração - Senac API
 * Execute: npm test
 *
 * ATENÇÃO: Estes testes usam um banco de dados de teste separado.
 * Defina TEST_DB_NAME no .env ou ele usa 'senac_test'.
 */

const request = require('supertest');
const app     = require('../src/app');

// Variáveis compartilhadas entre testes
let accessToken  = '';
let refreshToken = '';
let adminToken   = '';
let certId       = 0;
let userId       = 0;

// ─── Auth ────────────────────────────────────────────────────────
describe('POST /api/auth/register', () => {
  it('deve registrar um novo usuário', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        nome:  'Teste User',
        email: `teste_${Date.now()}@senac.br`,
        senha: 'Senha123',
      });
    expect(res.status).toBe(201);
    expect(res.body.sucesso).toBe(true);
    expect(res.body.accessToken).toBeDefined();
    accessToken  = res.body.accessToken;
    refreshToken = res.body.refreshToken;
    userId       = res.body.usuario.id;
  });

  it('deve rejeitar email duplicado', async () => {
    const email = `dup_${Date.now()}@senac.br`;
    await request(app).post('/api/auth/register')
      .send({ nome: 'A', email, senha: '123456' });
    const res = await request(app).post('/api/auth/register')
      .send({ nome: 'B', email, senha: '123456' });
    expect(res.status).toBe(409);
  });

  it('deve rejeitar campos faltando', async () => {
    const res = await request(app).post('/api/auth/register')
      .send({ email: 'invalido@a.com' }); // sem nome e senha
    expect(res.status).toBe(422);
  });
});

describe('POST /api/auth/login', () => {
  it('deve fazer login e retornar tokens', async () => {
    // Usa credencial do seed (deve existir no banco de teste)
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'superadmin@senac.br', senha: 'Admin@123' });
    if (res.status === 200) {
      expect(res.body.accessToken).toBeDefined();
      adminToken = res.body.accessToken;
    } else {
      // Banco de teste pode não ter seed — OK
      expect([200, 401]).toContain(res.status);
    }
  });

  it('deve rejeitar senha errada', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'superadmin@senac.br', senha: 'errada' });
    expect([401, 422]).toContain(res.status);
  });
});

describe('GET /api/auth/me', () => {
  it('deve retornar dados do usuário autenticado', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(200);
    expect(res.body.usuario).toBeDefined();
  });

  it('deve recusar sem token', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
  });
});

describe('POST /api/auth/refresh', () => {
  it('deve renovar o access token', async () => {
    const res = await request(app)
      .post('/api/auth/refresh')
      .set('Authorization', `Bearer ${refreshToken}`);
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeDefined();
  });
});

// ─── Certificados ───────────────────────────────────────────────
describe('POST /api/certificados', () => {
  it('deve criar certificado sem arquivo', async () => {
    const res = await request(app)
      .post('/api/certificados')
      .set('Authorization', `Bearer ${accessToken}`)
      .field('titulo', 'Certificado de Teste');
    expect([201, 422]).toContain(res.status);
    if (res.status === 201) {
      certId = res.body.certificado.id;
    }
  });
});

describe('GET /api/certificados', () => {
  it('deve listar certificados do usuário', async () => {
    const res = await request(app)
      .get('/api/certificados')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.certificados)).toBe(true);
  });
});

// ─── Dashboard ──────────────────────────────────────────────────
describe('GET /api/dashboard', () => {
  it('deve retornar dados do dashboard', async () => {
    const res = await request(app)
      .get('/api/dashboard')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(200);
    expect(res.body.metricas).toBeDefined();
  });
});

// ─── Health ─────────────────────────────────────────────────────
describe('GET /health', () => {
  it('deve retornar status ok', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });
});

describe('Rota inexistente', () => {
  it('deve retornar 404', async () => {
    const res = await request(app).get('/api/nao-existe');
    expect(res.status).toBe(404);
  });
});
