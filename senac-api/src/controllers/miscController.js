const { getDashboard } = require('../services/dashboardService');
const { query }        = require('../config/database');
const { success, error, noContent } = require('../utils/response');

// ─── Dashboard ───────────────────────────────────────────────────
async function dashboard(req, res) {
  try {
    const data = await getDashboard(req.user.id, req.user.role);
    return success(res, data);
  } catch (err) {
    return error(res, err.message);
  }
}

// ─── Histórico de certificados ─────────────────────────────────
async function historico(req, res) {
  try {
    const { page = 1, limit = 100, status = '' } = req.query;
    const pageNum = Math.max(parseInt(page) || 1, 1);
    const limitNum = Math.min(Math.max(parseInt(limit) || 100, 1), 500);
    const offset = (pageNum - 1) * limitNum;

    const role = req.user.role;
    const params = [];
    const conds = [];

    // O histórico web é para o coordenador acompanhar certificados enviados pelo mobile.
    // Super Admin continua usando o painel próprio; aluno/usuário comum não acessa histórico web.
    if (role === 'coordenador') {
      const coord = await query('SELECT coordenador_curso_id FROM usuarios WHERE id = $1', [req.user.id]);
      const cursoCoord = coord.rows[0]?.coordenador_curso_id;
      if (cursoCoord) {
        params.push(cursoCoord);
        conds.push(`c.curso_id = $${params.length}`);
      }
    } else if (!['admin', 'super_admin'].includes(role)) {
      params.push(req.user.id);
      conds.push(`c.usuario_id = $${params.length}`);
    }

    if (status) {
      params.push(status);
      conds.push(`c.status = $${params.length}`);
    }

    const where = conds.length ? 'WHERE ' + conds.join(' AND ') : '';

    const countQ = await query(`SELECT COUNT(*) FROM certificados c ${where}`, params);
    const total = parseInt(countQ.rows[0].count, 10) || 0;

    params.push(limitNum, offset);
    const { rows } = await query(
      `SELECT
          c.id,
          c.id AS certificado_id,
          COALESCE(m.id::text, u.id::text) AS matricula,
          u.nome AS usuario_nome,
          u.email AS usuario_email,
          cu.nome AS curso_nome,
          c.titulo AS certificado_titulo,
          c.arquivo_nome,
          c.arquivo_url AS certificado_url,
          c.arquivo_mimetype,
          c.status AS certificado_status,
          c.status AS status,
          c.motivo_rejeicao,
          c.created_at,
          c.created_at AS data_criacao,
          c.avaliado_em,
          av.nome AS avaliado_por_nome
       FROM certificados c
       JOIN usuarios u ON u.id = c.usuario_id
       LEFT JOIN cursos cu ON cu.id = c.curso_id
       LEFT JOIN matriculas m ON m.id = c.matricula_id
       LEFT JOIN usuarios av ON av.id = c.avaliado_por
       ${where}
       ORDER BY c.created_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    return success(res, {
      historico: rows,
      paginacao: { total, page: pageNum, limit: limitNum, paginas: Math.ceil(total / limitNum) },
    });
  } catch (err) {
    return error(res, err.message);
  }
}

// ─── Notificações ────────────────────────────────────────────────
async function listarNotificacoes(req, res) {
  try {
    const { rows } = await query(
      `SELECT id, titulo, mensagem, tipo, lida, link, created_at
       FROM notificacoes
       WHERE usuario_id = $1
       ORDER BY created_at DESC
       LIMIT 50`,
      [req.user.id]
    );

    const naoLidas = rows.filter(n => !n.lida).length;
    return success(res, { notificacoes: rows, naoLidas });
  } catch (err) {
    return error(res, err.message);
  }
}

async function marcarLida(req, res) {
  try {
    const id = req.params.id === 'todas' ? null : parseInt(req.params.id);
    if (id === null) {
      // Marca todas
      await query(
        'UPDATE notificacoes SET lida = TRUE WHERE usuario_id = $1', [req.user.id]
      );
    } else {
      await query(
        'UPDATE notificacoes SET lida = TRUE WHERE id = $1 AND usuario_id = $2',
        [id, req.user.id]
      );
    }
    return noContent(res);
  } catch (err) {
    return error(res, err.message);
  }
}

// ─── Cursos ──────────────────────────────────────────────────────
async function listarCursos(req, res) {
  try {
    const { page = 1, limit = 20, search = '', include_inativos = 'false' } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    const params = [];
    const conds = [];

    // Por padrão, selects/formulários continuam vendo só turmas ativas.
    // O histórico do Super Admin envia include_inativos=true para mostrar também as turmas inativas.
    const incluirInativos = String(include_inativos).toLowerCase() === 'true';
    if (!incluirInativos) conds.push('ativo = TRUE');

    if (search) {
      params.push(`%${search}%`);
      conds.push(`(nome ILIKE $${params.length} OR codigo ILIKE $${params.length})`);
    }

    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';

    const countQ = await query(`SELECT COUNT(*) FROM cursos ${where}`, params);
    const total = parseInt(countQ.rows[0].count);

    params.push(parseInt(limit), offset);
    const { rows } = await query(
      `SELECT id, codigo, nome, descricao, carga_horaria, categoria, ativo, created_at
       FROM cursos ${where}
       ORDER BY created_at DESC, nome
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    return success(res, {
      cursos: rows,
      paginacao: { total, page: parseInt(page), limit: parseInt(limit),
                   paginas: Math.ceil(total / parseInt(limit)) },
    });
  } catch (err) {
    return error(res, err.message);
  }
}

async function buscarCurso(req, res) {
  try {
    const { rows } = await query(
      `SELECT c.*, COUNT(m.id) AS total_matriculas
       FROM cursos c
       LEFT JOIN matriculas m ON m.curso_id = c.id
       WHERE c.id = $1
       GROUP BY c.id`,
      [parseInt(req.params.id)]
    );
    if (!rows[0]) return error(res, 'Curso não encontrado', 404);
    return success(res, { curso: rows[0] });
  } catch (err) {
    return error(res, err.message);
  }
}


async function criarCurso(req, res) {
  try {
    const { nome, codigo, descricao, carga_horaria, categoria, modalidade } = req.body;
    if (!nome || !String(nome).trim()) return error(res, 'Nome da turma é obrigatório', 422);

    const nomeLimpo = String(nome).trim();
    const codigoFinal = (codigo && String(codigo).trim()) ||
      `TURMA-${Date.now().toString(36).toUpperCase()}`;

    const carga = carga_horaria
      ? parseInt(String(carga_horaria).replace(/\D/g, ''), 10) || null
      : null;

    const categoriaFinal = [categoria, modalidade].filter(Boolean).join(' • ') || null;

    const { rows } = await query(
      `INSERT INTO cursos (codigo, nome, descricao, carga_horaria, categoria, ativo)
       VALUES ($1, $2, $3, $4, $5, TRUE)
       RETURNING id, codigo, nome, descricao, carga_horaria, categoria, ativo, created_at`,
      [codigoFinal, nomeLimpo, descricao || null, carga, categoriaFinal]
    );

    return success(res, { curso: rows[0], mensagem: 'Turma criada com sucesso' }, 201);
  } catch (err) {
    if (err.code === '23505') return error(res, 'Já existe uma turma/curso com esse código', 409);
    return error(res, err.message, err.status || 400);
  }
}


async function atualizarCurso(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id) return error(res, 'Turma inválida', 422);

    const atual = await query('SELECT * FROM cursos WHERE id = $1', [id]);
    if (!atual.rows[0]) {
      return error(res, 'Turma não encontrada', 404);
    }

    const { nome, codigo, descricao, carga_horaria, categoria, modalidade, ativo } = req.body;
    const nomeFinal = nome !== undefined ? String(nome).trim() : atual.rows[0].nome;
    if (!nomeFinal) return error(res, 'Nome da turma é obrigatório', 422);

    const codigoFinal = codigo !== undefined && String(codigo).trim()
      ? String(codigo).trim()
      : atual.rows[0].codigo;

    const cargaFinal = carga_horaria !== undefined
      ? (String(carga_horaria).trim() ? (parseInt(String(carga_horaria).replace(/\D/g, ''), 10) || null) : null)
      : atual.rows[0].carga_horaria;

    let categoriaFinal = atual.rows[0].categoria;
    if (categoria !== undefined || modalidade !== undefined) {
      categoriaFinal = [categoria, modalidade].filter(Boolean).join(' • ') || null;
    }

    const descricaoFinal = descricao !== undefined ? (descricao || null) : atual.rows[0].descricao;
    const ativoFinal = ativo !== undefined ? !!ativo : atual.rows[0].ativo;

    const { rows } = await query(
      `UPDATE cursos
          SET codigo = $1,
              nome = $2,
              descricao = $3,
              carga_horaria = $4,
              categoria = $5,
              ativo = $6
        WHERE id = $7
        RETURNING id, codigo, nome, descricao, carga_horaria, categoria, ativo, created_at`,
      [codigoFinal, nomeFinal, descricaoFinal, cargaFinal, categoriaFinal, ativoFinal, id]
    );

    await query(
      `INSERT INTO historico_atividades (usuario_id, tipo, descricao, referencia_id)
       VALUES ($1, 'turma_atualizada', $2, $3)`,
      [req.user.id, `Turma atualizada: ${nomeFinal}`, id]
    ).catch(() => {});

    return success(res, { curso: rows[0], mensagem: 'Turma atualizada com sucesso' });
  } catch (err) {
    if (err.code === '23505') return error(res, 'Já existe uma turma/curso com esse código', 409);
    return error(res, err.message, err.status || 400);
  }
}

async function apagarCurso(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id) return error(res, 'Turma inválida', 422);

    const atual = await query('SELECT id, nome FROM cursos WHERE id = $1 AND ativo = TRUE', [id]);
    if (!atual.rows[0]) return error(res, 'Turma não encontrada', 404);

    // Exclusão segura: desativa a turma para não quebrar matrículas/certificados já vinculados.
    await query('UPDATE cursos SET ativo = FALSE WHERE id = $1', [id]);

    await query(
      `INSERT INTO historico_atividades (usuario_id, tipo, descricao, referencia_id)
       VALUES ($1, 'turma_apagada', $2, $3)`,
      [req.user.id, `Turma apagada/desativada: ${atual.rows[0].nome}`, id]
    ).catch(() => {});

    return noContent(res);
  } catch (err) {
    return error(res, err.message, err.status || 400);
  }
}

// ─── Matrículas ──────────────────────────────────────────────────
async function listarMatriculas(req, res) {
  try {
    const isAdmin = ['coordenador', 'admin', 'super_admin'].includes(req.user.role);
    const userId  = isAdmin ? (req.query.usuario_id || null) : req.user.id;

    const params = [];
    const conds  = [];

    if (userId) { params.push(userId);    conds.push(`m.usuario_id = $${params.length}`); }
    if (req.query.status) { params.push(req.query.status); conds.push(`m.status = $${params.length}`); }

    const where = conds.length ? 'WHERE ' + conds.join(' AND ') : '';
    const { rows } = await query(
      `SELECT m.id, m.status, m.data_inicio, m.data_fim, m.nota_final, m.created_at,
              u.nome AS usuario_nome, c.nome AS curso_nome, c.codigo AS curso_codigo
       FROM matriculas m
       JOIN usuarios u ON u.id = m.usuario_id
       JOIN cursos   c ON c.id = m.curso_id
       ${where}
       ORDER BY m.created_at DESC`,
      params
    );
    return success(res, { matriculas: rows });
  } catch (err) {
    return error(res, err.message);
  }
}

module.exports = {
  dashboard, historico,
  listarNotificacoes, marcarLida,
  listarCursos, buscarCurso, criarCurso, atualizarCurso, apagarCurso,
  listarMatriculas,
};
