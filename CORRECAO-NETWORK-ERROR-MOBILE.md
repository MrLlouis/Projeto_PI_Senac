# Correção: Network Error no Mobile

Quando o app mobile mostra **Network Error**, quase sempre o problema é que o celular não consegue acessar o backend pelo endereço usado no app.

## 1. Backend precisa rodar no IP da rede

No projeto, rode:

```bash
npm install
npm run migrate
npm run seed
npm run dev
```

O servidor agora sobe em:

```txt
HOST=0.0.0.0
PORT=3000
```

Isso permite que outro dispositivo da mesma rede, como o celular, acesse o backend.

## 2. No mobile, nunca use localhost

No app mobile, configure a URL assim:

```js
const API_BASE_URL = 'http://IP_DO_SEU_PC:3000/api/mobile';
```

Exemplo:

```js
const API_BASE_URL = 'http://192.168.0.15:3000/api/mobile';
```

Não use:

```js
http://localhost:3000/api/mobile
```

No celular, `localhost` significa o próprio celular, não o computador.

## 3. Teste no navegador do celular

Abra no navegador do celular:

```txt
http://IP_DO_SEU_PC:3000/api/mobile/ping
```

Deve aparecer algo parecido com:

```json
{
  "sucesso": true,
  "status": "online",
  "mensagem": "Backend acessível pelo mobile"
}
```

Se não abrir, verifique:

- celular e computador estão no mesmo Wi-Fi;
- firewall do Windows liberou Node.js;
- porta 3000 está livre;
- você usou o IP IPv4 correto do PC.

## 4. Upload de imagem/PDF

Endpoint:

```txt
POST /api/mobile/certificados/upload
```

Headers:

```txt
Authorization: Bearer TOKEN_DO_ALUNO
Content-Type: multipart/form-data
```

Campos aceitos para o arquivo:

```txt
arquivo
file
certificate
```

Tipos aceitos:

```txt
PDF, JPG, JPEG, PNG, WEBP
```

## 5. Horas e status

Endpoints principais:

```txt
GET /api/mobile/historico-certificados
GET /api/mobile/horas
GET /api/mobile/resumo-horas
```

Eles retornam:

- status: Pendente, Aprovado ou Reprovado;
- carga horária do curso;
- horas aprovadas do aluno;
- horas faltantes.
