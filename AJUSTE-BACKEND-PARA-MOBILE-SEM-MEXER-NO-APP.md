# Ajuste backend/front para o mobile existente

Esta versão não altera o app mobile.

O backend foi ajustado para aceitar as chamadas que o app Expo atual já faz:

- `POST /api/certificados` agora aceita upload vindo do mobile com campo `arquivo`, `file` ou `certificate`.
- Se o mobile não enviar `curso_id`, o backend vincula automaticamente o certificado à matrícula ativa do aluno.
- `GET /api/mobile/cursos` agora, quando recebe token de aluno, retorna:
  - carga horária do curso;
  - horas aprovadas do aluno;
  - horas faltantes;
  - matrícula vinculada.
- Upload mantém status inicial como `Pendente`.
- Quando o coordenador aprovar, aparece como `Aprovado`; quando rejeitar, aparece como `Reprovado`.

## Importante

Se o app mobile estiver apontando para `10.0.2.2`, `localhost` ou `127.0.0.1` em celular físico, isso não pode ser corrigido só no backend.
Esses endereços não apontam para o computador quando o app roda no celular via Expo.

Para testar sem mexer no código do mobile, configure apenas o arquivo `.env` do mobile:

```env
EXPO_PUBLIC_API_URL=http://IP_DO_PC:3000
```

Depois reinicie o Expo com cache limpo:

```bash
npx expo start -c
```

