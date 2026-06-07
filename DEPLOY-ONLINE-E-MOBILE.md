# Deploy online e conexão Expo/mobile

## 1. Rodar local para testar no Expo

Na pasta raiz:

```bash
npm install
npm run migrate
npm run seed
npm run dev:api
```

Teste no navegador do celular, usando o IP do PC:

```txt
http://IP_DO_PC:3000/api/mobile/ping
```

Se isso não abrir no celular, não é erro do app: é firewall, IP errado, Wi-Fi diferente ou backend desligado.

## 2. URL correta no `.env` do mobile

Use uma destas:

```env
EXPO_PUBLIC_API_URL=http://IP_DO_PC:3000
```

ou, se estiver online:

```env
EXPO_PUBLIC_API_URL=https://SEU-BACKEND-ONLINE.onrender.com
```

O app já adiciona `/api` sozinho. Evite colocar `/api/mobile` no `.env`.

## 3. Testes que precisam funcionar

Local:

```txt
http://localhost:3000/api/mobile/ping
http://localhost:3000/api/db-status
```

Celular:

```txt
http://IP_DO_PC:3000/api/mobile/ping
```

Online:

```txt
https://SEU-BACKEND-ONLINE/api/mobile/ping
https://SEU-BACKEND-ONLINE/api/db-status
```

## 4. Render/Railway

Build command:

```bash
npm install
```

Start command:

```bash
npm start
```

Variáveis obrigatórias:

```env
NODE_ENV=production
DATABASE_URL=postgresql://...
DB_SSL=true
JWT_SECRET=...
JWT_REFRESH_SECRET=...
ALLOWED_ORIGINS=*
```

Depois do deploy, rode a migration pelo terminal/shell da hospedagem:

```bash
npm run migrate
npm run seed
```

## 5. Upload de certificado pelo mobile

Rotas aceitas:

```txt
POST /api/mobile/certificados/upload
POST /api/mobile/certificados
POST /api/mobile/upload-certificado
POST /api/certificados
```

Campos aceitos para arquivo:

```txt
arquivo
file
certificate
certificado
```

Formatos aceitos: imagem e PDF.
