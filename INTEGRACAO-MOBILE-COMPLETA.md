# Integração completa do Mobile com a API

Base da API em desenvolvimento:

```txt
http://SEU_IP_LOCAL:3000/api
```

Exemplo: se o computador estiver no IP `192.168.0.15`, o app deve usar:

```txt
http://192.168.0.15:3000/api
```

No celular/emulador, não use `localhost`, porque `localhost` vira o próprio celular/emulador.

---

## Fluxo esperado

1. Super Admin cria turmas/cursos pelo painel web.
2. Coordenador gerencia alunos pelo painel web e pode vincular aluno a uma turma.
3. Aluno usa o app mobile.
4. Mobile faz login/cadastro do aluno.
5. Mobile busca turmas disponíveis.
6. Mobile vincula o aluno a uma turma, se ainda não estiver vinculado.
7. Mobile envia certificado por multipart/form-data.
8. Certificado entra no banco com status `pendente`.
9. Coordenador vê o certificado na tela de validação/histórico com matrícula, nome, curso, arquivo, status e data.
10. Coordenador aprova ou rejeita pelo painel web.
11. Mobile consegue listar os certificados do aluno e ver o status atualizado.

---

## Endpoints mobile

Todos os endpoints mobile ficam em:

```txt
/api/mobile
```

### Login do aluno

```http
POST /api/mobile/auth/login
Content-Type: application/json
```

Body:

```json
{
  "email": "aluno@email.com",
  "senha": "123456"
}
```

Resposta:

```json
{
  "sucesso": true,
  "accessToken": "...",
  "refreshToken": "...",
  "usuario": {
    "id": 1,
    "nome": "Aluno",
    "email": "aluno@email.com",
    "role": "aluno"
  }
}
```

> O login mobile é exclusivo para `aluno`. Coordenador e Super Admin continuam usando o painel web.

---

### Cadastro de aluno pelo mobile

```http
POST /api/mobile/auth/register
Content-Type: application/json
```

Body mínimo:

```json
{
  "nome": "Maria Silva",
  "email": "maria@email.com",
  "senha": "123456"
}
```

Body com vínculo de turma:

```json
{
  "nome": "Maria Silva",
  "email": "maria@email.com",
  "senha": "123456",
  "cpf": "00000000000",
  "telefone": "81999999999",
  "curso_id": 1
}
```

Também aceita `turma_id` no lugar de `curso_id`.

---

### Dados do aluno logado

```http
GET /api/mobile/me
Authorization: Bearer ACCESS_TOKEN
```

Retorna dados do aluno e sua matrícula/turma principal.

---

### Listar turmas ativas

```http
GET /api/mobile/cursos
Authorization: Bearer ACCESS_TOKEN
```

Também existe alias:

```http
GET /api/mobile/turmas
```

---

### Minhas matrículas

```http
GET /api/mobile/matriculas
Authorization: Bearer ACCESS_TOKEN
```

---

### Vincular aluno a uma turma

```http
POST /api/mobile/matriculas
Authorization: Bearer ACCESS_TOKEN
Content-Type: application/json
```

Body:

```json
{
  "curso_id": 1
}
```

Também aceita:

```json
{
  "turma_id": 1
}
```

---

### Enviar certificado pelo mobile

```http
POST /api/mobile/certificados/upload
Authorization: Bearer ACCESS_TOKEN
Content-Type: multipart/form-data
```

Campos aceitos:

| Campo | Obrigatório | Descrição |
|---|---:|---|
| `arquivo` ou `file` ou `certificate` | sim | PDF, JPG, PNG ou WEBP |
| `titulo` | não | Nome do certificado |
| `descricao` | não | Observação do aluno |
| `curso_id` ou `turma_id` | recomendado | Turma/curso do certificado |
| `matricula_id` | não | Matrícula específica |

Se o app não enviar `curso_id`, a API tenta usar a matrícula ativa mais recente do aluno.

Resposta esperada:

```json
{
  "sucesso": true,
  "mensagem": "Certificado enviado com sucesso. Status atual: pendente.",
  "certificado": {
    "id": 10,
    "usuario_id": 1,
    "curso_id": 1,
    "titulo": "Certificado HTML",
    "arquivo_url": "/uploads/arquivo.pdf",
    "status": "pendente",
    "created_at": "2026-06-03T..."
  }
}
```

Para abrir o arquivo no app, concatene a base da API sem `/api`:

```txt
http://SEU_IP_LOCAL:3000/uploads/NOME_DO_ARQUIVO
```

---

### Listar certificados do aluno

```http
GET /api/mobile/certificados
Authorization: Bearer ACCESS_TOKEN
```

Filtro opcional:

```txt
/api/mobile/certificados?status=pendente
/api/mobile/certificados?status=aceito
/api/mobile/certificados?status=rejeitado
```

---

### Histórico de certificados do aluno

```http
GET /api/mobile/historico-certificados
Authorization: Bearer ACCESS_TOKEN
```

Retorna:

- matrícula;
- nome;
- email;
- curso;
- certificado;
- arquivo;
- status atual;
- motivo da rejeição;
- data de criação;
- data de avaliação.

---

### Notificações do aluno

```http
GET /api/mobile/notificacoes
Authorization: Bearer ACCESS_TOKEN
```

Marcar como lidas:

```http
PATCH /api/mobile/notificacoes/lidas
Authorization: Bearer ACCESS_TOKEN
```

---

## Exemplo React Native/Expo para upload

```js
async function enviarCertificado({ token, apiBaseUrl, uri, name, type, cursoId }) {
  const formData = new FormData();

  formData.append('arquivo', {
    uri,
    name: name || 'certificado.pdf',
    type: type || 'application/pdf',
  });

  formData.append('curso_id', String(cursoId));
  formData.append('titulo', 'Meu certificado');

  const response = await fetch(`${apiBaseUrl}/mobile/certificados/upload`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      // Não defina Content-Type manualmente no React Native.
      // O fetch cria o boundary do multipart automaticamente.
    },
    body: formData,
  });

  const data = await response.json();
  if (!response.ok || !data.sucesso) {
    throw new Error(data.erro || 'Erro ao enviar certificado');
  }

  return data.certificado;
}
```

---

## O que o coordenador recebe no painel web

Assim que o mobile envia o arquivo, a tabela `certificados` recebe:

- `usuario_id` do aluno logado;
- `curso_id`/`matricula_id`;
- arquivo salvo em `/uploads`;
- `status = pendente`;
- `created_at` automático.

Com isso, a tela do coordenador consegue mostrar:

- matrícula;
- nome;
- curso;
- certificado/arquivo;
- status atual: `pendente`, `aceito` ou `rejeitado`;
- data de criação.
