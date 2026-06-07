const router = require('express').Router();
const ctrl   = require('../controllers/certificadosController');
const { authenticate, authorize } = require('../middleware/auth');
const { upload, uploadCertificado, normalizeUploadedFile, handleUploadError } = require('../middleware/upload');
const { validate, certIdRule, rejeitarCertRules, paginationRules } = require('../middleware/validation');

/**
 * @route  GET /api/certificados/verificar/:codigo
 * @desc   Verifica autenticidade de um certificado pelo código público
 * @access Public
 */
router.get('/verificar/:codigo', ctrl.verificar);

// Demais rotas requerem autenticação
router.use(authenticate);

/**
 * @route  GET /api/certificados
 * @desc   Lista certificados (aluno vê os próprios; admin vê todos)
 * @access Private
 */
router.get('/', paginationRules, validate, ctrl.listar);

/**
 * @route  POST /api/certificados
 * @desc   Envia um novo certificado (upload de arquivo)
 * @access Private
 */
router.post('/',
  // Compatível com web e Expo/mobile: aceita arquivo, file ou certificate.
  uploadCertificado,
  normalizeUploadedFile,
  handleUploadError,
  ctrl.criar
);

/**
 * @route  POST /api/certificados/upload
 * @desc   Endpoint compatível com mobile. Aceita campo arquivo, certificate ou file.
 * @access Aluno autenticado
 */
router.post('/upload',
  uploadCertificado,
  normalizeUploadedFile,
  handleUploadError,
  ctrl.criar
);

/**
 * @route  GET /api/certificados/:id
 * @desc   Busca certificado por ID
 * @access Private
 */
router.get('/:id', certIdRule, validate, ctrl.buscar);

/**
 * @route  PATCH /api/certificados/:id/aceitar
 * @desc   Aceita um certificado pendente
 * @access Admin+
 */
router.patch('/:id/aceitar',
  authorize('coordenador', 'admin', 'super_admin'),
  certIdRule, validate,
  ctrl.aceitar
);

/**
 * @route  PATCH /api/certificados/:id/rejeitar
 * @desc   Rejeita um certificado pendente com motivo opcional
 * @access Admin+
 */
router.patch('/:id/rejeitar',
  authorize('coordenador', 'admin', 'super_admin'),
  rejeitarCertRules, validate,
  ctrl.rejeitar
);

/**
 * @route  DELETE /api/certificados/:id
 * @desc   Remove um certificado
 * @access Owner ou Admin+
 */
router.delete('/:id', certIdRule, validate, ctrl.deletar);

module.exports = router;
