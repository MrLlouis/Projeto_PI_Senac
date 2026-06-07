# Expo → Backend → Banco

Use esta versão para testar só a conexão do Expo com o backend e PostgreSQL.

## 1. Rode o backend

```bash
npm install
npm run migrate
npm run seed
npm run dev:api
```

## 2. Veja a URL correta para o Expo

Em outro terminal:

```bash
npm run teste:expo
```

Ele vai mostrar algo como:

```env
EXPO_PUBLIC_API_URL=http://192.168.0.10:3000
```

Coloque exatamente isso no `.env` do mobile. Não coloque `/api`, `/api/mobile` ou barra no final.

## 3. Teste no navegador do celular

Abra no celular:

```txt
http://IP_DO_PC:3000/api/mobile/conexao
```

Resultado esperado:

```json
{
  "sucesso": true,
  "backend": "online",
  "banco": "online"
}
```

Se `backend` não abrir no celular, o problema é rede/firewall, não banco.
Se abrir com `banco: offline`, o problema é `.env` do PostgreSQL.

## 4. Rotas que o Expo pode usar

- `POST /api/auth/login`
- `POST /api/mobile/login`
- `GET /api/mobile/cursos`
- `GET /api/mobile/certificados`
- `POST /api/certificados`
- `POST /api/mobile/certificados`
- `GET /api/mobile/horas`
