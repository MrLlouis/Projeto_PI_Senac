const path   = require('path');
const fs     = require('fs');
const { query } = require('../config/database');

const CERT_FIELDS = `
  c.id, c.uuid, c.usuario_id, c.curso_id, c.matricula_id, c.titulo, c.descricao,
  c.arquivo_nome, c.arquivo_url, c.arquivo_size, c.arquivo_mimetype,
  COALESCE(c.carga_horaria, 0) AS carga_horaria,
  c.status, c.motivo_rejeicao,
  c.data_emissao, c.data_validade, c.codigo_verificacao,
  c.created_at, c.updated_at,
  u.nome AS usuario_nome, u.email AS usuario_email,
  COALESCE(m.id::text, u.id::text) AS matricula,
  cu.nome AS curso_nome,
  av.nome AS avaliado_por_nome, c.avaliado_em
`;

/**
 * Lista certificados com paginação, filtros e permissão por role
 */
async function listar({ page = 1, limit = 20, status = '', usuarioId = null,
                         cursoId = null, role = 'aluno', requesterId = null } = {}) {
  const offset = (page - 1) * limit;
  const params = [];
  const conds  = [];

  // Alunos só veem os próprios certificados.
  // Coordenador vê certificados da turma vinculada a ele; se não tiver turma vinculada,
  // vê todos os certificados pendentes/avaliados para não travar a validação em desenvolvimento.
  if (role === 'aluno' && requesterId) {
    params.push(requesterId);
    conds.push(`c.usuario_id = $${params.length}`);
  } else if (role === 'coordenador' && requesterId && !cursoId) {
    const coord = await query('SELECT coordenador_curso_id FROM usuarios WHERE id = $1', [requesterId]);
    const cursoCoord = coord.rows[0]?.coordenador_curso_id;
    if (cursoCoord) {
      params.push(cursoCoord);
      conds.push(`c.curso_id = $${params.length}`);
    }
  } else if (usuarioId) {
    params.push(usuarioId);
    conds.push(`c.usuario_id = $${params.length}`);
  }

  if (status) {
    params.push(status);
    conds.push(`c.status = $${params.length}`);
  }
  if (cursoId) {
    params.push(cursoId);
    conds.push(`c.curso_id = $${params.length}`);
  }

  const where = conds.length ? 'WHERE ' + conds.join(' AND ') : '';

  const countQ = await query(
    `SELECT COUNT(*) FROM certificados c ${where}`, params
  );
  const total = parseInt(countQ.rows[0].count);

  params.push(limit, offset);
  const { rows } = await query(
    `SELECT ${CERT_FIELDS}
     FROM certificados c
     JOIN usuarios u  ON u.id  = c.usuario_id
     LEFT JOIN cursos cu  ON cu.id = c.curso_id
     LEFT JOIN matriculas m ON m.id = c.matricula_id
     LEFT JOIN usuarios av ON av.id = c.avaliado_por
     ${where}
     ORDER BY c.created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return {
    certificados: rows,
    paginacao: { total, page, limit, paginas: Math.ceil(total / limit) },
  };
}

/**
 * Busca um certificado por ID
 */
async function buscarPorId(id) {
  const { rows } = await query(
    `SELECT ${CERT_FIELDS}
     FROM certificados c
     JOIN usuarios u  ON u.id  = c.usuario_id
     LEFT JOIN cursos cu  ON cu.id = c.curso_id
     LEFT JOIN matriculas m ON m.id = c.matricula_id
     LEFT JOIN usuarios av ON av.id = c.avaliado_por
     WHERE c.id = $1`,
    [id]
  );
  return rows[0] || null;
}

/**
 * Verifica certificado pelo código público
 */
async function verificarPorCodigo(codigo) {
  const { rows } = await query(
    `SELECT c.uuid, c.titulo, c.status, c.data_emissao, c.data_validade,
            c.codigo_verificacao, u.nome AS aluno, cu.nome AS curso
     FROM certificados c
     JOIN usuarios u ON u.id = c.usuario_id
     LEFT JOIN cursos cu ON cu.id = c.curso_id
     WHERE c.codigo_verificacao = $1`,
    [codigo]
  );
  return rows[0] || null;
}

/**
 * Cria certificado (via upload de arquivo)
 */
async function criar({ usuarioId, titulo, descricao, cursoId, matriculaId, file, cargaHoraria = 0 }) {
  const arquivoUrl  = file ? `/uploads/${file.filename}` : null;
  const arquivoNome = file ? file.originalname : null;
  const arquivoSize = file ? file.size : null;
  const arquivoMime = file ? file.mimetype : null;
  const horasCertificado = Math.max(0, parseInt(cargaHoraria || 0, 10) || 0);

  // Se o mobile enviou curso_id mas não enviou matricula_id, garante uma matrícula ativa.
  // Assim o histórico do coordenador sempre consegue mostrar a matrícula.
  let matriculaFinal = matriculaId || null;
  if (!matriculaFinal && cursoId) {
    const mat = await query(
      `INSERT INTO matriculas (usuario_id, curso_id, status)
       VALUES ($1, $2, 'ativa')
       ON CONFLICT (usuario_id, curso_id)
       DO UPDATE SET updated_at = NOW()
       RETURNING id`,
      [usuarioId, cursoId]
    );
    matriculaFinal = mat.rows[0]?.id || null;
  }

  const { rows } = await query(
    `INSERT INTO certificados
       (usuario_id, titulo, descricao, curso_id, matricula_id,
        arquivo_nome, arquivo_path, arquivo_url, arquivo_size, arquivo_mimetype, carga_horaria)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
     RETURNING id, uuid, titulo, status, carga_horaria, created_at`,
    [usuarioId, titulo, descricao, cursoId || null, matriculaFinal,
     arquivoNome, file ? file.path : null, arquivoUrl,
     arquivoSize, arquivoMime, horasCertificado]
  );

  await _registrarHistorico(usuarioId, 'upload_cert',
    `Certificado "${titulo}" enviado para análise`, rows[0].id, 'certificado');

  return rows[0];
}

/**
 * Aceita um certificado
 */
async function aceitar(id, avaliadorId) {
  const { rows } = await query(
    `UPDATE certificados
     SET status = 'aceito', avaliado_por = $2, avaliado_em = NOW()
     WHERE id = $1 AND status = 'pendente'
     RETURNING id, uuid, titulo, status, usuario_id`,
    [id, avaliadorId]
  );

  if (!rows[0]) return null;

  await _registrarHistorico(rows[0].usuario_id, 'cert_aceito',
    `Certificado "${rows[0].titulo}" foi aceito`, id, 'certificado');

  await _criarNotificacao(rows[0].usuario_id,
    '✅ Certificado aceito',
    `Seu certificado "${rows[0].titulo}" foi aprovado!`,
    'sucesso');

  return rows[0];
}

/**
 * Rejeita um certificado
 */
async function rejeitar(id, avaliadorId, motivo = '') {
  const { rows } = await query(
    `UPDATE certificados
     SET status = 'rejeitado', avaliado_por = $2, avaliado_em = NOW(),
         motivo_rejeicao = $3
     WHERE id = $1 AND status = 'pendente'
     RETURNING id, uuid, titulo, status, usuario_id`,
    [id, avaliadorId, motivo]
  );

  if (!rows[0]) return null;

  await _registrarHistorico(rows[0].usuario_id, 'cert_rejeitado',
    `Certificado "${rows[0].titulo}" foi rejeitado`, id, 'certificado');

  await _criarNotificacao(rows[0].usuario_id,
    '❌ Certificado rejeitado',
    `Seu certificado "${rows[0].titulo}" foi rejeitado. Motivo: ${motivo || 'não informado'}`,
    'erro');

  return rows[0];
}

/**
 * Remove o certificado e o arquivo físico associado
 */
async function deletar(id, requesterId, requesterRole) {
  // Busca o certificado para checar permissão e obter path
  const { rows } = await query(
    `SELECT id, usuario_id, arquivo_path, titulo FROM certificados WHERE id = $1`, [id]
  );
  if (!rows[0]) return null;

  const cert = rows[0];
  const isOwner = cert.usuario_id === requesterId;
  const isAdmin = ['coordenador', 'admin', 'super_admin'].includes(requesterRole);

  if (!isOwner && !isAdmin) {
    throw Object.assign(new Error('Acesso negado'), { status: 403 });
  }

  await query('DELETE FROM certificados WHERE id = $1', [id]);

  // Remove arquivo físico
  if (cert.arquivo_path && fs.existsSync(cert.arquivo_path)) {
    try { fs.unlinkSync(cert.arquivo_path); } catch {}
  }

  return cert;
}

// ─── Helpers privados ────────────────────────────────────────────

async function _registrarHistorico(usuarioId, tipo, descricao, refId, refTipo) {
  try {
    await query(
      `INSERT INTO historico_atividades
         (usuario_id, tipo, descricao, referencia_id, referencia_tipo)
       VALUES ($1,$2,$3,$4,$5)`,
      [usuarioId, tipo, descricao, refId, refTipo]
    );
  } catch {}
}

async function _criarNotificacao(usuarioId, titulo, mensagem, tipo) {
  try {
    await query(
      `INSERT INTO notificacoes (usuario_id, titulo, mensagem, tipo)
       VALUES ($1,$2,$3,$4)`,
      [usuarioId, titulo, mensagem, tipo]
    );
  } catch {}
}

module.exports = {
  listar, buscarPorId, verificarPorCodigo,
  criar, aceitar, rejeitar, deletar,
};
