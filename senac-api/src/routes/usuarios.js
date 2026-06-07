const router = require('express').Router();
const ctrl   = require('../controllers/usuariosController');
const { authenticate, authorize, selfOrAdmin } = require('../middleware/auth');
const {
  validate, createUsuarioRules, updateUsuarioRules, paginationRules,
} = require('../middleware/validation');

// Todas as rotas requerem autenticação
router.use(authenticate);

/**
 * @route  GET /api/usuarios/perfil
 * @desc   Retorna o perfil do usuário logado
 * @access Private
 */
router.get('/perfil', ctrl.perfil);

/**
 * @route  GET /api/usuarios
 * @desc   Lista todos os usuários (admin)
 * @access Admin+
 */
router.get('/', authorize('coordenador', 'admin', 'super_admin'),
  paginationRules, validate, ctrl.listar);

/**
 * @route  GET /api/usuarios/:id
 * @desc   Busca usuário por ID
 * @access Self ou Admin+
 */
router.get('/:id', selfOrAdmin, ctrl.buscar);

/**
 * @route  POST /api/usuarios
 * @desc   Cria novo usuário (por admin)
 * @access Admin+
 */
router.post('/', authorize('coordenador', 'admin', 'super_admin'),
  createUsuarioRules, validate, ctrl.criar);

/**
 * @route  PUT /api/usuarios/:id
 * @desc   Atualiza dados de um usuário
 * @access Self ou Admin+
 */
router.put('/:id', selfOrAdmin, updateUsuarioRules, validate, ctrl.atualizar);

/**
 * @route  DELETE /api/usuarios/:id
 * @desc   Desativa (soft delete) ou deleta permanentemente
 * @access Admin+
 */
router.delete('/:id', authorize('coordenador', 'admin', 'super_admin'), ctrl.deletar);

module.exports = router;
