# Teste rápido de conexão mobile

1. Rode na raiz do projeto:

```bash
npm install
npm run migrate
npm run seed
npm run dev
```

2. No terminal, procure as linhas com IP, por exemplo:

```txt
http://192.168.0.15:8000  -> frontend no celular
http://192.168.0.15:3000  -> backend/API no celular
```

3. No navegador do celular, teste:

```txt
http://SEU-IP:3000/health
http://SEU-IP:3000/api/mobile/health
http://SEU-IP:3000/api/mobile/config
http://SEU-IP:8000/Login/login.html
```

4. No app mobile/Expo/React Native, use:

```js
const API_BASE_URL = 'http://SEU-IP:3000/api/mobile';
```

Não use `localhost` dentro do celular, porque no celular `localhost` aponta para o próprio celular, não para o computador.

## Endpoints mobile principais

- `GET /api/mobile/health`
- `GET /api/mobile/cursos`
- `GET /api/mobile/turmas`
- `POST /api/mobile/login`
- `POST /api/mobile/register`
- `GET /api/mobile/me`
- `POST /api/mobile/matriculas`
- `POST /api/mobile/certificados/upload`
- `GET /api/mobile/historico-certificados`

## Upload de certificado

Enviar multipart/form-data com campo de arquivo chamado `arquivo`, `file` ou `certificate`.

Headers:

```txt
Authorization: Bearer TOKEN_DO_ALUNO
```

Campos aceitos:

```txt
arquivo: arquivo PDF/JPG/PNG/WEBP
titulo: nome do certificado
curso_id ou turma_id: id da turma
matricula_id: opcional
```
