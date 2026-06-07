require('dotenv').config();
const { pool } = require('./database');

const SQL_MIGRATIONS = `
-- ──────────────────────────────────────────────────────────────────
-- SENAC - Sistema de Certificados
-- Migrations v1.0.0
-- ──────────────────────────────────────────────────────────────────

-- Extensões
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";   -- busca textual fuzzy

-- ─── Tabela: usuarios ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS usuarios (
  id            SERIAL PRIMARY KEY,
  uuid          UUID DEFAULT uuid_generate_v4() NOT NULL UNIQUE,
  nome          VARCHAR(150) NOT NULL,
  email         VARCHAR(200) NOT NULL UNIQUE,
  senha_hash    VARCHAR(255) NOT NULL,
  cpf           VARCHAR(14) UNIQUE,
  telefone      VARCHAR(20),
  cep           VARCHAR(9),
  endereco      VARCHAR(255),
  numero        VARCHAR(20),
  complemento   VARCHAR(100),
  cidade        VARCHAR(100),
  estado        CHAR(2),
  nascimento    DATE,
  role          VARCHAR(30) NOT NULL DEFAULT 'aluno'
                  CHECK (role IN ('aluno', 'professor', 'coordenador', 'admin', 'super_admin')),
  ativo         BOOLEAN NOT NULL DEFAULT TRUE,
  avatar_url    VARCHAR(500),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_usuarios_email   ON usuarios (email);
CREATE INDEX IF NOT EXISTS idx_usuarios_cpf     ON usuarios (cpf);
CREATE INDEX IF NOT EXISTS idx_usuarios_role    ON usuarios (role);
CREATE INDEX IF NOT EXISTS idx_usuarios_nome_trgm ON usuarios USING gin (nome gin_trgm_ops);

-- Compatibilidade com bancos já criados antes do papel coordenador
-- Esta migration precisa ser idempotente: pode rodar várias vezes sem quebrar.
-- Bancos antigos podem ter a constraint de role com nome gerado automaticamente
-- ou com o nome padrão usuarios_role_check. Por isso removemos primeiro todas
-- as constraints CHECK da coluna role e recriamos apenas uma versão atualizada.
DO $$
DECLARE
  constraint_record RECORD;
BEGIN
  FOR constraint_record IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE t.relname = 'usuarios'
      AND n.nspname = current_schema()
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%role%'
  LOOP
    EXECUTE format('ALTER TABLE usuarios DROP CONSTRAINT IF EXISTS %I', constraint_record.conname);
  END LOOP;

  ALTER TABLE usuarios
    ADD CONSTRAINT usuarios_role_check
    CHECK (role IN ('aluno', 'professor', 'coordenador', 'admin', 'super_admin'));
END $$;


-- ─── Tabela: refresh_tokens ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id          SERIAL PRIMARY KEY,
  token       TEXT NOT NULL UNIQUE,
  usuario_id  INT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  expires_at  TIMESTAMPTZ NOT NULL,
  revogado    BOOLEAN NOT NULL DEFAULT FALSE,
  ip_address  INET,
  user_agent  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rt_token       ON refresh_tokens (token);
CREATE INDEX IF NOT EXISTS idx_rt_usuario_id  ON refresh_tokens (usuario_id);

-- ─── Tabela: cursos ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS cursos (
  id           SERIAL PRIMARY KEY,
  codigo       VARCHAR(30) NOT NULL UNIQUE,
  nome         VARCHAR(200) NOT NULL,
  descricao    TEXT,
  carga_horaria INT,          -- horas
  categoria    VARCHAR(100),
  ativo        BOOLEAN NOT NULL DEFAULT TRUE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── Tabela: matriculas ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS matriculas (
  id           SERIAL PRIMARY KEY,
  usuario_id   INT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  curso_id     INT NOT NULL REFERENCES cursos(id)   ON DELETE RESTRICT,
  status       VARCHAR(30) NOT NULL DEFAULT 'ativa'
                 CHECK (status IN ('ativa', 'concluida', 'cancelada', 'trancada')),
  data_inicio  DATE NOT NULL DEFAULT CURRENT_DATE,
  data_fim     DATE,
  nota_final   NUMERIC(4,2),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (usuario_id, curso_id)
);

CREATE INDEX IF NOT EXISTS idx_matriculas_usuario ON matriculas (usuario_id);
CREATE INDEX IF NOT EXISTS idx_matriculas_curso   ON matriculas (curso_id);
CREATE INDEX IF NOT EXISTS idx_matriculas_status  ON matriculas (status);

-- ─── Tabela: certificados ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS certificados (
  id              SERIAL PRIMARY KEY,
  uuid            UUID DEFAULT uuid_generate_v4() NOT NULL UNIQUE,
  usuario_id      INT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  matricula_id    INT REFERENCES matriculas(id) ON DELETE SET NULL,
  curso_id        INT REFERENCES cursos(id) ON DELETE SET NULL,
  titulo          VARCHAR(255) NOT NULL,
  descricao       TEXT,
  arquivo_nome    VARCHAR(255),
  arquivo_path    VARCHAR(500),
  arquivo_url     VARCHAR(500),
  arquivo_size    INT,            -- bytes
  arquivo_mimetype VARCHAR(100),
  carga_horaria   INT NOT NULL DEFAULT 0, -- horas aprovadas quando o certificado for aceito
  status          VARCHAR(30) NOT NULL DEFAULT 'pendente'
                    CHECK (status IN ('pendente', 'aceito', 'rejeitado', 'expirado')),
  motivo_rejeicao TEXT,
  avaliado_por    INT REFERENCES usuarios(id) ON DELETE SET NULL,
  avaliado_em     TIMESTAMPTZ,
  data_emissao    DATE,
  data_validade   DATE,
  codigo_verificacao VARCHAR(50) UNIQUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cert_usuario  ON certificados (usuario_id);
CREATE INDEX IF NOT EXISTS idx_cert_status   ON certificados (status);
CREATE INDEX IF NOT EXISTS idx_cert_curso    ON certificados (curso_id);
CREATE INDEX IF NOT EXISTS idx_cert_codigo   ON certificados (codigo_verificacao);

-- Vínculo opcional entre coordenador e turma/curso.
-- Mantém compatibilidade com bancos antigos e permite que o Super Admin
-- cadastre um coordenador já vinculado a uma turma.
ALTER TABLE usuarios
  ADD COLUMN IF NOT EXISTS coordenador_curso_id INT REFERENCES cursos(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_usuarios_coord_curso ON usuarios (coordenador_curso_id);



-- ─── Compatibilidade forte com bancos antigos ───────────────────
-- CREATE TABLE IF NOT EXISTS não adiciona colunas em tabelas já existentes.
-- Então garantimos aqui todas as colunas usadas pelas rotas atuais.
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS uuid UUID DEFAULT uuid_generate_v4();
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS nome VARCHAR(150);
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS email VARCHAR(200);
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS senha_hash VARCHAR(255);
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS cpf VARCHAR(14);
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS telefone VARCHAR(20);
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS cep VARCHAR(9);
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS endereco VARCHAR(255);
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS numero VARCHAR(20);
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS complemento VARCHAR(100);
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS cidade VARCHAR(100);
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS estado CHAR(2);
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS nascimento DATE;
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS role VARCHAR(30) DEFAULT 'aluno';
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS ativo BOOLEAN DEFAULT TRUE;
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS avatar_url VARCHAR(500);
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS coordenador_curso_id INT;

UPDATE usuarios SET uuid = uuid_generate_v4() WHERE uuid IS NULL;
UPDATE usuarios SET role = 'aluno' WHERE role IS NULL;
UPDATE usuarios SET ativo = TRUE WHERE ativo IS NULL;
UPDATE usuarios SET created_at = NOW() WHERE created_at IS NULL;
UPDATE usuarios SET updated_at = NOW() WHERE updated_at IS NULL;

ALTER TABLE cursos ADD COLUMN IF NOT EXISTS codigo VARCHAR(30);
ALTER TABLE cursos ADD COLUMN IF NOT EXISTS nome VARCHAR(200);
ALTER TABLE cursos ADD COLUMN IF NOT EXISTS descricao TEXT;
ALTER TABLE cursos ADD COLUMN IF NOT EXISTS carga_horaria INT;
ALTER TABLE cursos ADD COLUMN IF NOT EXISTS categoria VARCHAR(100);
ALTER TABLE cursos ADD COLUMN IF NOT EXISTS ativo BOOLEAN DEFAULT TRUE;
ALTER TABLE cursos ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE cursos ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

UPDATE cursos SET codigo = 'TURMA-' || id::text WHERE codigo IS NULL OR codigo = '';
UPDATE cursos SET ativo = TRUE WHERE ativo IS NULL;
UPDATE cursos SET created_at = NOW() WHERE created_at IS NULL;
UPDATE cursos SET updated_at = NOW() WHERE updated_at IS NULL;

-- Remove duplicidade acidental antes de criar índices únicos.
-- Mantém o menor id como registro principal.
DELETE FROM cursos a USING cursos b
WHERE a.id > b.id AND a.codigo = b.codigo;

CREATE UNIQUE INDEX IF NOT EXISTS idx_usuarios_uuid_unique ON usuarios (uuid);
CREATE UNIQUE INDEX IF NOT EXISTS idx_usuarios_email_unique ON usuarios (email);
CREATE UNIQUE INDEX IF NOT EXISTS idx_cursos_codigo_unique ON cursos (codigo);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'usuarios_coordenador_curso_id_fkey'
  ) THEN
    ALTER TABLE usuarios
      ADD CONSTRAINT usuarios_coordenador_curso_id_fkey
      FOREIGN KEY (coordenador_curso_id) REFERENCES cursos(id) ON DELETE SET NULL;
  END IF;
END $$;


-- Campos usados pelo mobile para cálculo de horas dos certificados.
ALTER TABLE certificados ADD COLUMN IF NOT EXISTS carga_horaria INT DEFAULT 0;
UPDATE certificados SET carga_horaria = 0 WHERE carga_horaria IS NULL;

-- ─── Tabela: historico_atividades ────────────────────────────────
CREATE TABLE IF NOT EXISTS historico_atividades (
  id           SERIAL PRIMARY KEY,
  usuario_id   INT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  tipo         VARCHAR(50) NOT NULL,   -- 'login', 'upload_cert', 'cert_aceito', etc.
  descricao    TEXT,
  referencia_id INT,                   -- id do recurso relacionado
  referencia_tipo VARCHAR(50),         -- 'certificado', 'matricula', etc.
  ip_address   INET,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_hist_usuario   ON historico_atividades (usuario_id);
CREATE INDEX IF NOT EXISTS idx_hist_tipo      ON historico_atividades (tipo);
CREATE INDEX IF NOT EXISTS idx_hist_created   ON historico_atividades (created_at DESC);

-- ─── Tabela: notificacoes ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS notificacoes (
  id           SERIAL PRIMARY KEY,
  usuario_id   INT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  titulo       VARCHAR(255) NOT NULL,
  mensagem     TEXT NOT NULL,
  tipo         VARCHAR(30) DEFAULT 'info'
                 CHECK (tipo IN ('info', 'sucesso', 'aviso', 'erro')),
  lida         BOOLEAN NOT NULL DEFAULT FALSE,
  link         VARCHAR(500),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notif_usuario ON notificacoes (usuario_id);
CREATE INDEX IF NOT EXISTS idx_notif_lida    ON notificacoes (lida);

-- ─── Trigger: updated_at automático ─────────────────────────────
CREATE OR REPLACE FUNCTION trigger_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['usuarios','cursos','matriculas','certificados']
  LOOP
    EXECUTE format(
      'DROP TRIGGER IF EXISTS set_updated_at ON %I;
       CREATE TRIGGER set_updated_at BEFORE UPDATE ON %I
       FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();', t, t);
  END LOOP;
END;
$$;
`;

async function migrate() {
  const client = await pool.connect();
  try {
    console.log('🔄  Executando migrations...');
    await client.query(SQL_MIGRATIONS);
    console.log('✅  Migrations aplicadas com sucesso!');
  } catch (err) {
    console.error('❌  Erro nas migrations:', err.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

migrate();
