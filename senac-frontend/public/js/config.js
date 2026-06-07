// ────────────────────────────────────────────────────────────
// Configuração da API - Sistema de Certificados Senac
// CORRIGIDO: process.env não existe no browser
// ────────────────────────────────────────────────────────────

const CONFIG = {
  // Aponte para onde sua API estiver rodando.
  // Em produção, troque pelo domínio real (ex: https://api.senac.com.br/api)
  API_BASE_URL: (() => {
    // Browser no PC: http://localhost:8000 -> API em http://localhost:3000/api
    // Browser no celular: http://IP-DO-PC:8000 -> API em http://IP-DO-PC:3000/api
    // Front servido pela própria API: http://IP-DO-PC:3000 -> /api no mesmo host
    const { protocol, hostname, port, origin } = window.location;
    if (port === '3000') return `${origin}/api`;
    const apiPort = window.API_PORT || '3000';
    return `${protocol}//${hostname}:${apiPort}/api`;
  })(),

  ENDPOINTS: {
    AUTH: {
      LOGIN:    '/auth/login',
      REGISTER: '/auth/register',
      LOGOUT:   '/auth/logout',
      REFRESH:  '/auth/refresh'
    },
    USUARIOS: {
      LIST:   '/usuarios',
      GET:    (id) => `/usuarios/${id}`,
      CREATE: '/usuarios',
      UPDATE: (id) => `/usuarios/${id}`,
      DELETE: (id) => `/usuarios/${id}`
    },
    CERTIFICADOS: {
      LIST:   '/certificados',
      GET:    (id) => `/certificados/${id}`,
      CREATE: '/certificados',
      ACCEPT: (id) => `/certificados/${id}/aceitar`,
      REJECT: (id) => `/certificados/${id}/rejeitar`,
      DELETE: (id) => `/certificados/${id}`
    },
    CURSOS: {
      LIST: '/cursos',
      CREATE: '/cursos',
      GET:  (id) => `/cursos/${id}`,
      UPDATE: (id) => `/cursos/${id}`,
      DELETE: (id) => `/cursos/${id}`
    },
    MATRICULAS: {
      LIST: '/matriculas',
      GET:  (id) => `/matriculas/${id}`
    },
    DASHBOARD:    '/dashboard',
    HISTORICO:    '/historico',
    NOTIFICACOES: '/notificacoes'
  },

  TOKEN_EXPIRATION:         15,
  REFRESH_TOKEN_EXPIRATION: 10 * 60, // 10 horas em minutos

  STORAGE_KEYS: {
    ACCESS_TOKEN:  'accessToken',
    REFRESH_TOKEN: 'refreshToken',
    USER_ID:       'userId',
    USER_EMAIL:    'userEmail',
    USER_NOME:     'userName',
    USER_ROLE:     'userRole'
  }
};

export default CONFIG;
