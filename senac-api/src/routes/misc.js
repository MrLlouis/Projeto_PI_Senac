const router = require('express').Router();
const ctrl   = require('../controllers/miscController');
const { authenticate, authorize } = require('../middleware/auth');
const { query }  = require('../config/database');
const { error, noContent } = require('../utils/response');

router.use(authenticate);

// ─── Dashboard ─────────────────────────────────────────
/**
 * @route  GET /api/dashboard
 * @access Private
 */
router.get('/dashboard', ctrl.dashboard);

// ─── Histórico ─────────────────────────────────────────
/**
 * @route  GET /api/historico
 * @access Private (aluno vê o próprio; admin vê tudo)
 */
router.get('/historico', ctrl.historico);

// ─── Notificações ──────────────────────────────────────
/**
 * @route  GET /api/notificacoes
 * @access Private
 */
router.get('/notificacoes', ctrl.listarNotificacoes);

/**
 * @route  PATCH /api/notificacoes/:id/lida
 *         PATCH /api/notificacoes/todas/lida
 * @access Private
 */
router.patch('/notificacoes/:id/lida', ctrl.marcarLida);

// ─── Cursos ────────────────────────────────────────────
/**
 * @route  GET /api/cursos
 * @access Private
 */
router.get('/cursos', ctrl.listarCursos);
router.get('/turmas', ctrl.listarCursos);

/**
 * @route  POST /api/cursos
 * @desc   Cria uma turma/curso no banco
 * @access Coordenador+
 */
router.post('/cursos', authorize('coordenador', 'admin', 'super_admin'), ctrl.criarCurso);
router.post('/turmas', authorize('coordenador', 'admin', 'super_admin'), ctrl.criarCurso);

/**
 * @route  GET /api/cursos/:id
 * @access Private
 */
router.get('/cursos/:id', ctrl.buscarCurso);
router.get('/turmas/:id', ctrl.buscarCurso);

router.put('/cursos/:id', authorize('admin', 'super_admin'), ctrl.atualizarCurso);
router.put('/turmas/:id', authorize('admin', 'super_admin'), ctrl.atualizarCurso);
router.delete('/cursos/:id', authorize('admin', 'super_admin'), ctrl.apagarCurso);
router.delete('/turmas/:id', authorize('admin', 'super_admin'), ctrl.apagarCurso);

// ─── Matrículas ────────────────────────────────────────
/**
 * @route  GET /api/matriculas
 * @access Private (aluno vê as próprias; admin vê todas)
 */
router.get('/matriculas', ctrl.listarMatriculas);

/**
 * @route  DELETE /api/historico
 * @desc   Remove registros de histórico por IDs (admin) — operação de limpeza
 * @access Admin+
 */
router.delete('/historico',
  authorize('coordenador', 'admin', 'super_admin'),
  async (req, res) => {
    const { ids } = req.body; // array de IDs
    if (!Array.isArray(ids) || !ids.length) {
      return error(res, 'Informe um array de ids', 422);
    }
    try {
      await query(
        `DELETE FROM historico_atividades WHERE id = ANY($1::int[])`,
        [ids]
      );
      return noContent(res);
    } catch (err) {
      return error(res, err.message);
    }
  }
);

module.exports = router;
