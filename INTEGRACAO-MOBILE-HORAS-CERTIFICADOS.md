# Integração mobile: certificado, status e horas

Use no app mobile sempre o IP do computador que está rodando o backend:

```js
const API_URL = 'http://IP-DO-SEU-PC:3000/api/mobile';
```

No celular/emulador físico, não use `localhost`.

## 1. Login do aluno

`POST /api/mobile/login`

```json
{
  "email": "aluno@email.com",
  "senha": "123456"
}
```

A resposta retorna `accessToken`. Envie esse token nas próximas requisições:

```js
Authorization: Bearer ACCESS_TOKEN_AQUI
```

## 2. Listar cursos/turmas disponíveis

`GET /api/mobile/cursos`

Retorna também a carga horária do curso:

```json
{
  "sucesso": true,
  "cursos": [
    {
      "id": 1,
      "nome": "Turma Técnico em Informática",
      "carga_horaria": 120
    }
  ]
}
```

## 3. Vincular aluno a uma turma

`POST /api/mobile/matriculas`

```json
{
  "curso_id": 1
}
```

Também aceita `turma_id`.

## 4. Upload de certificado/imagem/PDF

`POST /api/mobile/certificados/upload`

Envie como `multipart/form-data`.

Campos aceitos:

| Campo | Obrigatório | Observação |
|---|---:|---|
| `arquivo`, `file` ou `certificate` | sim | PDF, JPG, JPEG, PNG ou WEBP |
| `titulo` | não | se não enviar, usa o nome do arquivo |
| `descricao` | não | texto livre |
| `curso_id` ou `turma_id` | recomendado | turma do aluno |
| `carga_horaria`, `horas` ou `horas_certificado` | não | horas que esse certificado vale quando aprovado |

Exemplo React Native/Expo:

```js
const formData = new FormData();
formData.append('file', {
  uri: arquivo.uri,
  name: arquivo.name || 'certificado.pdf',
  type: arquivo.mimeType || 'application/pdf',
});
formData.append('curso_id', String(cursoId));
formData.append('titulo', 'Certificado de Palestra');
formData.append('carga_horaria', '20');

const response = await fetch(`${API_URL}/certificados/upload`, {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${token}`,
  },
  body: formData,
});

const data = await response.json();
```

Atenção: com `FormData`, não force manualmente o header `Content-Type`. O React Native coloca o boundary automaticamente.

## 5. Status do certificado

`GET /api/mobile/historico-certificados`

Retorna status técnico e status pronto para tela:

```json
{
  "historico": [
    {
      "certificado_id": 10,
      "matricula": "3",
      "nome": "Aluno Teste",
      "curso": "Técnico em Informática",
      "certificado": "Certificado de Palestra",
      "carga_horaria_certificado": 20,
      "status_atual": "pendente",
      "status_label": "Pendente",
      "data_criacao": "2026-06-06T..."
    }
  ]
}
```

Mapeamento usado pelo mobile:

- `pendente` → `Pendente`
- `aceito` → `Aprovado`
- `rejeitado` → `Reprovado`

## 6. Horas do aluno

`GET /api/mobile/horas`

Retorna:

```json
{
  "sucesso": true,
  "horas": {
    "curso_id": 1,
    "curso_nome": "Técnico em Informática",
    "carga_horaria_curso": 120,
    "horas_aluno": 40,
    "horas_faltantes": 80
  }
}
```

Regra atual:

- `carga_horaria_curso`: vem da turma/curso cadastrado pelo Super Admin.
- `horas_aluno`: soma apenas certificados com status `aceito`/aprovado.
- `horas_faltantes`: `carga_horaria_curso - horas_aluno`, nunca menor que zero.

Enquanto o certificado estiver `Pendente` ou `Reprovado`, ele não soma nas horas do aluno.
