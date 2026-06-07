const bcrypt = require('bcryptjs');
const { query, getClient } = require('../config/database');

const SAFE_SELECT = `
  u.id, u.uuid, u.nome, u.email, u.cpf, u.telefone, u.cep, u.endereco, u.numero,
  u.complemento, u.cidade, u.estado, u.nascimento, u.role, u.ativo,
  u.avatar_url, u.coordenador_curso_id, c.nome AS coordenador_curso_nome,
  mat.id AS matricula, mat.status AS matricula_status, mat.curso_id AS matricula_curso_id,
  curso_aluno.nome AS curso_nome, curso_aluno.codigo AS curso_codigo,
  u.created_at, u.updated_at
`;

/**
 * Lista usuários com paginação e filtro opcional.
 * Retorna também a turma vinculada ao coordenador, quando existir.
 */
async function listar({ page = 1, limit = 20, search = '', role = '' } = {}) {
  const offset = (page - 1) * limit;
  const params = [];
  const conds  = [];

  if (search) {
    params.push(`%${search}%`);
    conds.push(`(u.nome ILIKE $${params.length} OR u.email ILIKE $${params.length})`);
  }
  if (role) {
    params.push(role);
    conds.push(`u.role = $${params.length}`);
  }

  const where = conds.length ? 'WHERE ' + conds.join(' AND ') : '';

  const countQ = await query(`SELECT COUNT(*) FROM usuarios u ${where}`, params);
  const total  = parseInt(countQ.rows[0].count);

  params.push(limit, offset);
  const { rows } = await query(
    `SELECT ${SAFE_SELECT}
       FROM usuarios u
       LEFT JOIN cursos c ON c.id = u.coordenador_curso_id
       LEFT JOIN LATERAL (
         SELECT m.id, m.status, m.curso_id, m.created_at
         FROM matriculas m
         WHERE m.usuario_id = u.id
         ORDER BY CASE WHEN m.status = 'ativa' THEN 0 ELSE 1 END, m.created_at DESC
         LIMIT 1
       ) mat ON TRUE
       LEFT JOIN cursos curso_aluno ON curso_aluno.id = mat.curso_id
       ${where}
      ORDER BY u.created_at DESC
      LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return {
    usuarios: rows,
    paginacao: { total, page, limit, paginas: Math.ceil(total / limit) },
  };
}

/**
 * Busca um usuário por ID
 */
async function buscarPorId(id) {
  const { rows } = await query(
    `SELECT ${SAFE_SELECT}
       FROM usuarios u
       LEFT JOIN cursos c ON c.id = u.coordenador_curso_id
       LEFT JOIN LATERAL (
         SELECT m.id, m.status, m.curso_id, m.created_at
         FROM matriculas m
         WHERE m.usuario_id = u.id
         ORDER BY CASE WHEN m.status = 'ativa' THEN 0 ELSE 1 END, m.created_at DESC
         LIMIT 1
       ) mat ON TRUE
       LEFT JOIN cursos curso_aluno ON curso_aluno.id = mat.curso_id
      WHERE u.id = $1`, [id]
  );
  return rows[0] || null;
}

/**
 * Cria um novo usuário (por admin)
 */
async function criar(dados) {
  const { nome, email, senha, cpf, telefone, cep, endereco, numero,
          complemento, cidade, estado, nascimento, role = 'aluno', ativo = true } = dados;

  const coordenadorCursoId = role === 'coordenador' ? (dados.coordenador_curso_id || dados.curso_id || null) : null;
  const cursoAlunoId = role === 'aluno' && dados.curso_id ? parseInt(dados.curso_id, 10) : null;

  // Verifica duplicidade
  const dup = await query('SELECT id FROM usuarios WHERE email = $1', [email]);
  if (dup.rows.length) {
    throw Object.assign(new Error('Email já cadastrado'), { status: 409 });
  }

  const senhaHash = senha
    ? await bcrypt.hash(senha, 12)
    : await bcrypt.hash(Math.random().toString(36), 12); // senha aleatória se não fornecida

  const client = await getClient();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `INSERT INTO usuarios
         (nome, email, senha_hash, cpf, telefone, cep, endereco, numero,
          complemento, cidade, estado, nascimento, role, ativo, coordenador_curso_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
       RETURNING id`,
      [nome, email, senhaHash, cpf, telefone, cep, endereco, numero,
       complemento, cidade, estado, nascimento, role, ativo, coordenadorCursoId]
    );

    if (cursoAlunoId) {
      const curso = await client.query('SELECT id FROM cursos WHERE id = $1', [cursoAlunoId]);
      if (!curso.rows[0]) {
        const err = new Error('Turma/curso informado não existe');
        err.status = 422;
        throw err;
      }
      await client.query(
        `INSERT INTO matriculas (usuario_id, curso_id, status, data_inicio)
         VALUES ($1, $2, 'ativa', CURRENT_DATE)`,
        [rows[0].id, cursoAlunoId]
      );
    }

    await client.query('COMMIT');
    return buscarPorId(rows[0].id);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Atualiza dados de um usuário
 */
async function atualizar(id, dados) {
  const atual = await buscarPorId(id);
  if (!atual) return null;

  const normalized = { ...dados };
  const roleFinal = normalized.role || atual.role;

  // Para coordenador, curso_id significa turma coordenada.
  // Para aluno, curso_id significa matrícula/vínculo do aluno com a turma.
  if (roleFinal === 'coordenador' && normalized.curso_id !== undefined && normalized.coordenador_curso_id === undefined) {
    normalized.coordenador_curso_id = normalized.curso_id || null;
  }

  const cursoAlunoInformado = roleFinal === 'aluno' && Object.prototype.hasOwnProperty.call(normalized, 'curso_id');
  const cursoAlunoId = normalized.curso_id ? parseInt(normalized.curso_id, 10) : null;

  const campos = [];
  const params = [];
  const permitidos = ['nome', 'email', 'cpf', 'telefone', 'cep', 'endereco',
                      'numero', 'complemento', 'cidade', 'estado', 'nascimento',
                      'role', 'ativo', 'avatar_url', 'coordenador_curso_id'];

  for (const key of permitidos) {
    if (normalized[key] !== undefined) {
      params.push(normalized[key] === '' ? null : normalized[key]);
      campos.push(`${key} = $${params.length}`);
    }
  }

  if (normalized.senha) {
    const hash = await bcrypt.hash(normalized.senha, 12);
    params.push(hash);
    campos.push(`senha_hash = $${params.length}`);
  }

  if (!campos.length && !cursoAlunoInformado) throw new Error('Nenhum campo para atualizar');

  const client = await getClient();
  try {
    await client.query('BEGIN');

    let usuarioId = id;
    if (campos.length) {
      params.push(id);
      const { rows } = await client.query(
        `UPDATE usuarios SET ${campos.join(', ')}, updated_at = NOW()
         WHERE id = $${params.length}
         RETURNING id`,
        params
      );
      if (!rows[0]) {
        await client.query('ROLLBACK');
        return null;
      }
      usuarioId = rows[0].id;
    }

    if (cursoAlunoInformado) {
      // Mantém histórico sem apagar matrículas antigas: desativa vínculos anteriores e cria/reativa o vínculo escolhido.
      await client.query(
        `UPDATE matriculas SET status = 'inativa', updated_at = NOW()
          WHERE usuario_id = $1 AND status = 'ativa'`,
        [usuarioId]
      );

      if (cursoAlunoId) {
        const curso = await client.query('SELECT id FROM cursos WHERE id = $1', [cursoAlunoId]);
        if (!curso.rows[0]) {
          const err = new Error('Turma/curso informado não existe');
          err.status = 422;
          throw err;
        }

        const existente = await client.query(
          `SELECT id FROM matriculas WHERE usuario_id = $1 AND curso_id = $2 ORDER BY created_at DESC LIMIT 1`,
          [usuarioId, cursoAlunoId]
        );

        if (existente.rows[0]) {
          await client.query(
            `UPDATE matriculas SET status = 'ativa', updated_at = NOW(), data_fim = NULL WHERE id = $1`,
            [existente.rows[0].id]
          );
        } else {
          await client.query(
            `INSERT INTO matriculas (usuario_id, curso_id, status, data_inicio)
             VALUES ($1, $2, 'ativa', CURRENT_DATE)`,
            [usuarioId, cursoAlunoId]
          );
        }
      }
    }

    await client.query('COMMIT');
    return buscarPorId(usuarioId);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Remove um usuário (soft delete — desativa)
 */
async function desativar(id) {
  const { rows } = await query(
    `UPDATE usuarios SET ativo = FALSE WHERE id = $1 RETURNING id`,
    [id]
  );
  return rows[0] || null;
}

/**
 * Deleta permanentemente (apenas super_admin)
 */
async function deletarPermanente(id) {
  try {
    const { rows } = await query(
      `DELETE FROM usuarios WHERE id = $1 RETURNING id`, [id]
    );
    return rows[0] || null;
  } catch (err) {
    // Se houver certificados/matrículas vinculados, não quebra a tela: faz soft delete.
    if (err.code === '23503') {
      return desativar(id);
    }
    throw err;
  }
}

module.exports = { listar, buscarPorId, criar, atualizar, desativar, deletarPermanente };
