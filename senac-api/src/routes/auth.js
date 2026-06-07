const router  = require('express').Router();
const ctrl    = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');
const {
  validate, loginRules, registerRules,
} = require('../middleware/validation');

/**
 * @route  POST /api/auth/login
 * @desc   Autentica usuário e retorna JWT
 * @access Public
 */
router.post('/login', loginRules, validate, ctrl.login);

/**
 * @route  POST /api/auth/register
 * @desc   Registra novo usuário (auto-cadastro)
 * @access Public
 */
router.post('/register', registerRules, validate, ctrl.register);

/**
 * @route  POST /api/auth/refresh
 * @desc   Renova o access token com um refresh token
 * @access Public (Bearer refreshToken)
 */
router.post('/refresh', ctrl.refresh);

/**
 * @route  POST /api/auth/logout
 * @desc   Revoga os tokens do usuário autenticado
 * @access Private
 */
router.post('/logout', authenticate, ctrl.logout);

/**
 * @route  GET /api/auth/me
 * @desc   Retorna dados do usuário autenticado
 * @access Private
 */
router.get('/me', authenticate, ctrl.me);

module.exports = router;
