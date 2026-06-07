# Fluxo corrigido: Mobile → Banco → Coordenador

## Web
- `super_admin` entra em `/perfil_do_super_adm/superADM.html`.
- `coordenador` entra em `/Dashboard/dashboard.html`.
- `aluno`/usuário comum não entra no dashboard web; ele envia certificado pelo app/mobile.

## Upload pelo mobile
Endpoint autenticado:

```http
POST /api/certificados/upload
Authorization: Bearer <token_do_aluno>
Content-Type: multipart/form-data
```

Campos aceitos:
- arquivo: `arquivo`, `certificate` ou `file`
- `curso_id`
- `matricula_id` opcional
- `titulo` opcional
- `descricao` opcional

Se o mobile enviar `curso_id` sem `matricula_id`, a API cria/usa automaticamente uma matrícula ativa para o aluno naquele curso.

## Coordenador
O coordenador vê certificados enviados pelo mobile em:
- Validar Certificados: mostra arquivo/imagem/PDF enviado pelo aluno.
- Histórico: matrícula, nome, curso, certificado, status atual e data de criação.

Status exibidos:
- `pendente` → Pendente
- `aceito` → Aprovado
- `rejeitado` → Negado
