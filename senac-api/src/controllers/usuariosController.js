const svc = require('../services/usuariosService');
const { success, created, noContent, error, notFound } = require('../utils/response');

async function listar(req, res) {
  try {
    const { page = 1, limit = 20, search = '', role = '' } = req.query;
    const result = await svc.listar({
      page: parseInt(page), limit: parseInt(limit), search, role,
    });
    return success(res, result);
  } catch (err) {
    return error(res, err.message);
  }
}

async function buscar(req, res) {
  try {
    const usuario = await svc.buscarPorId(parseInt(req.params.id));
    if (!usuario) return notFound(res, 'Usuário não encontrado');
    return success(res, { usuario });
  } catch (err) {
    return error(res, err.message);
  }
}

async function criar(req, res) {
  try {
    const usuario = await svc.criar(req.body);
    return created(res, { usuario });
  } catch (err) {
    return error(res, err.message, err.status || 400);
  }
}

async function atualizar(req, res) {
  try {
    const usuario = await svc.atualizar(parseInt(req.params.id), req.body);
    if (!usuario) return notFound(res, 'Usuário não encontrado');
    return success(res, { usuario });
  } catch (err) {
    return error(res, err.message, err.status || 400);
  }
}

async function deletar(req, res) {
  try {
    const id = parseInt(req.params.id);
    if (id === req.user.id) {
      return error(res, 'Você não pode apagar o próprio usuário logado', 403);
    }
    const alvo = await svc.buscarPorId(id);
    if (!alvo) return notFound(res, 'Usuário não encontrado');
    if (['super_admin', 'superadmin', 'admin'].includes(String(alvo.role).toLowerCase())) {
      return error(res, 'Usuários administradores são protegidos contra exclusão pela interface', 403);
    }

    // Super admin tenta apagar permanentemente; se houver vínculo no banco, o service desativa.
    // Outros perfis autorizados apenas desativam.
    let result;
    if (req.user.role === 'super_admin' && req.query.permanente === 'true') {
      result = await svc.deletarPermanente(id);
    } else {
      result = await svc.desativar(id);
    }
    if (!result) return notFound(res, 'Usuário não encontrado');
    return noContent(res);
  } catch (err) {
    return error(res, err.message, err.status || 400);
  }
}

// Aluno visualiza o próprio perfil
async function perfil(req, res) {
  try {
    const usuario = await svc.buscarPorId(req.user.id);
    if (!usuario) return notFound(res, 'Usuário não encontrado');
    return success(res, { usuario });
  } catch (err) {
    return error(res, err.message);
  }
}

module.exports = { listar, buscar, criar, atualizar, deletar, perfil };
