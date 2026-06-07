# Upload de certificado pelo mobile

O coordenador não envia certificado pelo painel web. O fluxo correto agora é:

1. Aluno/mobile autentica e recebe o `accessToken`.
2. Mobile envia o certificado para a API.
3. Coordenador abre `Certificados/certificados.html`, visualiza o arquivo enviado e aprova ou recusa.
4. O resultado aparece no histórico e no dashboard.

## Endpoint principal

```http
POST /api/certificados/upload
Authorization: Bearer <accessToken-do-aluno>
Content-Type: multipart/form-data
```

Campos aceitos para o arquivo:

- `arquivo`
- `certificate`
- `file`

Campos opcionais:

- `titulo`
- `descricao`
- `curso_id`
- `matricula_id`

Exemplo com JavaScript/React Native:

```js
const formData = new FormData();
formData.append('certificate', {
  uri: fileUri,
  name: 'certificado.jpg',
  type: 'image/jpeg'
});
formData.append('titulo', 'Certificado de Atividade Complementar');

await fetch('http://localhost:3000/api/certificados/upload', {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${accessToken}`
  },
  body: formData
});
```

Também continua funcionando:

```http
POST /api/certificados
```

com o campo `arquivo`.
