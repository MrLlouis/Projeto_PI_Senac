/**
 * Padrão de resposta da API
 */

function success(res, data = {}, statusCode = 200) {
  return res.status(statusCode).json({
    sucesso: true,
    ...data,
  });
}

function created(res, data = {}) {
  return success(res, data, 201);
}

function noContent(res) {
  return res.status(204).send();
}

function error(res, message, statusCode = 400, details = null) {
  const body = { sucesso: false, erro: message };
  if (details) body.detalhes = details;
  return res.status(statusCode).json(body);
}

function unauthorized(res, message = 'Não autorizado') {
  return error(res, message, 401);
}

function forbidden(res, message = 'Acesso negado') {
  return error(res, message, 403);
}

function notFound(res, message = 'Recurso não encontrado') {
  return error(res, message, 404);
}

function conflict(res, message = 'Conflito de dados') {
  return error(res, message, 409);
}

function serverError(res, message = 'Erro interno do servidor') {
  return error(res, message, 500);
}

module.exports = {
  success,
  created,
  noContent,
  error,
  unauthorized,
  forbidden,
  notFound,
  conflict,
  serverError,
};
