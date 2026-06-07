const { query } = require('../config/database');

/**
 * Retorna métricas e gráficos para o dashboard
 * - Admin/Super Admin: visão geral do sistema
 * - Aluno: visão dos próprios dados
 */
async function getDashboard(userId, role) {
  if (['coordenador', 'admin', 'super_admin'].includes(role)) {
    return _dashboardAdmin();
  }
  return _dashboardAluno(userId);
}

async function _dashboardAdmin() {
  const [totais, certPorStatus, certPorMes, ultimosCerts] = await Promise.all([
    query(`
      SELECT
        (SELECT COUNT(*) FROM usuarios WHERE ativo = TRUE)        AS total_usuarios,
        (SELECT COUNT(*) FROM usuarios WHERE role = 'aluno' AND ativo = TRUE) AS total_alunos,
        (SELECT COUNT(*) FROM usuarios WHERE role = 'coordenador' AND ativo = TRUE) AS total_coordenadores,
        (SELECT COUNT(*) FROM certificados)                       AS total_certs,
        (SELECT COUNT(*) FROM certificados WHERE status='pendente')  AS certs_pendentes,
        (SELECT COUNT(*) FROM certificados WHERE status='aceito')    AS certs_aceitos,
        (SELECT COUNT(*) FROM certificados WHERE status='rejeitado') AS certs_rejeitados,
        (SELECT COUNT(*) FROM cursos WHERE ativo = TRUE)          AS total_cursos,
        (SELECT COUNT(*) FROM matriculas WHERE status = 'ativa')  AS matriculas_ativas
    `),
    query(`
      SELECT status, COUNT(*) AS total
      FROM certificados
      GROUP BY status
      ORDER BY total DESC
    `),
    query(`
      SELECT TO_CHAR(created_at, 'Mon/YY') AS mes,
             COUNT(*) AS total
      FROM certificados
      WHERE created_at >= NOW() - INTERVAL '6 months'
      GROUP BY TO_CHAR(created_at, 'Mon/YY'), DATE_TRUNC('month', created_at)
      ORDER BY DATE_TRUNC('month', created_at)
    `),
    query(`
      SELECT c.id, c.titulo, c.status, c.created_at,
             u.nome AS usuario_nome, cu.nome AS curso_nome
      FROM certificados c
      JOIN usuarios u ON u.id = c.usuario_id
      LEFT JOIN cursos cu ON cu.id = c.curso_id
      ORDER BY c.created_at DESC
      LIMIT 5
    `),
  ]);

  return {
    metricas: totais.rows[0],
    graficos: {
      certPorStatus: certPorStatus.rows,
      certPorMes:    certPorMes.rows,
    },
    ultimosCertificados: ultimosCerts.rows,
  };
}

async function _dashboardAluno(userId) {
  const [metricas, historico] = await Promise.all([
    query(`
      SELECT
        (SELECT COUNT(*) FROM certificados WHERE usuario_id=$1)                    AS total_certs,
        (SELECT COUNT(*) FROM certificados WHERE usuario_id=$1 AND status='aceito') AS certs_aceitos,
        (SELECT COUNT(*) FROM certificados WHERE usuario_id=$1 AND status='pendente') AS certs_pendentes,
        (SELECT COUNT(*) FROM matriculas   WHERE usuario_id=$1 AND status='ativa')  AS matriculas_ativas
    `, [userId]),
    query(`
      SELECT h.tipo, h.descricao, h.created_at
      FROM historico_atividades h
      WHERE h.usuario_id = $1
      ORDER BY h.created_at DESC
      LIMIT 10
    `, [userId]),
  ]);

  return {
    metricas: metricas.rows[0],
    historico: historico.rows,
  };
}

module.exports = { getDashboard };
