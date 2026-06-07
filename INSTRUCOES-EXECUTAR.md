# Como executar o projeto corrigido

## 1) Instalar dependências
Na pasta raiz `senac-completo`:

```bash
npm run install:all
```

## 2) Configurar banco
Edite `senac-api/.env` com seu PostgreSQL. Depois rode:

```bash
npm run migrate
npm run seed
```

## 3) Rodar
Abra dois terminais na raiz:

```bash
npm run start:api
```

```bash
npm run start:front
```

Acesse:
- Frontend: http://localhost:8000
- API também serve o front: http://localhost:3000/Dashboard/dashboard.html
- Health check: http://localhost:3000/health

## Login de teste
- Coordenador: `coordenador@senac.com.br` / `Admin@123`
- Admin: `admin@senac.br` / `Admin@123`
- Super Admin: `superadmin@senac.br` / `Admin@123`
- Aluno: `joao.silva@email.com` / `Aluno@123`

## Correções principais
- Adicionado `package.json` na raiz para não dar erro de `package.json` inexistente.
- API agora serve o frontend e evita `Cannot GET /Dashboard/dashboard.html`.
- Papel `coordenador` foi incluído no banco, validações e permissões.
- Aprovar/rejeitar certificados foi movido para a permissão de coordenador/admin/super_admin no backend, e a tela de certificados está ajustada para o coordenador.
- Removidos scripts mockados/localStorage da tela de certificados que impediam a integração real com a API.
