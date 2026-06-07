const svc = require('../services/certificadosService');
const { success, created, noContent, error, notFound, forbidden } = require('../utils/response');

async function listar(req, res) {
  try {
    const { page = 1, limit = 20, status = '', usuario_id, curso_id } = req.query;
    const result = await svc.listar({
      page:       parseInt(page),
      limit:      parseInt(limit),
      status,
      usuarioId:  usuario_id ? parseInt(usuario_id) : null,
      cursoId:    curso_id   ? parseInt(curso_id)   : null,
      role:       req.user.role,
      requesterId: req.user.id,
    });
    return success(res, result);
  } catch (err) {
    return error(res, err.message);
  }
}

async function buscar(req, res) {
  try {
    const cert = await svc.buscarPorId(parseInt(req.params.id));
    if (!cert) return notFound(res, 'Certificado não encontrado');

    // Aluno só vê os próprios
    if (req.user.role === 'aluno' && cert.usuario_id !== req.user.id) {
      return forbidden(res);
    }

    return success(res, { certificado: cert });
  } catch (err) {
    return error(res, err.message);
  }
}

async function verificar(req, res) {
  try {
    const cert = await svc.verificarPorCodigo(req.params.codigo);
    if (!cert) return notFound(res, 'Certificado não encontrado ou código inválido');
    return success(res, { certificado: cert });
  } catch (err) {
    return error(res, err.message);
  }
}

async function criar(req, res) {
  try {
    // Upload deve ser feito pelo aluno/mobile. Coordenador apenas avalia.
    if (['coordenador', 'admin', 'super_admin'].includes(req.user.role)) {
      return forbidden(res, 'O coordenador não envia certificado. O upload deve ser feito pelo aluno/mobile.');
    }

    const { titulo, descricao } = req.body;
    const cargaHoraria = req.body.carga_horaria || req.body.horas || req.body.horas_certificado || 0;
    let cursoId = req.body.curso_id || req.body.turma_id || null;
    let matriculaId = req.body.matricula_id || null;

    if (!req.file) return error(res, 'Arquivo do certificado é obrigatório', 422);

    // Compatibilidade com o Expo/mobile atual: o app pode enviar apenas título, horas e arquivo.
    // Nesse caso buscamos a matrícula ativa do aluno para vincular automaticamente ao curso/turma.
    if (req.user.role === 'aluno') {
      if (!cursoId && matriculaId) {
        const mat = await svc.queryMatriculaDoAluno?.(matriculaId, req.user.id);
        cursoId = mat?.curso_id || null;
      }

      if (!cursoId) {
        const { query } = require('../config/database');
        const mat = await query(
          `SELECT id, curso_id FROM matriculas
           WHERE usuario_id = $1 AND status = 'ativa'
           ORDER BY created_at DESC LIMIT 1`,
          [req.user.id]
        );
        cursoId = mat.rows[0]?.curso_id || null;
        matriculaId = matriculaId || mat.rows[0]?.id || null;
      }

      if (!cursoId) {
        return error(res, 'Aluno precisa estar vinculado a uma turma antes de enviar certificado.', 422);
      }
    }

    const tituloFinal = titulo || req.file.originalname.replace(/\.[^.]+$/, '');

    const cert = await svc.criar({
      usuarioId:   req.user.id,
      titulo: tituloFinal,
      descricao,
      cursoId:     cursoId     ? parseInt(cursoId)    : null,
      matriculaId: matriculaId ? parseInt(matriculaId): null,
      cargaHoraria,
      file:        req.file,
    });

    const completo = await svc.buscarPorId(cert.id);
    return created(res, {
      certificado: completo || cert,
      status: (completo || cert).status,
      status_label: (completo || cert).status === 'aceito' ? 'Aprovado' : (completo || cert).status === 'rejeitado' ? 'Reprovado' : 'Pendente',
      mensagem: 'Certificado enviado com sucesso. Status atual: Pendente.'
    });
  } catch (err) {
    return error(res, err.message, err.status || 400);
  }
}

async function aceitar(req, res) {
  try {
    const cert = await svc.aceitar(parseInt(req.params.id), req.user.id);
    if (!cert) return notFound(res, 'Certificado não encontrado ou já avaliado');
    return success(res, { certificado: cert, mensagem: 'Certificado aceito com sucesso' });
  } catch (err) {
    return error(res, err.message);
  }
}

async function rejeitar(req, res) {
  try {
    const { motivo = '' } = req.body;
    const cert = await svc.rejeitar(parseInt(req.params.id), req.user.id, motivo);
    if (!cert) return notFound(res, 'Certificado não encontrado ou já avaliado');
    return success(res, { certificado: cert, mensagem: 'Certificado rejeitado' });
  } catch (err) {
    return error(res, err.message);
  }
}

async function deletar(req, res) {
  try {
    const result = await svc.deletar(
      parseInt(req.params.id), req.user.id, req.user.role
    );
    if (!result) return notFound(res, 'Certificado não encontrado');
    return noContent(res);
  } catch (err) {
    return error(res, err.message, err.status || 400);
  }
}

module.exports = { listar, buscar, verificar, criar, aceitar, rejeitar, deletar };
