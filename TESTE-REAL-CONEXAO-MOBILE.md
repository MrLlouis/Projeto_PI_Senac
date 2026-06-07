# Teste real para resolver "Network Error" no mobile

## 1) Suba apenas a API primeiro

Na pasta raiz do projeto:

```bash
npm install
npm run migrate
npm run seed
npm run dev:api
```

A API agora sobe mesmo se o banco estiver com problema, para permitir testar rede.

## 2) Copie a URL que aparece no terminal

O terminal vai mostrar algo parecido com:

```txt
API: http://192.168.0.10:3000/api/mobile
Teste: http://192.168.0.10:3000/api/mobile/ping
```

Use exatamente essa URL no app mobile. No celular **não use**:

```txt
localhost
127.0.0.1
10.0.2.2, exceto em emulador Android
```

## 3) Teste pelo navegador do celular

Abra no navegador do celular:

```txt
http://IP_DO_PC:3000/api/mobile/ping
```

Se não abrir, o problema não é código do app. É rede/firewall/porta.

## 4) Libere a porta 3000 no Firewall do Windows

No PowerShell como Administrador:

```powershell
New-NetFirewallRule -DisplayName "Senac API 3000" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow
```

Depois rode a API novamente.

## 5) Configure o app mobile

No `.env` do mobile/Expo:

```env
EXPO_PUBLIC_API_URL=http://IP_DO_PC:3000/api/mobile
```

Reinicie o Expo limpando cache:

```bash
npx expo start -c
```

## 6) URLs úteis

```txt
GET http://IP_DO_PC:3000/api/mobile/ping
GET http://IP_DO_PC:3000/api/mobile/health
GET http://IP_DO_PC:3000/api/mobile/cursos
POST http://IP_DO_PC:3000/api/mobile/login
POST http://IP_DO_PC:3000/api/mobile/certificados/upload
GET http://IP_DO_PC:3000/api/mobile/horas
```
