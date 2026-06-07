require('dotenv').config();
const bcrypt = require('bcryptjs');
const { pool } = require('./database');

async function seed() {
  const client = await pool.connect();
  try {
    console.log('🌱  Populando banco com dados iniciais...');

    await client.query('BEGIN');

    // Super Admin
    const senhaHash = await bcrypt.hash('Admin@123', 12);
    const { rows: [superAdmin] } = await client.query(`
      INSERT INTO usuarios (nome, email, senha_hash, role, ativo)
      VALUES ($1, $2, $3, 'super_admin', TRUE)
      ON CONFLICT (email) DO UPDATE SET updated_at = NOW()
      RETURNING id
    `, ['Super Admin Senac', 'superadmin@senac.br', senhaHash]);

    // Admin
    const { rows: [admin] } = await client.query(`
      INSERT INTO usuarios (nome, email, senha_hash, role, ativo)
      VALUES ($1, $2, $3, 'admin', TRUE)
      ON CONFLICT (email) DO UPDATE SET updated_at = NOW()
      RETURNING id
    `, ['Admin Senac', 'admin@senac.br', senhaHash]);

    // Coordenador — responsável por validar certificados
    const { rows: [coordenador] } = await client.query(`
      INSERT INTO usuarios (nome, email, senha_hash, role, ativo)
      VALUES ($1, $2, $3, 'coordenador', TRUE)
      ON CONFLICT (email) DO UPDATE SET updated_at = NOW()
      RETURNING id
    `, ['Coordenador Senac', 'coordenador@senac.com.br', senhaHash]);

    // Alunos de exemplo
    const senhaAluno = await bcrypt.hash('Aluno@123', 12);
    const alunos = [
      ['João Silva',   'joao.silva@email.com'],
      ['Maria Santos', 'maria.santos@email.com'],
      ['Pedro Costa',  'pedro.costa@email.com'],
    ];
    const alunoIds = [];
    for (const [nome, email] of alunos) {
      const { rows: [a] } = await client.query(`
        INSERT INTO usuarios (nome, email, senha_hash, role, ativo)
        VALUES ($1, $2, $3, 'aluno', TRUE)
        ON CONFLICT (email) DO UPDATE SET updated_at = NOW()
        RETURNING id
      `, [nome, email, senhaAluno]);
      alunoIds.push(a.id);
    }

    // Cursos
    const cursos = [
      ['TI-001', 'Desenvolvimento Web',       160, 'Tecnologia'],
      ['TI-002', 'Banco de Dados',            80,  'Tecnologia'],
      ['ADM-001','Administração de Empresas', 200, 'Administração'],
      ['MKT-001','Marketing Digital',         120, 'Marketing'],
    ];
    const cursoIds = [];
    for (const [codigo, nome, ch, cat] of cursos) {
      const { rows: [c] } = await client.query(`
        INSERT INTO cursos (codigo, nome, carga_horaria, categoria)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (codigo) DO UPDATE SET updated_at = NOW()
        RETURNING id
      `, [codigo, nome, ch, cat]);
      cursoIds.push(c.id);
    }

    // Matrículas
    for (let i = 0; i < alunoIds.length; i++) {
      await client.query(`
        INSERT INTO matriculas (usuario_id, curso_id, status, data_inicio)
        VALUES ($1, $2, 'ativa', CURRENT_DATE)
        ON CONFLICT (usuario_id, curso_id) DO NOTHING
      `, [alunoIds[i], cursoIds[i % cursoIds.length]]);
    }

    // Certificado de exemplo (aceito)
    await client.query(`
      INSERT INTO certificados
        (usuario_id, titulo, status, avaliado_por, avaliado_em,
         codigo_verificacao, data_emissao)
      VALUES ($1, $2, 'aceito', $3, NOW(), $4, CURRENT_DATE)
      ON CONFLICT (codigo_verificacao) DO NOTHING
    `, [alunoIds[0], 'Certificado Desenvolvimento Web', admin.id, 'SENAC-2026-001']);

    // Certificado pendente
    await client.query(`
      INSERT INTO certificados (usuario_id, titulo, status)
      VALUES ($1, $2, 'pendente')
      ON CONFLICT DO NOTHING
    `, [alunoIds[1], 'Certificado Banco de Dados']);

    await client.query('COMMIT');
    console.log('✅  Seed concluído!');
    console.log('');
    console.log('  👤  Super Admin  → superadmin@senac.br  / Admin@123');
    console.log('  👤  Admin        → admin@senac.br        / Admin@123');
    console.log('  👤  Coordenador  → coordenador@senac.com.br / Admin@123');
    console.log('  👤  Aluno        → joao.silva@email.com  / Aluno@123');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('❌  Erro no seed:', err.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

seed();
