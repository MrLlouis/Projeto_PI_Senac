# Correção para Expo não conectar

Esta versão aceita os dois formatos mais comuns no `.env` do mobile:

```env
EXPO_PUBLIC_API_URL=http://IP_DO_PC:3000
```

ou:

```env
EXPO_PUBLIC_API_URL=http://IP_DO_PC:3000/api/mobile
```

O app mobile atual adiciona `/api` automaticamente quando monta a URL. Por isso, se a URL terminar com `/api/mobile`, algumas chamadas viram `/api/mobile/api/...`. O backend agora possui aliases para essas chamadas também.

## Testes no navegador do celular

Teste todos estes links trocando o IP:

```txt
http://IP_DO_PC:3000/api/mobile/ping
http://IP_DO_PC:3000/api/mobile/api/ping
http://IP_DO_PC:3000/api/mobile/api/mobile/ping
```

Se nenhum abrir no navegador do celular, o problema é rede/firewall. Se abrir, o Expo deve conectar.

## Backend

Rode:

```bash
npm install
npm run migrate
npm run seed
npm run dev:api
```

ou:

```bash
npm run dev
```

Veja no terminal a URL local detectada para o celular.
