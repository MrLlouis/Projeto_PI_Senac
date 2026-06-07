const router = require('express').Router();
const ctrl = require('../controllers/mobileController');
const authCtrl = require('../controllers/authController');
const { authenticate, authorize } = require('../middleware/auth');
const { uploadCertificado, normalizeUploadedFile, handleUploadError } = require('../middleware/upload');

// Rotas públicas do app mobile
router.get('/health', (_req, res) => res.json({ sucesso: true, status: 'ok', modulo: 'mobile' }));
router.get('/ping', (req, res) => res.json({ sucesso: true, status: 'online', modulo: 'mobile', apiBaseUrl: `${req.protocol}://${req.get('host')}/api/mobile`, timestamp: new Date().toISOString() }));
router.post('/auth/login', ctrl.login);
router.post('/login', ctrl.login);
router.post('/auth/register', ctrl.cadastroAluno);
router.post('/register', ctrl.cadastroAluno);
router.post('/alunos', ctrl.cadastroAluno);
router.post('/auth/refresh', authCtrl.refresh);

// Público para o app preencher selects antes do cadastro/login.
router.get('/cursos', ctrl.cursos);
router.get('/turmas', ctrl.cursos);

function uploadMobileCertificado(req, res, next) {
  return ctrl.uploadCertificado(req, res, next);
}

const uploadMiddlewares = [
  authorize('aluno'),
  uploadCertificado,
  normalizeUploadedFile,
  handleUploadError,
  uploadMobileCertificado,
];

// A partir daqui, precisa de Authorization: Bearer <accessToken>
router.use(authenticate);

// O mobile é pensado para aluno. Mantém os endpoints fechados para evitar coordenador usando fluxo errado.
router.post('/auth/logout', authCtrl.logout);
router.get('/me', authorize('aluno'), ctrl.me);
router.get('/matriculas', authorize('aluno'), ctrl.minhasMatriculas);
router.post('/matriculas', authorize('aluno'), ctrl.vincularCurso);
router.get('/certificados', authorize('aluno'), ctrl.meusCertificados);
router.get('/historico-certificados', authorize('aluno'), ctrl.historicoCertificados);
router.get('/horas', authorize('aluno'), ctrl.minhasHoras);
router.get('/resumo-horas', authorize('aluno'), ctrl.minhasHoras);
router.post('/certificados/upload', ...uploadMiddlewares);
router.post('/certificados', ...uploadMiddlewares);
router.post('/upload-certificado', ...uploadMiddlewares);
router.post('/upload', ...uploadMiddlewares);
router.get('/notificacoes', authorize('aluno'), ctrl.notificacoes);
router.patch('/notificacoes/lidas', authorize('aluno'), ctrl.marcarNotificacoesLidas);

module.exports = router;
