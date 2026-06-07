BEGIN;

create database if not exists ProjetoPI;

CREATE SCHEMA IF NOT EXISTS atividades_complementares;
SET search_path TO atividades_complementares;

-- SISTEMA INTEGRADO DE GESTÃO DE ATIVIDADES COMPLEMENTARES
-- PostgreSQL - Modelagem + Importação dos Dataset

-- LIMPEZA (executa em ordem inversa para respeitar FKs)

DROP TABLE IF EXISTS audit_logs          CASCADE;
DROP TABLE IF EXISTS notifications       CASCADE;
DROP TABLE IF EXISTS validations         CASCADE;
DROP TABLE IF EXISTS submission_files    CASCADE;
DROP TABLE IF EXISTS submissions         CASCADE;
DROP TABLE IF EXISTS course_activity_rules CASCADE;
DROP TABLE IF EXISTS categories          CASCADE;
DROP TABLE IF EXISTS course_coordinators CASCADE;
DROP TABLE IF EXISTS user_courses        CASCADE;
DROP TABLE IF EXISTS user_roles          CASCADE;
DROP TABLE IF EXISTS roles               CASCADE;
DROP TABLE IF EXISTS courses             CASCADE;
DROP TABLE IF EXISTS users               CASCADE;

-- Staging tables para deduplicação (limpas ao final)
DROP TABLE IF EXISTS stg_users       CASCADE;
DROP TABLE IF EXISTS stg_submissions CASCADE;

DROP TYPE IF EXISTS user_status_enum        CASCADE;
DROP TYPE IF EXISTS submission_status_enum  CASCADE;
DROP TYPE IF EXISTS validation_status_enum  CASCADE;
DROP TYPE IF EXISTS notification_type_enum  CASCADE;
DROP TYPE IF EXISTS file_type_enum          CASCADE;

-- Valores extraídos diretamente dos datasets
CREATE TYPE user_status_enum AS ENUM (
    'active',
    'inactive',
    'blocked'
);

CREATE TYPE submission_status_enum AS ENUM (
    'draft',
    'submitted',
    'under_review',
    'approved',
    'rejected',
    'returned_for_adjustment'
);

CREATE TYPE validation_status_enum AS ENUM (
    'approved',
    'rejected',
    'returned_for_adjustment'
);

CREATE TYPE notification_type_enum AS ENUM (
    'submission_created',
    'submission_updated',
    'submission_approved',
    'submission_rejected',
    'submission_returned',
    'system_alert'
);

CREATE TYPE file_type_enum AS ENUM (
    'pdf',
    'image',
    'other'
);

-- TABELA: users
CREATE TABLE users (
    id              BIGINT          PRIMARY KEY,
    full_name       VARCHAR(150)    NOT NULL,
    email           VARCHAR(150)    NOT NULL UNIQUE,
    password_hash   VARCHAR(255)    NOT NULL,
    phone           VARCHAR(25),
    cpf             VARCHAR(20),
    status          user_status_enum NOT NULL DEFAULT 'active',
    created_at      TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP,
    last_login_at   TIMESTAMP
);

-- Staging sem PRIMARY KEY para absorver o CSV bruto com duplicatas
CREATE TABLE stg_users (
    id            BIGINT,
    full_name     VARCHAR(150),
    email         VARCHAR(150),
    password_hash VARCHAR(255),
    phone         VARCHAR(25),
    cpf           VARCHAR(20),
    status        VARCHAR(20),
    created_at    TIMESTAMP,
    updated_at    TIMESTAMP,
    last_login_at TIMESTAMP
);

-- TABELA: roles
CREATE TABLE roles (
    id          BIGINT          PRIMARY KEY,
    name        VARCHAR(50)     NOT NULL UNIQUE,
    description VARCHAR(255)
);

-- TABELA: user_roles
CREATE TABLE user_roles (
    id          BIGINT      PRIMARY KEY,
    user_id     BIGINT      NOT NULL,
    role_id     BIGINT      NOT NULL,
    created_at  TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_user_roles_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,

    CONSTRAINT fk_user_roles_role
        FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,

    CONSTRAINT uq_user_role UNIQUE (user_id, role_id)
);

-- TABELA: courses
CREATE TABLE courses (
    id                      BIGINT          PRIMARY KEY,
    name                    VARCHAR(150)    NOT NULL,
    code                    VARCHAR(30)     NOT NULL UNIQUE,
    minimum_required_hours  INTEGER         NOT NULL DEFAULT 0,
    description             TEXT,
    is_active               BOOLEAN         NOT NULL DEFAULT TRUE,
    created_at              TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at              TIMESTAMP
);

-- TABELA: user_courses
CREATE TABLE user_courses (
    id              BIGINT  PRIMARY KEY,
    user_id         BIGINT  NOT NULL,
    course_id       BIGINT  NOT NULL,
    enrollment_date DATE    NOT NULL DEFAULT CURRENT_DATE,
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_user_courses_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,

    CONSTRAINT fk_user_courses_course
        FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,

    CONSTRAINT uq_user_course UNIQUE (user_id, course_id)
);

-- TABELA: course_coordinators
CREATE TABLE course_coordinators (
    id          BIGINT      PRIMARY KEY,
    user_id     BIGINT      NOT NULL,
    course_id   BIGINT      NOT NULL,
    assigned_at TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    is_active   BOOLEAN     NOT NULL DEFAULT TRUE,

    CONSTRAINT fk_course_coordinators_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,

    CONSTRAINT fk_course_coordinators_course
        FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,

    CONSTRAINT uq_course_coordinator UNIQUE (user_id, course_id)
);

-- TABELA: categories
CREATE TABLE categories (
    id          BIGINT          PRIMARY KEY,
    name        VARCHAR(100)    NOT NULL UNIQUE,
    description TEXT,
    is_active   BOOLEAN         NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- TABELA: course_activity_rules
CREATE TABLE course_activity_rules (
    id          BIGINT      PRIMARY KEY,
    course_id   BIGINT      NOT NULL,
    category_id BIGINT      NOT NULL,
    min_hours   INTEGER     NOT NULL DEFAULT 0,
    max_hours   INTEGER     NOT NULL DEFAULT 0,
    is_required BOOLEAN     NOT NULL DEFAULT FALSE,
    notes       TEXT,
    created_at  TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at  TIMESTAMP,

    CONSTRAINT fk_rules_course
        FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,

    CONSTRAINT fk_rules_category
        FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE,

    CONSTRAINT uq_course_category_rule UNIQUE (course_id, category_id)
);

-- TABELA: submissions
CREATE TABLE submissions (
    id                  BIGINT                  PRIMARY KEY,
    user_course_id      BIGINT                  NOT NULL,
    category_id         BIGINT                  NOT NULL,
    title               VARCHAR(200)            NOT NULL,
    description         TEXT,
    activity_date       DATE                    NOT NULL,
    submitted_at        TIMESTAMP               NOT NULL DEFAULT CURRENT_TIMESTAMP,
    requested_hours     NUMERIC(6,2)            NOT NULL,
    approved_hours      NUMERIC(6,2),
    status              submission_status_enum  NOT NULL DEFAULT 'submitted',
    institution_name    VARCHAR(150),
    certificate_number  VARCHAR(100),
    organizer_name      VARCHAR(150),
    created_at          TIMESTAMP               NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          TIMESTAMP,

    CONSTRAINT fk_submissions_user_course
        FOREIGN KEY (user_course_id) REFERENCES user_courses(id) ON DELETE CASCADE,

    CONSTRAINT fk_submissions_category
        FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT
);

-- Staging sem PRIMARY KEY para absorver o CSV bruto com duplicatas
CREATE TABLE stg_submissions (
    id                 BIGINT,
    user_course_id     BIGINT,
    category_id        BIGINT,
    title              VARCHAR(200),
    description        TEXT,
    activity_date      DATE,
    submitted_at       TIMESTAMP,
    requested_hours    NUMERIC(6,2),
    approved_hours     NUMERIC(6,2),
    status             VARCHAR(50),
    institution_name   VARCHAR(150),
    certificate_number VARCHAR(100),
    organizer_name     VARCHAR(150),
    created_at         TIMESTAMP,
    updated_at         TIMESTAMP
);

-- TABELA: submission_files
CREATE TABLE submission_files (
    id                  BIGINT          PRIMARY KEY,
    submission_id       BIGINT          NOT NULL,
    original_filename   VARCHAR(255)    NOT NULL,
    storage_path        VARCHAR(500)    NOT NULL,
    file_type           file_type_enum  NOT NULL DEFAULT 'pdf',
    mime_type           VARCHAR(100),
    file_size_kb        INTEGER,
    uploaded_at         TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ocr_extracted_text  TEXT,
    ocr_confidence      NUMERIC(5,2),

    CONSTRAINT fk_submission_files_submission
        FOREIGN KEY (submission_id) REFERENCES submissions(id) ON DELETE CASCADE
);

-- TABELA: validations
CREATE TABLE validations (
    id                  BIGINT                  PRIMARY KEY,
    submission_id       BIGINT                  NOT NULL,
    validator_user_id   BIGINT                  NOT NULL,
    validation_status   validation_status_enum  NOT NULL,
    previous_status     submission_status_enum,
    comment             TEXT,
    validated_at        TIMESTAMP               NOT NULL DEFAULT CURRENT_TIMESTAMP,
    approved_hours      NUMERIC(6,2),

    CONSTRAINT fk_validations_submission
        FOREIGN KEY (submission_id) REFERENCES submissions(id) ON DELETE CASCADE,

    CONSTRAINT fk_validations_validator
        FOREIGN KEY (validator_user_id) REFERENCES users(id) ON DELETE RESTRICT
);

-- TABELA: notifications
CREATE TABLE notifications (
    id              BIGINT                  PRIMARY KEY,
    user_id         BIGINT                  NOT NULL,
    submission_id   BIGINT,
    type            notification_type_enum  NOT NULL,
    title           VARCHAR(150)            NOT NULL,
    message         TEXT                    NOT NULL,
    sent_via_email  BOOLEAN                 NOT NULL DEFAULT TRUE,
    is_read         BOOLEAN                 NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMP               NOT NULL DEFAULT CURRENT_TIMESTAMP,
    read_at         TIMESTAMP,

    CONSTRAINT fk_notifications_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,

    CONSTRAINT fk_notifications_submission
        FOREIGN KEY (submission_id) REFERENCES submissions(id) ON DELETE SET NULL
);

-- TABELA: audit_logs
CREATE TABLE audit_logs (
    id          BIGINT      PRIMARY KEY,
    user_id     BIGINT,
    action      VARCHAR(100)    NOT NULL,
    entity_name VARCHAR(100)    NOT NULL,
    entity_id   BIGINT,
    details     JSONB,
    created_at  TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_audit_logs_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

-- ÍNDICES
CREATE INDEX idx_users_email                ON users(email);
CREATE INDEX idx_user_courses_user          ON user_courses(user_id);
CREATE INDEX idx_user_courses_course        ON user_courses(course_id);
CREATE INDEX idx_course_coordinators_user   ON course_coordinators(user_id);
CREATE INDEX idx_course_coordinators_course ON course_coordinators(course_id);
CREATE INDEX idx_rules_course               ON course_activity_rules(course_id);
CREATE INDEX idx_rules_category             ON course_activity_rules(category_id);
CREATE INDEX idx_submissions_user_course    ON submissions(user_course_id);
CREATE INDEX idx_submissions_category       ON submissions(category_id);
CREATE INDEX idx_submissions_status         ON submissions(status);
CREATE INDEX idx_submissions_activity_date  ON submissions(activity_date);
CREATE INDEX idx_submission_files_sub       ON submission_files(submission_id);
CREATE INDEX idx_validations_submission     ON validations(submission_id);
CREATE INDEX idx_validations_validator      ON validations(validator_user_id);
CREATE INDEX idx_notifications_user         ON notifications(user_id);
CREATE INDEX idx_notifications_submission   ON notifications(submission_id);
CREATE INDEX idx_audit_logs_user            ON audit_logs(user_id);
CREATE INDEX idx_audit_logs_entity          ON audit_logs(entity_name, entity_id);



-- VIEWS ÚTEIS
-- Visão resumida das submissões com dados do aluno e curso
CREATE OR REPLACE VIEW vw_submission_overview AS
SELECT
    s.id                AS submission_id,
    u.id                AS user_id,
    u.full_name         AS student_name,
    c.id                AS course_id,
    c.name              AS course_name,
    cat.name            AS category_name,
    s.title,
    s.requested_hours,
    s.approved_hours,
    s.status,
    s.activity_date,
    s.submitted_at
FROM submissions s
JOIN user_courses uc  ON uc.id  = s.user_course_id
JOIN users u          ON u.id   = uc.user_id
JOIN courses c        ON c.id   = uc.course_id
JOIN categories cat   ON cat.id = s.category_id;


-- Visão de progresso do aluno por curso
CREATE OR REPLACE VIEW vw_student_progress AS
SELECT
    u.id                        AS user_id,
    u.full_name,
    c.id                        AS course_id,
    c.name                      AS course_name,
    c.minimum_required_hours,
    COALESCE(SUM(s.approved_hours), 0) AS total_approved_hours,
    ROUND(
        (COALESCE(SUM(s.approved_hours), 0)
            / NULLIF(c.minimum_required_hours, 0)) * 100,
        2
    )                           AS progress_percentage
FROM user_courses uc
JOIN users   u   ON u.id  = uc.user_id
JOIN courses c   ON c.id  = uc.course_id
LEFT JOIN submissions s ON s.user_course_id = uc.id
GROUP BY u.id, u.full_name, c.id, c.name, c.minimum_required_hours;

-- IMPORTAÇÃO DOS DATASETS
-- Ordem respeita as dependências de chave estrangeira

-- 1. users — CSV tem 50 linhas duplicadas de id
--    Fluxo: COPY → stg_users → DISTINCT ON (id) → users
COPY stg_users (id, full_name, email, password_hash, phone, cpf,
                status, created_at, updated_at, last_login_at)
FROM 'C:\Users\user\OneDrive\Desktop\BancoV2\users.csv'
DELIMITER ',' CSV HEADER;

INSERT INTO users (id, full_name, email, password_hash, phone, cpf,
                   status, created_at, updated_at, last_login_at)
SELECT DISTINCT ON (id)
    id, full_name, email, password_hash, phone, cpf,
    status::user_status_enum, created_at, updated_at, last_login_at
FROM stg_users
WHERE id IS NOT NULL
ORDER BY id;

-- 2. roles — sem duplicatas, carga direta
COPY roles (id, name, description)
FROM 'C:\Users\user\OneDrive\Desktop\BancoV2\roles.csv'
DELIMITER ',' CSV HEADER;

-- 3. courses — sem duplicatas, carga direta
COPY courses (id, name, code, minimum_required_hours, description, is_active, created_at, updated_at)
FROM 'C:\Users\user\OneDrive\Desktop\BancoV2\courses.csv'
DELIMITER ',' CSV HEADER;

-- 4. categories — sem duplicatas, carga direta
COPY categories (id, name, description, is_active, created_at)
FROM 'C:\Users\user\OneDrive\Desktop\BancoV2\categories.csv'
DELIMITER ',' CSV HEADER;

-- 5. user_roles — sem duplicatas, carga direta
COPY user_roles (id, user_id, role_id, created_at)
FROM 'C:\Users\user\OneDrive\Desktop\BancoV2\user_roles.csv'
DELIMITER ',' CSV HEADER;

-- 6. user_courses — sem duplicatas, carga direta
COPY user_courses (id, user_id, course_id, enrollment_date, is_active, created_at)
FROM 'C:\Users\user\OneDrive\Desktop\BancoV2\user_courses.csv'
DELIMITER ',' CSV HEADER;

-- 7. course_coordinators — sem duplicatas, carga direta
COPY course_coordinators (id, user_id, course_id, assigned_at, is_active)
FROM 'C:\Users\user\OneDrive\Desktop\BancoV2\course_coordinators.csv'
DELIMITER ',' CSV HEADER;

-- 8. course_activity_rules — sem duplicatas, carga direta
COPY course_activity_rules (id, course_id, category_id, min_hours, max_hours, is_required, notes, created_at, updated_at)
FROM 'C:\Users\user\OneDrive\Desktop\BancoV2\course_activity_rules.csv'
DELIMITER ',' CSV HEADER;

-- 9. submissions — CSV tem 50 linhas duplicadas de id
--    Fluxo: COPY → stg_submissions → DISTINCT ON (id) → submissions
COPY stg_submissions (id, user_course_id, category_id, title, description,
                      activity_date, submitted_at, requested_hours, approved_hours,
                      status, institution_name, certificate_number,
                      organizer_name, created_at, updated_at)
FROM 'C:\Users\user\OneDrive\Desktop\BancoV2\submissions.csv'
DELIMITER ',' CSV HEADER;

INSERT INTO submissions (id, user_course_id, category_id, title, description,
                         activity_date, submitted_at, requested_hours, approved_hours,
                         status, institution_name, certificate_number,
                         organizer_name, created_at, updated_at)
SELECT DISTINCT ON (id)
    id, user_course_id, category_id, title, description,
    activity_date, submitted_at, requested_hours, approved_hours,
    status::submission_status_enum, institution_name, certificate_number,
    organizer_name, created_at, updated_at
FROM stg_submissions
WHERE id IS NOT NULL
ORDER BY id;

DROP TABLE stg_submissions;

-- 10. submission_files — sem duplicatas, carga direta
COPY submission_files (id, submission_id, original_filename, storage_path, file_type, mime_type, file_size_kb, uploaded_at, ocr_extracted_text, ocr_confidence)
FROM 'C:\Users\user\OneDrive\Desktop\BancoV2\submission_files.csv'
DELIMITER ',' CSV HEADER;

-- 11. validations — sem duplicatas, carga direta
COPY validations (id, submission_id, validator_user_id, validation_status, previous_status, comment, validated_at, approved_hours)
FROM 'C:\Users\user\OneDrive\Desktop\BancoV2\validations.csv'
DELIMITER ',' CSV HEADER;

-- 12. notifications — sem duplicatas, carga direta
COPY notifications (id, user_id, submission_id, type, title, message, sent_via_email, is_read, created_at, read_at)
FROM 'C:\Users\user\OneDrive\Desktop\BancoV2\notifications.csv'
DELIMITER ',' CSV HEADER;

-- 13. audit_logs — sem duplicatas, carga direta
COPY audit_logs (id, user_id, action, entity_name, entity_id, details, created_at)
FROM 'C:\Users\user\OneDrive\Desktop\BancoV2\audit_logs.csv'
DELIMITER ',' CSV HEADER;

-- VERIFICAÇÃO PÓS-IMPORTAÇÃO
SELECT 'users'                AS tabela, COUNT(*) AS registros FROM users
UNION ALL
SELECT 'roles',                           COUNT(*) FROM roles
UNION ALL
SELECT 'user_roles',                      COUNT(*) FROM user_roles
UNION ALL
SELECT 'courses',                         COUNT(*) FROM courses
UNION ALL
SELECT 'user_courses',                    COUNT(*) FROM user_courses
UNION ALL
SELECT 'course_coordinators',             COUNT(*) FROM course_coordinators
UNION ALL
SELECT 'categories',                      COUNT(*) FROM categories
UNION ALL
SELECT 'course_activity_rules',           COUNT(*) FROM course_activity_rules
UNION ALL
SELECT 'submissions',                     COUNT(*) FROM submissions
UNION ALL
SELECT 'submission_files',                COUNT(*) FROM submission_files
UNION ALL
SELECT 'validations',                     COUNT(*) FROM validations
UNION ALL
SELECT 'notifications',                   COUNT(*) FROM notifications
UNION ALL
SELECT 'audit_logs',                      COUNT(*) FROM audit_logs
ORDER BY tabela;


-- ACRECENTANDO O MACHINE LEARNING ==============================================================================================================================================


-- armazena frases automaticas, alertas e analises interpretativas
CREATE TABLE insights (
    id              BIGINT          PRIMARY KEY,
    perfil_destino  VARCHAR(50)     NOT NULL,
    referencia_tipo VARCHAR(50),
    referencia_id   BIGINT,
    tipo_insight    VARCHAR(50)     NOT NULL,
    titulo          VARCHAR(150)    NOT NULL,
    descricao       TEXT,
    nivel_alerta    VARCHAR(20),
    valor_numerico  NUMERIC(15,2),
    data_geracao    TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    is_read         BOOLEAN         NOT NULL DEFAULT FALSE,

    CONSTRAINT chk_nivel_alerta CHECK (nivel_alerta IN ('baixo', 'medio', 'alto', 'critico')),
    CONSTRAINT chk_perfil_destino CHECK (perfil_destino IN ('aluno', 'coordenador', 'superadmin'))
);

-- armazena sugestões automaticas baseadas em regras de negocio
CREATE TABLE recomendacoes (
    id              BIGINT          PRIMARY KEY,
    perfil_destino  VARCHAR(50)     NOT NULL,
    referencia_id   BIGINT          NOT NULL,
    titulo          VARCHAR(150)    NOT NULL,
    recomendacao    TEXT            NOT NULL,
    motivo          TEXT,
    prioridade      VARCHAR(20)     NOT NULL DEFAULT 'media',
    data_geracao    TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    data_execucao   TIMESTAMP,
    is_executed     BOOLEAN         NOT NULL DEFAULT FALSE,

    CONSTRAINT chk_prioridade CHECK (prioridade IN ('baixa', 'media', 'alta')),
    CONSTRAINT chk_perfil_destino_rec CHECK (perfil_destino IN ('aluno', 'coordenador', 'superadmin'))
);

-- armazena a pontuação e o nivel de risco de acordo com as horas do aluno
CREATE TABLE classificacao_risco (
    id                      BIGINT          PRIMARY KEY,
    aluno_id                BIGINT          NOT NULL,
    curso_id                BIGINT          NOT NULL,
    percentual_conclusao    NUMERIC(5,2),
    submissoes_pendentes    INTEGER         DEFAULT 0,
    submissoes_rejeitadas   INTEGER         DEFAULT 0,
    dias_sem_submeter       INTEGER,
    nivel_risco             VARCHAR(20)     NOT NULL,
    justificativa           TEXT,
    data_calculo            TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_risco_aluno
        FOREIGN KEY (aluno_id) REFERENCES users(id) ON DELETE CASCADE,

    CONSTRAINT fk_risco_curso
        FOREIGN KEY (curso_id) REFERENCES courses(id) ON DELETE CASCADE,

    CONSTRAINT chk_nivel_risco CHECK (nivel_risco IN ('baixo', 'medio', 'alto')),
    CONSTRAINT uq_risco_aluno_curso_data UNIQUE (aluno_id, curso_id, data_calculo)
);

-- log de auditoria para a execução de scripts analiticos e etls
CREATE TABLE execucoes_pipeline (
    id                      BIGINT          PRIMARY KEY,
    nome_pipeline           VARCHAR(100)    NOT NULL,
    status_execucao         VARCHAR(20)     NOT NULL,
    inicio_execucao         TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    fim_execucao            TIMESTAMP,
    quantidade_registros_processados INTEGER DEFAULT 0,
    mensagem                TEXT,

    CONSTRAINT chk_status_pipeline CHECK (status_execucao IN ('sucesso', 'parcial', 'falha', 'cancelado'))
);

-- indices pra otimizacao das novas tabelas
CREATE INDEX idx_insights_perfil ON insights(perfil_destino);
CREATE INDEX idx_insights_referencia ON insights(referencia_tipo, referencia_id);
CREATE INDEX idx_insights_alerta ON insights(nivel_alerta);
CREATE INDEX idx_recomendacoes_perfil ON recomendacoes(perfil_destino);
CREATE INDEX idx_recomendacoes_usuario ON recomendacoes(referencia_id);
CREATE INDEX idx_risco_aluno ON classificacao_risco(aluno_id);
CREATE INDEX idx_risco_nivel ON classificacao_risco(nivel_risco);
CREATE INDEX idx_pipeline_nome ON execucoes_pipeline(nome_pipeline);
CREATE INDEX idx_pipeline_status ON execucoes_pipeline(status_execucao);
CREATE INDEX idx_pipeline_data ON execucoes_pipeline(inicio_execucao);


-- SÓ O MACHINE LEARNNING =========================================================================================================================================================

COMMIT;