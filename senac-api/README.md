# 🎓 Senac API — Sistema de Certificados

API RESTful para o sistema de gerenciamento e validação de certificados do Senac.  
**Stack:** Node.js · Express · PostgreSQL · JWT · Multer · Bcrypt

---

## 📦 Instalação

```bash
# 1. Entre na pasta
cd senac-api

# 2. Instale dependências
npm install

# 3. Configure variáveis de ambiente
cp .env.example .env
# Edite .env com suas credenciais do PostgreSQL e chaves JWT

# 4. Crie as tabelas no banco
npm run migrate

# 5. Popule com dados iniciais (opcional)
npm run seed

# 6. Inicie o servidor
npm run dev        # desenvolvimento (nodemon)
npm start          # produção
```

---

## 🗃️ Banco de Dados

Crie o banco antes de rodar o migrate:

```sql
CREATE DATABASE senac_certificados;
```

O `migrate` cria todas as tabelas automaticamente.

---

## 🔐 Autenticação

A API usa **JWT Bearer Token**. Inclua o header em todas as rotas protegidas:

```
Authorization: Bearer <accessToken>
```

- **Access Token** expira em **15 minutos**
- **Refresh Token** expira em **10 horas** (renova automaticamente via `/auth/refresh`)

---

## 📋 Endpoints

### Health

| Método | Rota      | Descrição         | Auth |
|--------|-----------|-------------------|------|
| GET    | `/health` | Status da API     | —    |

---

### 🔑 Autenticação — `/api/auth`

| Método | Rota               | Descrição                  | Auth    |
|--------|--------------------|----------------------------|---------|
| POST   | `/auth/login`      | Login (email + senha)      | —       |
| POST   | `/auth/register`   | Cadastro de novo usuário   | —       |
| POST   | `/auth/refresh`    | Renova o access token      | Bearer refreshToken |
| POST   | `/auth/logout`     | Logout (revoga tokens)     | ✅      |
| GET    | `/auth/me`         | Dados do usuário logado    | ✅      |

**Corpo do login:**
```json
{ "email": "joao@email.com", "senha": "Senha123" }
```

**Resposta do login:**
```json
{
  "sucesso": true,
  "accessToken": "eyJ...",
  "refreshToken": "eyJ...",
  "usuario": { "id": 1, "nome": "João", "email": "...", "role": "aluno" }
}
```

---

### 👤 Usuários — `/api/usuarios`

| Método | Rota              | Descrição                     | Auth     | Role        |
|--------|-------------------|-------------------------------|----------|-------------|
| GET    | `/usuarios/perfil`| Perfil do usuário logado      | ✅       | qualquer    |
| GET    | `/usuarios`       | Lista todos os usuários       | ✅       | admin+      |
| GET    | `/usuarios/:id`   | Busca usuário por ID          | ✅       | self/admin+ |
| POST   | `/usuarios`       | Cria usuário (por admin)      | ✅       | admin+      |
| PUT    | `/usuarios/:id`   | Atualiza dados do usuário     | ✅       | self/admin+ |
| DELETE | `/usuarios/:id`   | Desativa (ou deleta com ?permanente=true) | ✅ | admin+ |

**Query params para GET /usuarios:**
- `page` (padrão: 1)
- `limit` (padrão: 20, máx: 100)
- `search` (filtra por nome ou email)
- `role` (aluno | professor | admin | super_admin)

---

### 📜 Certificados — `/api/certificados`

| Método | Rota                          | Descrição                  | Auth | Role       |
|--------|-------------------------------|----------------------------|------|------------|
| GET    | `/certificados/verificar/:cod`| Verifica autenticidade     | —    | público    |
| GET    | `/certificados`               | Lista certificados         | ✅   | qualquer*  |
| GET    | `/certificados/:id`           | Busca certificado por ID   | ✅   | qualquer*  |
| POST   | `/certificados`               | Envia certificado (upload) | ✅   | qualquer   |
| PATCH  | `/certificados/:id/aceitar`   | Aceita certificado         | ✅   | admin+     |
| PATCH  | `/certificados/:id/rejeitar`  | Rejeita certificado        | ✅   | admin+     |
| DELETE | `/certificados/:id`           | Remove certificado         | ✅   | owner/admin|

*Aluno vê apenas os próprios; admin vê todos.

**Upload de certificado** (multipart/form-data):
```
POST /api/certificados
Content-Type: multipart/form-data

arquivo:  <file>      (PDF, JPG, PNG, WEBP — máx 10MB)
titulo:   "Cert Web"
descricao: "..."
curso_id: 1           (opcional)
```

**Query params para GET /certificados:**
- `page`, `limit`
- `status` (pendente | aceito | rejeitado | expirado)
- `usuario_id` (admin only)
- `curso_id`

**Rejeitar com motivo:**
```json
{ "motivo": "Documento ilegível ou inválido" }
```

---

### 📊 Dashboard — `/api/dashboard`

| Método | Rota          | Descrição                      | Auth |
|--------|---------------|--------------------------------|------|
| GET    | `/dashboard`  | Métricas e gráficos            | ✅   |

Admins recebem visão geral do sistema; alunos recebem seus próprios dados.

---

### 📅 Histórico — `/api/historico`

| Método | Rota         | Descrição                      | Auth |
|--------|--------------|--------------------------------|------|
| GET    | `/historico` | Atividades do usuário/sistema  | ✅   |

---

### 🔔 Notificações — `/api/notificacoes`

| Método | Rota                        | Descrição                | Auth |
|--------|-----------------------------|--------------------------|------|
| GET    | `/notificacoes`             | Lista notificações       | ✅   |
| PATCH  | `/notificacoes/:id/lida`    | Marca como lida          | ✅   |
| PATCH  | `/notificacoes/todas/lida`  | Marca todas como lidas   | ✅   |

---

### 📚 Cursos — `/api/cursos`

| Método | Rota         | Descrição              | Auth |
|--------|--------------|------------------------|------|
| GET    | `/cursos`    | Lista cursos ativos    | ✅   |
| GET    | `/cursos/:id`| Busca curso por ID     | ✅   |

---

### 📋 Matrículas — `/api/matriculas`

| Método | Rota          | Descrição                        | Auth |
|--------|---------------|----------------------------------|------|
| GET    | `/matriculas` | Lista matrículas (self ou admin) | ✅   |

---

## 📁 Estrutura de Pastas

```
senac-api/
├── src/
│   ├── app.js              # Express config, middlewares globais
│   ├── server.js           # Entry point (DB check + listen)
│   ├── config/
│   │   ├── database.js     # Pool PostgreSQL
│   │   ├── migrate.js      # Criação de tabelas
│   │   └── seed.js         # Dados iniciais
│   ├── controllers/        # Recebem request, chamam services, retornam response
│   ├── services/           # Lógica de negócio e queries SQL
│   ├── routes/             # Definição de rotas e middlewares por recurso
│   ├── middleware/
│   │   ├── auth.js         # authenticate, authorize, selfOrAdmin
│   │   ├── validation.js   # express-validator rules
│   │   └── upload.js       # Multer config + error handler
│   └── utils/
│       ├── jwt.js          # Gerar/verificar tokens
│       ├── logger.js       # Winston logger
│       └── response.js     # Helpers de resposta padronizada
├── tests/
│   └── api.test.js         # Testes de integração (Jest + Supertest)
├── uploads/                # Arquivos enviados (criado automaticamente)
├── .env.example
└── package.json
```

---

## 🧪 Testes

```bash
npm test
```

---

## 🔒 Segurança

- **Helmet.js** — headers de segurança HTTP
- **Rate limiting** — 100 req/15min global; 15 req/15min para auth
- **Bcrypt** — hash de senhas com 12 rounds
- **JWT rotation** — refresh token revogado a cada renovação
- **CORS** — origins configuráveis via `.env`
- **express-validator** — validação e sanitização de inputs
- **Multer** — validação de tipo e tamanho de arquivos

---

## 👥 Roles

| Role         | Permissões                                        |
|--------------|---------------------------------------------------|
| `aluno`      | CRUD nos próprios dados e certificados            |
| `professor`  | Avalia certificados (aceitar/rejeitar)            |
| `admin`      | Tudo acima + gerencia usuários e cursos           |
| `super_admin`| Tudo acima + delete permanente                    |

---

**Credenciais do seed:**
- Super Admin: `superadmin@senac.br` / `Admin@123`
- Admin: `admin@senac.br` / `Admin@123`
- Aluno: `joao.silva@email.com` / `Aluno@123`
