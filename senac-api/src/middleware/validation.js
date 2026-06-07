const { validationResult, body, param, query } = require('express-validator');
const { error } = require('../utils/response');

/**
 * Middleware que verifica erros do express-validator
 */
function validate(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return error(res, 'Dados inválidos', 422, errors.array());
  }
  next();
}

// ─── Auth ────────────────────────────────────────────────────────
const loginRules = [
  body('email').isEmail().normalizeEmail().withMessage('Email inválido'),
  body('senha').notEmpty().withMessage('Senha obrigatória'),
];

const registerRules = [
  body('nome').trim().notEmpty().withMessage('Nome obrigatório')
    .isLength({ min: 2, max: 150 }).withMessage('Nome entre 2 e 150 caracteres'),
  body('email').isEmail().normalizeEmail().withMessage('Email inválido'),
  body('senha').isLength({ min: 6 }).withMessage('Senha mínimo 6 caracteres'),
];

// ─── Usuários ────────────────────────────────────────────────────
const createUsuarioRules = [
  body('nome').trim().notEmpty().withMessage('Nome obrigatório'),
  body('email').isEmail().normalizeEmail().withMessage('Email inválido'),
  body('senha').optional().isLength({ min: 6 }).withMessage('Senha mínimo 6 caracteres'),
  body('role').optional()
    .isIn(['aluno', 'professor', 'coordenador', 'admin', 'super_admin'])
    .withMessage('Role inválida'),
  body('cpf').optional().matches(/^\d{3}\.\d{3}\.\d{3}-\d{2}$|^\d{11}$/)
    .withMessage('CPF inválido'),
  body('nascimento').optional().isISO8601().withMessage('Data de nascimento inválida'),
  body('coordenador_curso_id').optional({ nullable: true, checkFalsy: true }).isInt({ min: 1 }).withMessage('Turma vinculada inválida'),
  body('curso_id').optional({ nullable: true, checkFalsy: true }).isInt({ min: 1 }).withMessage('Turma vinculada inválida'),
];

const updateUsuarioRules = [
  param('id').isInt({ min: 1 }).withMessage('ID inválido'),
  body('nome').optional().trim().notEmpty(),
  body('email').optional().isEmail().normalizeEmail(),
  body('role').optional().isIn(['aluno', 'professor', 'coordenador', 'admin', 'super_admin']),
  body('coordenador_curso_id').optional({ nullable: true, checkFalsy: true }).isInt({ min: 1 }),
  body('curso_id').optional({ nullable: true, checkFalsy: true }).isInt({ min: 1 }),
];

// ─── Certificados ────────────────────────────────────────────────
const certIdRule = [
  param('id').isInt({ min: 1 }).withMessage('ID inválido'),
];

const rejeitarCertRules = [
  ...certIdRule,
  body('motivo').optional().trim().isLength({ max: 500 })
    .withMessage('Motivo máximo 500 caracteres'),
];

// ─── Paginação ───────────────────────────────────────────────────
const paginationRules = [
  query('page').optional().isInt({ min: 1 }).withMessage('page deve ser inteiro >= 1'),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('limit entre 1 e 100'),
];

module.exports = {
  validate,
  loginRules,
  registerRules,
  createUsuarioRules,
  updateUsuarioRules,
  certIdRule,
  rejeitarCertRules,
  paginationRules,
};
