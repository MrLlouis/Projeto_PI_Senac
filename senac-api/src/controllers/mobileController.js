const bcrypt = require('bcryptjs');
const { query, getClient } = require('../config/database');
const authService = require('../services/authService');
const certificadosService = require('../services/certificadosService');
const { success, created, error, forbidden, notFound } = require('../utils/response');
const { generateAccessToken, generateRefreshToken, getRefreshTokenTTLSeconds, verifyAccessToken } = require('../utils/jwt');

function usuarioPayload(user) {
  return {
    id: user.id,
    uuid: user.uuid,
    nome: user.nome,
    email: user.email,
    role: user.role,
    telefone: user.telefone || null,
    cpf: user.cpf || null,
    ativo: user.ativo,
  };
}

function statusMobile(status) {
  const map = {
    pendente: 'Pendente',
    aceito: 'Aprovado',
    aprovado: 'Aprovado',
    rejeitado: 'Reprovado',
    reprovado: 'Reprovado',
    expirado: 'Expirado',
  };
  return map[status] || status || 'Pendente';
}

async function resumoHorasAluno(usuarioId, cursoId = null) {
  const params = [usuarioId];
  let filtroCurso = '';
  if (cursoId) {
    params.push(parseInt(cursoId, 10));
    filtroCurso = `AND m.curso_id = $${params.length}`;
  }

  const { rows } = await query(
    `WITH matricula_atual AS (
       SELECT m.id, m.curso_id, m.status,
              c.nome AS curso_nome,
              COALESCE(c.carga_horaria, 0) AS carga_horaria_curso
       FROM matriculas m
       JOIN cursos c ON c.id = m.curso_id
       WHERE m.usuario_id = $1 ${filtroCurso}
       ORDER BY CASE WHEN m.status = 'ativa' THEN 0 ELSE 1 END, m.created_at DESC
       LIMIT 1
     ), horas AS (
       SELECT COALESCE(SUM(COALESCE(cert.carga_horaria, 0)), 0)::INT AS horas_aluno
       FROM certificados cert
       JOIN matricula_atual ma ON ma.curso_id = cert.curso_id
       WHERE cert.usuario_id = $1 AND cert.status = 'aceito'
     )
     SELECT ma.id AS matricula_id,
            ma.curso_id,
            ma.curso_nome,
            ma.status AS matricula_status,
            ma.carga_horaria_curso,
            h.horas_aluno,
            GREATEST(ma.carga_horaria_curso - h.horas_aluno, 0)::INT AS horas_faltantes
     FROM matricula_atual ma
     CROSS JOIN horas h`,
    params
  );

  if (!rows[0]) {
    return {
      matricula_id: null,
      curso_id: null,
      curso_nome: null,
      matricula_status: null,
      carga_horaria_curso: 0,
      horas_aluno: 0,
      horas_faltantes: 0,
    };
  }

  return rows[0];
}

async function emitirTokens(usuario, ipAddress, userAgent) {
  const payload = usuarioPayload(usuario);
  const accessToken = generateAccessToken(payload);
  const refreshToken = generateRefreshToken({ id: usuario.id, uuid: usuario.uuid });
  const ttl = getRefreshTokenTTLSeconds();

  await query(
    `INSERT INTO refresh_tokens (token, usuario_id, expires_at, ip_address, user_agent)
     VALUES ($1, $2, NOW() + $3 * INTERVAL '1 second', $4, $5)`,
    [refreshToken, usuario.id, ttl, ipAddress, userAgent]
  );

  return { accessToken, refreshToken, token: accessToken, user: payload, usuario: payload };
}

async function login(req, res) {
  try {
    const { email, login, usuario, senha, password } = req.body;
    const emailFinal = email || login || usuario;
    const senhaFinal = senha || password;
    if (!emailFinal || !senhaFinal) return error(res, 'Informe email e senha', 422);
    const result = await authService.login(emailFinal, senhaFinal, req.ip, req.headers['user-agent']);

    if (result.usuario.role !== 'aluno') {
      return forbidden(res, 'Este acesso mobile é exclusivo para alunos. Use o painel web para coordenador ou Super Admin.');
    }

    return success(res, result);
  } catch (err) {
    return error(res, err.message, err.status || 401);
  }
}

async function cadastroAluno(req, res) {
  const client = await getClient();
  try {
    const { nome, email, senha, password, cpf, telefone, nascimento, curso_id, turma_id } = req.body;
    const senhaFinal = senha || password;
    if (!nome || !email || !senhaFinal) return error(res, 'Informe nome, email e senha', 422);

    const cursoId = curso_id || turma_id || null;
    const senhaHash = await bcrypt.hash(senhaFinal, 12);

    await client.query('BEGIN');

    const duplicado = await client.query('SELECT id FROM usuarios WHERE email = $1', [email]);
    if (duplicado.rows.length) {
      await client.query('ROLLBACK');
      return error(res, 'Email já cadastrado', 409);
    }

    const { rows } = await client.query(
      `INSERT INTO usuarios (nome, email, senha_hash, cpf, telefone, nascimento, role, ativo)
       VALUES ($1, $2, $3, $4, $5, $6, 'aluno', TRUE)
       RETURNING id, uuid, nome, email, cpf, telefone, role, ativo`,
      [nome, email, senhaHash, cpf || null, telefone || null, nascimento || null]
    );

    const usuario = rows[0];

    if (cursoId) {
      const curso = await client.query('SELECT id FROM cursos WHERE id = $1 AND ativo = TRUE', [parseInt(cursoId, 10)]);
      if (!curso.rows[0]) {
        await client.query('ROLLBACK');
        return error(res, 'Turma/curso não encontrado ou inativo', 422);
      }

      await client.query(
        `INSERT INTO matriculas (usuario_id, curso_id, status)
         VALUES ($1, $2, 'ativa')
         ON CONFLICT (usuario_id, curso_id)
         DO UPDATE SET status = 'ativa', updated_at = NOW()`,
        [usuario.id, parseInt(cursoId, 10)]
      );
    }

    await client.query('COMMIT');

    const tokens = await emitirTokens(usuario, req.ip, req.headers['user-agent']);
    return created(res, tokens);
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch {}
    if (err.code === '23505') return error(res, 'Email ou CPF já cadastrado', 409);
    return error(res, err.message, err.status || 400);
  } finally {
    client.release();
  }
}

async function me(req, res) {
  try {
    const { rows } = await query(
      `SELECT u.id, u.uuid, u.nome, u.email, u.cpf, u.telefone, u.nascimento,
              u.role, u.ativo, u.created_at,
              m.id AS matricula_id, m.status AS matricula_status,
              c.id AS curso_id, c.nome AS curso_nome, c.codigo AS curso_codigo,
              COALESCE(c.carga_horaria, 0) AS carga_horaria_curso
       FROM usuarios u
       LEFT JOIN LATERAL (
         SELECT id, curso_id, status
         FROM matriculas
         WHERE usuario_id = u.id
         ORDER BY CASE WHEN status = 'ativa' THEN 0 ELSE 1 END, created_at DESC
         LIMIT 1
       ) m ON TRUE
       LEFT JOIN cursos c ON c.id = m.curso_id
       WHERE u.id = $1`,
      [req.user.id]
    );
    if (!rows[0]) return notFound(res, 'Usuário não encontrado');
    const horas = await resumoHorasAluno(req.user.id, rows[0].curso_id);
    return success(res, { usuario: rows[0], horas });
  } catch (err) {
    return error(res, err.message);
  }
}

function getOptionalUserFromBearer(req) {
  const authHeader = req.headers['authorization'] || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  try {
    return verifyAccessToken(authHeader.split(' ')[1]);
  } catch {
    return null;
  }
}

async function cursos(req, res) {
  try {
    const optionalUser = getOptionalUserFromBearer(req);

    // Quando o Expo já tem token de aluno, retorna as turmas do aluno com horas do curso,
    // horas aprovadas e horas faltantes. Mantém público quando não há token, para cadastro/matrícula.
    if (optionalUser?.role === 'aluno') {
      const { rows } = await query(
        `SELECT
            c.id, c.codigo, c.nome, c.descricao, c.categoria, c.ativo, c.created_at,
            COALESCE(c.carga_horaria, 0)::INT AS carga_horaria,
            COALESCE(c.carga_horaria, 0)::INT AS "cargaHoraria",
            COALESCE(c.carga_horaria, 0)::INT AS "horasCurso",
            COALESCE(SUM(COALESCE(cert.carga_horaria, 0)) FILTER (WHERE cert.status = 'aceito'), 0)::INT AS "horasAprovadas",
            COALESCE(SUM(COALESCE(cert.carga_horaria, 0)) FILTER (WHERE cert.status = 'aceito'), 0)::INT AS "horasAluno",
            GREATEST(COALESCE(c.carga_horaria, 0) - COALESCE(SUM(COALESCE(cert.carga_horaria, 0)) FILTER (WHERE cert.status = 'aceito'), 0), 0)::INT AS "horasFaltantes",
            m.id AS matricula_id, m.status AS matricula_status
         FROM matriculas m
         JOIN cursos c ON c.id = m.curso_id
         LEFT JOIN certificados cert ON cert.usuario_id = m.usuario_id AND cert.curso_id = m.curso_id
         WHERE m.usuario_id = $1
         GROUP BY c.id, m.id
         ORDER BY CASE WHEN m.status = 'ativa' THEN 0 ELSE 1 END, m.created_at DESC`,
        [optionalUser.id]
      );

      if (rows.length) return success(res, { cursos: rows, turmas: rows });
    }

    const { rows } = await query(
      `SELECT id, codigo, nome, descricao,
              COALESCE(carga_horaria, 0)::INT AS carga_horaria,
              COALESCE(carga_horaria, 0)::INT AS "cargaHoraria",
              COALESCE(carga_horaria, 0)::INT AS "horasCurso",
              0::INT AS "horasAprovadas",
              0::INT AS "horasAluno",
              COALESCE(carga_horaria, 0)::INT AS "horasFaltantes",
              categoria, ativo, created_at
       FROM cursos
       WHERE ativo = TRUE
       ORDER BY nome ASC`
    );
    return success(res, { cursos: rows, turmas: rows });
  } catch (err) {
    return error(res, err.message);
  }
}

async function minhasMatriculas(req, res) {
  try {
    const { rows } = await query(
      `SELECT m.id, m.status, m.data_inicio, m.data_fim, m.created_at,
              c.id AS curso_id, c.codigo AS curso_codigo, c.nome AS curso_nome,
              COALESCE(c.carga_horaria, 0) AS carga_horaria, c.categoria,
              COALESCE(SUM(COALESCE(cert.carga_horaria, 0)) FILTER (WHERE cert.status = 'aceito'), 0)::INT AS horas_aluno,
              GREATEST(COALESCE(c.carga_horaria, 0) - COALESCE(SUM(COALESCE(cert.carga_horaria, 0)) FILTER (WHERE cert.status = 'aceito'), 0), 0)::INT AS horas_faltantes
       FROM matriculas m
       JOIN cursos c ON c.id = m.curso_id
       LEFT JOIN certificados cert ON cert.usuario_id = m.usuario_id AND cert.curso_id = m.curso_id
       WHERE m.usuario_id = $1
       GROUP BY m.id, c.id
       ORDER BY CASE WHEN m.status = 'ativa' THEN 0 ELSE 1 END, m.created_at DESC`,
      [req.user.id]
    );
    return success(res, { matriculas: rows });
  } catch (err) {
    return error(res, err.message);
  }
}

async function vincularCurso(req, res) {
  try {
    const cursoId = parseInt(req.body.curso_id || req.body.turma_id, 10);
    if (!cursoId) return error(res, 'Informe curso_id ou turma_id', 422);

    const curso = await query('SELECT id FROM cursos WHERE id = $1 AND ativo = TRUE', [cursoId]);
    if (!curso.rows[0]) return error(res, 'Turma/curso não encontrado ou inativo', 422);

    const { rows } = await query(
      `INSERT INTO matriculas (usuario_id, curso_id, status)
       VALUES ($1, $2, 'ativa')
       ON CONFLICT (usuario_id, curso_id)
       DO UPDATE SET status = 'ativa', updated_at = NOW()
       RETURNING id, usuario_id, curso_id, status, data_inicio, created_at`,
      [req.user.id, cursoId]
    );

    return created(res, { matricula: rows[0], mensagem: 'Aluno vinculado à turma com sucesso' });
  } catch (err) {
    return error(res, err.message, err.status || 400);
  }
}

async function meusCertificados(req, res) {
  try {
    const { page = 1, limit = 50, status = '' } = req.query;
    const result = await certificadosService.listar({
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
      status,
      role: 'aluno',
      requesterId: req.user.id,
    });
    result.certificados = result.certificados.map(c => ({ ...c, status_label: statusMobile(c.status) }));
    const horas = await resumoHorasAluno(req.user.id);
    return success(res, { ...result, horas });
  } catch (err) {
    return error(res, err.message);
  }
}

async function uploadCertificado(req, res) {
  try {
    if (req.user.role !== 'aluno') return forbidden(res, 'Apenas alunos podem enviar certificados pelo mobile');
    if (!req.file) return error(res, 'Envie o arquivo no campo arquivo, file ou certificate', 422);

    const { titulo, descricao } = req.body;
    const cargaHoraria = req.body.carga_horaria || req.body.horas || req.body.horas_certificado || 0;
    let cursoId = req.body.curso_id || req.body.turma_id || null;
    let matriculaId = req.body.matricula_id || null;

    if (!cursoId && matriculaId) {
      const mat = await query('SELECT curso_id FROM matriculas WHERE id = $1 AND usuario_id = $2', [parseInt(matriculaId, 10), req.user.id]);
      cursoId = mat.rows[0]?.curso_id || null;
    }

    if (!cursoId) {
      const mat = await query(
        `SELECT id, curso_id FROM matriculas
         WHERE usuario_id = $1 AND status = 'ativa'
         ORDER BY created_at DESC LIMIT 1`,
        [req.user.id]
      );
      cursoId = mat.rows[0]?.curso_id || null;
      matriculaId = matriculaId || mat.rows[0]?.id || null;
    }

    if (!cursoId) return error(res, 'Aluno precisa estar vinculado a uma turma. Envie curso_id/turma_id ou vincule o aluno antes do upload.', 422);

    const curso = await query('SELECT id, nome, carga_horaria FROM cursos WHERE id = $1', [parseInt(cursoId, 10)]);
    if (!curso.rows[0]) return error(res, 'Turma/curso não encontrado', 422);

    const cert = await certificadosService.criar({
      usuarioId: req.user.id,
      titulo: titulo || req.file.originalname.replace(/\.[^.]+$/, ''),
      descricao: descricao || null,
      cursoId: parseInt(cursoId, 10),
      matriculaId: matriculaId ? parseInt(matriculaId, 10) : null,
      cargaHoraria,
      file: req.file,
    });

    const completo = await certificadosService.buscarPorId(cert.id);
    const horas = await resumoHorasAluno(req.user.id, parseInt(cursoId, 10));
    return created(res, {
      certificado: { ...(completo || cert), status_label: statusMobile((completo || cert).status) },
      status: (completo || cert).status,
      status_label: statusMobile((completo || cert).status),
      horas,
      mensagem: 'Certificado enviado com sucesso. Status atual: Pendente.',
    });
  } catch (err) {
    return error(res, err.message, err.status || 400);
  }
}

async function historicoCertificados(req, res) {
  try {
    const { rows } = await query(
      `SELECT
          c.id AS certificado_id,
          COALESCE(m.id::text, u.id::text) AS matricula,
          u.nome AS nome,
          u.email AS email,
          cu.id AS curso_id,
          cu.nome AS curso,
          COALESCE(cu.carga_horaria, 0) AS carga_horaria_curso,
          c.titulo AS certificado,
          COALESCE(c.carga_horaria, 0) AS carga_horaria_certificado,
          c.arquivo_url,
          c.arquivo_mimetype,
          c.status AS status_atual,
          CASE
            WHEN c.status = 'aceito' THEN 'Aprovado'
            WHEN c.status = 'rejeitado' THEN 'Reprovado'
            WHEN c.status = 'pendente' THEN 'Pendente'
            ELSE c.status
          END AS status_label,
          c.motivo_rejeicao,
          c.created_at AS data_criacao,
          c.avaliado_em
       FROM certificados c
       JOIN usuarios u ON u.id = c.usuario_id
       LEFT JOIN cursos cu ON cu.id = c.curso_id
       LEFT JOIN matriculas m ON m.id = c.matricula_id
       WHERE c.usuario_id = $1
       ORDER BY c.created_at DESC`,
      [req.user.id]
    );
    const horas = await resumoHorasAluno(req.user.id);
    return success(res, { historico: rows, horas });
  } catch (err) {
    return error(res, err.message);
  }
}

async function minhasHoras(req, res) {
  try {
    const cursoId = req.query.curso_id || req.query.turma_id || null;
    const horas = await resumoHorasAluno(req.user.id, cursoId);
    return success(res, { horas });
  } catch (err) {
    return error(res, err.message);
  }
}

async function notificacoes(req, res) {
  try {
    const { rows } = await query(
      `SELECT id, titulo, mensagem, tipo, lida, link, created_at
       FROM notificacoes
       WHERE usuario_id = $1
       ORDER BY created_at DESC
       LIMIT 50`,
      [req.user.id]
    );
    return success(res, { notificacoes: rows, naoLidas: rows.filter(n => !n.lida).length });
  } catch (err) {
    return error(res, err.message);
  }
}

async function marcarNotificacoesLidas(req, res) {
  try {
    await query('UPDATE notificacoes SET lida = TRUE WHERE usuario_id = $1', [req.user.id]);
    return success(res, { mensagem: 'Notificações marcadas como lidas' });
  } catch (err) {
    return error(res, err.message);
  }
}

module.exports = {
  login,
  cadastroAluno,
  me,
  cursos,
  minhasMatriculas,
  vincularCurso,
  meusCertificados,
  uploadCertificado,
  historicoCertificados,
  minhasHoras,
  notificacoes,
  marcarNotificacoesLidas,
};
