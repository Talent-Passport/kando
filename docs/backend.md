# Documentação do Backend — KANdo

## Escopo e autoria

A camada de Backend do KANdo foi concebida e desenvolvida por Karina [![GitHub](https://img.shields.io/badge/GitHub-KarinaS0uza-181717?style=flat&logo=github)](https://github.com/KarinaS0uza)

## Visão geral

O backend do KANdo é uma API Django REST responsável por autenticação, persistência, processamento de currículos e vagas, orquestração dos módulos de IA, matching, avaliação técnica, dashboard, trilha e Talent Passport.

## Stack

- Python e Django 6 (versão instalada: 6.0.7)
- Django REST Framework (3.17.1)
- JWT (`djangorestframework-simplejwt`, 5.5.1)
- `django-cors-headers` (4.9.0)
- `pdfplumber` e `pypdfium2` para extração e processamento de PDFs
- OpenRouter para chamadas ao modelo de IA (SDK compatível `openai`, 3.16.2)
- SQLite para desenvolvimento local
- PostgreSQL/Supabase opcional para banco remoto (via `psycopg`)

### Substituição do Docling pelo pdfplumber

A extração de texto dos PDFs foi inicialmente implementada com o Docling.
Entretanto, a biblioteca e suas dependências consumiam mais memória do que o
disponível no ambiente de deploy do Render, causando falhas durante a construção
ou execução da aplicação.

Para viabilizar o deploy, o Docling foi substituído pelo `pdfplumber`, uma
solução mais leve e suficiente para extrair o texto de currículos e vagas em
PDF. A mudança reduziu o consumo de memória e o tamanho das dependências,
permitindo que o backend fosse executado dentro dos limites do Render.

Após a substituição, também foram adicionados tratamentos para PDFs corrompidos,
protegidos por senha, sem texto utilizável e para falhas no armazenamento
temporário.

## Apps

| App | Responsabilidade |
|---|---|
| `users` | usuário customizado, cadastro, login e CRUD |
| `resumes` | envio, extração e normalização de currículos |
| `jobs` | envio, extração e normalização de vagas |
| `matching` | comparação entre currículo e vaga |
| `assessments` | geração, respostas e avaliação do simulado |
| `passports` | dashboard, trilha, Passport e autoavaliação |
| `ai_core` | prompts, chamadas à IA, metadados e contratos JSON |
| `config` | configurações e roteamento global |

> Além dos apps acima, `local_scripts/` guarda scripts locais fora do controle de versão
> (gitignored), incluindo `seed_prompts.py` e `prompts_data.py`, usados para popular os
> prompts de IA no banco (ver `docs/ai.md`).

## Autenticação

O backend usa JWT. Envie o access token nas rotas protegidas.

```http
Authorization: Bearer <access_token>
```

O access token tem validade de 2 horas e o refresh token de 7 dias
(configurado em `SIMPLE_JWT`, em `config/settings.py`).

Rotas públicas:

| Método | Rota | Finalidade |
|---|---|---|
| `POST` | `/api/users/create/` | Cria um cadastro por senha pendente de confirmação e envia o link por e-mail. |
| `POST` | `/api/login/` | Retorna access token, refresh token e `user_id` |
| `POST` | `/api/auth/google/` | Recebe `{ "credential": "<Google ID token>" }`. Retorna `200` com `access`, `refresh`, `user_id` e `email`, no mesmo formato de `/api/login/`. |
| `POST` | `/api/email-verification/request/` | Recebe `{ "email": "usuario@example.com" }`. Retorna a mesma resposta `200` para endereços válidos, com ou sem cadastro pendente. |
| `POST` | `/api/email-verification/confirm/` | Recebe `{ "uid": "...", "token": "...", "password": "..." }`. Retorna `204` após validar o link e a senha do cadastro. |
| `POST` | `/api/password-reset/request/` | Recebe `{ "email": "usuario@example.com" }`. Para um e-mail bem formado, responde `200` com a mesma mensagem para contas elegíveis e desconhecidas. |
| `POST` | `/api/password-reset/confirm/` | Recebe `{ "uid": "...", "token": "...", "password": "..." }`. Retorna `204` em caso de sucesso e `400` para link inválido, expirado ou senha rejeitada. |

### Confirmação de e-mail no cadastro por senha

O cadastro continua retornando `201`. A tela deve exibir **Confira seu e-mail**
e oferecer **Reenviar link**, em vez de tentar entrar logo após o cadastro. Até
a confirmação, `/api/login/` responde `403` com `code: "email_verification_required"`
quando a senha está correta. Credenciais incorretas continuam retornando `401`.

O link aponta para `<FRONTEND_URL>/verify-email/<uid>/<token>` e expira em uma hora.
A tela deve pedir a senha escolhida no cadastro e enviar os três valores para a
API. Após o `204`, exiba **E-mail confirmado. Entre para continuar.** e leve a
pessoa ao login. A confirmação não emite tokens de sessão. O link é de uso
único. Se a pessoa não souber a senha, a redefinição por e-mail confirma a conta
pendente somente depois de salvar uma nova senha.

A exigência vale para novos cadastros públicos com senha. Contas já cadastradas
e contas criadas pelo Google continuam com o fluxo de login anterior. O envio
usa as mesmas configurações de `FRONTEND_URL` e de e-mail da redefinição de senha.
Para testar o backend antes da tela existir, copie `uid` e `token` do link
impresso no terminal do Django e envie-os na requisição de confirmação.

### Login com Google e redefinição de senha

Os endpoints de autenticação recebem JSON. O login com Google usa o ID token recebido
no callback do Google Identity Services. O frontend usa `access` como Bearer
token nas rotas protegidas. Em caso de credencial inválida, a API retorna `401`.
Se o e-mail pertencer a uma conta já cadastrada sem esse vínculo, retorna `409`
com `code: "google_email_conflict"`. Nesse caso, oriente o usuário a entrar pelo
método que já utilizava.

Somente contas ativas com senha local recebem o e-mail. O link aponta para
`<FRONTEND_URL>/reset-password/<uid>/<token>` e expira em uma hora. A página envia
os dois valores da URL junto com a nova senha. A alteração invalida o link.
Contas criadas pelo Google recuperam o acesso pela própria conta Google.

Antes de iniciar o backend atualizado, instale as dependências. Confira o histórico
de migrations de `users` do banco conforme a seção Migrations antes de aplicá-las.

```bash
cd backend
pip install -r requirements.txt
python manage.py showmigrations users bug_reports
python manage.py migrate
```

Defina `GOOGLE_CLIENT_ID` com o ID OAuth do tipo **Web application** usado
pelo frontend e inclua a origem do frontend nas origens JavaScript autorizadas
no Google e em `DJANGO_CORS_ALLOWED_ORIGINS` no Django.

Defina `FRONTEND_URL` com a URL do frontend, usando HTTPS em produção. Com
`DJANGO_DEBUG=True`, o padrão é `http://localhost:5173` e os e-mails aparecem no
terminal do Django. O envio aceita HTTP apenas em desenvolvimento, para endereços
locais como `localhost`. Em produção, configure `DEFAULT_FROM_EMAIL`, `EMAIL_HOST`,
`EMAIL_PORT`, `EMAIL_HOST_USER` e `EMAIL_HOST_PASSWORD` para o SMTP. O padrão é
porta 587 com STARTTLS (`EMAIL_USE_TLS=True`). Para TLS implícito, configure a
porta do provedor, `EMAIL_USE_TLS=False` e `EMAIL_USE_SSL=True`.

#### Brevo via HTTPS no Render gratuito

O Render gratuito bloqueia as portas SMTP 465 e 587. Para usar a API HTTPS da
Brevo, ative os e-mails transacionais na conta Brevo e registre e verifique o
remetente. Defina no ambiente do serviço backend no Render:

```text
EMAIL_BACKEND=config.brevo_email.EmailBackend
BREVO_API_KEY=<chave de API Brevo com acesso a e-mail transacional>
DEFAULT_FROM_EMAIL=Kando <remetente-verificado@example.com>
FRONTEND_URL=https://seu-frontend.example.com
```

Crie a chave na seção **API keys**, não em **SMTP keys**, e mantenha-a apenas
nas variáveis de ambiente privadas do Render. Esse backend envia os e-mails de
redefinição de senha em HTML e texto e os de confirmação de cadastro em texto. A Brevo pode
substituir remetentes de provedores gratuitos, como Gmail, por um endereço da
própria Brevo; para um remetente personalizado, autentique um domínio que você
controle. Após publicar o código e aplicar as variáveis, teste as duas jornadas
com uma caixa de entrada real e confira os logs da Brevo e do Render. A resposta
genérica de redefinição não confirma que o e-mail foi entregue.

#### Mensagens para as telas de autenticação

Associe as ações ao status e ao campo retornado pela API. Para o conflito do
Google, use o código `google_email_conflict`. Mostre os erros de campo junto ao
campo correspondente e mantenha as opções de login disponíveis quando houver falhas.

| Situação | Mensagem ou ação na tela |
|---|---|
| A pessoa cancela o seletor do Google | Volte ao formulário sem exibir um alerta, quando o cancelamento for detectado. Deixe o botão disponível para outra tentativa. |
| O navegador bloqueia a janela do Google | “Permita pop-ups para entrar com o Google ou use outra opção para entrar.” Mostre essa mensagem quando o bloqueio for identificado. |
| Falha de rede, carregamento ou resposta inesperada ao entrar | “Não foi possível entrar agora. Tente novamente.” Preserve o formulário e permita uma nova tentativa. |
| Google retorna `400` ou `401` | “Não foi possível entrar com o Google. Tente novamente.” Peça uma nova tentativa pelo botão do Google. |
| Google retorna `409` | “Já existe uma conta com esse e-mail. Entre pelo método que você já usa.” Ofereça acesso ao formulário de login. |
| Google retorna `503` | “O login com Google está indisponível no momento. Tente mais tarde.” Mantenha o login com e-mail disponível. |
| A API retorna `429` | “Muitas tentativas em pouco tempo. Aguarde um pouco e tente novamente.” Use `Retry-After`, quando disponível, para reabilitar a ação. |
| Pedido de redefinição retorna `200` | “Se for possível redefinir a senha dessa conta, você receberá um link por e-mail.” Use esse texto para qualquer endereço aceito. |
| Pedido de redefinição falha por rede ou indisponibilidade | “Não foi possível solicitar um link agora. Tente novamente.” Mantenha o e-mail no formulário. |
| O link de redefinição é recusado | “Este link é inválido ou expirou. Solicite um novo link.” Ofereça a ação **Solicitar novo link**. Para erros em `password`, mostre a orientação de validação perto do campo de senha. |
| Redefinição concluída (`204`) | “Senha redefinida. Entre com sua nova senha.” Ofereça a ação **Entrar**. |

O `200` no pedido de redefinição confirma o recebimento do pedido. Falhas de
envio ficam no log do backend, que deve ser monitorado para detectar problemas
no serviço de e-mail. O frontend precisa tratar as falhas que ocorrem antes de
o navegador receber o callback do Google.

#### Proteções da autenticação

As respostas de login com Google e redefinição de senha usam `Cache-Control: no-store`.
O backend limita o envio de links a um por conta a cada minuto e mantém a mesma
resposta para pedidos repetidos. Para compartilhar os limites entre processos ou
instâncias, configure um cache compartilhado. Em produção, complemente os limites
do Django REST Framework com limites no proxy de entrada.

Na página de redefinição, configure `Referrer-Policy: no-referrer` e mantenha a URL
com o token fora das ferramentas de analytics. A troca de senha invalida os links
de redefinição anteriores, mas os JWTs de acesso já emitidos podem continuar
válidos até expirar.

## Configuração

As configurações são carregadas de `backend/.env`. Exemplo da estrutura atual
do arquivo `.env`:

```env
OPENROUTER_API_KEY=...
# OPENROUTER_API_KEYS=chave_1,chave_2
OPENROUTER_MODEL=id_do_modelo
# OPENROUTER_PROVIDER=DeepInfra

DJANGO_SECRET_KEY=...
DJANGO_DEBUG=True
DJANGO_ALLOWED_HOSTS=localhost,127.0.0.1
DJANGO_CORS_ALLOW_ALL_ORIGINS=True
DJANGO_CORS_ALLOWED_ORIGINS=

PORT=8000

# DATABASE_ENGINE=sqlite (padrão)
DATABASE_ENGINE=supabase
DB_NAME=postgres
DB_USER=...
DB_PASSWORD=...
DB_HOST=...
DB_PORT=5432
```

A API usa SQLite quando `DATABASE_ENGINE` não é informado. Na configuração
atual, `DATABASE_ENGINE=supabase` habilita PostgreSQL/Supabase por meio das
variáveis `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST` e `DB_PORT`.

`OPENROUTER_API_KEYS` recebe uma ou mais chaves separadas por vírgula e tem
precedência sobre `OPENROUTER_API_KEY`. O backend pode alternar entre elas
quando uma chave atinge o limite de uso ou é rejeitada. A migração substitui
a Groq diretamente: as variáveis antigas `GROQ_*` não são mais lidas.
Os valores sensíveis foram omitidos do exemplo e não devem ser versionados.

`OPENROUTER_MODEL` é obrigatória e não tem valor padrão no código.
`OPENROUTER_PROVIDER` é opcional: quando definida, restringe o roteamento aos
provedores listados, sem fallback. Configure as novas variáveis, incluindo
`OPENROUTER_MODEL`, também no Render antes de publicar esta versão.
Os critérios de validação e rollback estão em [Operação da camada de IA](ai.md#operação-da-camada-de-ia).

`DEBUG`, `ALLOWED_HOSTS` e as variáveis de CORS são sempre lidas do ambiente
(`os.environ.get(...)`) — nunca hardcoded em `settings.py`.

> **Atenção:** `DJANGO_DEBUG=True` e `DJANGO_CORS_ALLOW_ALL_ORIGINS=True` são
> adequados apenas para desenvolvimento. Em produção, ambos devem ser definidos
> como `False`, e `DJANGO_CORS_ALLOWED_ORIGINS` deve listar explicitamente as
> origens autorizadas.

## Endpoints

### Infraestrutura

| Método | Rota | Finalidade |
|---|---|---|
| `GET` | `/health/` | Health check público para monitoramento e deploy |
| `GET` | `/health/db/` | Health check público que também consulta o banco; chamado a cada 5 minutos por um script no Google Apps Script, fora deste repositório, para o Render e o Supabase não pausarem |
| `*` | `/admin/` | Admin padrão do Django |

### Usuários

| Método | Rota |
|---|---|
| `GET` | `/api/users/` |
| `GET` | `/api/users/<uuid>/` |
| `PUT/PATCH` | `/api/users/<uuid>/update/` |
| `DELETE` | `/api/users/<uuid>/delete/` |

`GET /api/users/` é só para admin. Cada usuário vem com `email_verification_pending`, os
totais por etapa (`submissions_count`, `matches_count`, `assessments_count`,
`graded_assessments_count`, `passports_count`, `study_tracks_count`), `failures_count`
(registros com `success=False` em qualquer etapa) e `last_activity_at`. Os totais são
calculados em `users/activity.py`, em uma única consulta.

#### Ler os dados de outro usuário

As rotas de lista devolvem só os dados de quem está logado. Um admin (`is_staff`) pode
passar `?user_id=<uuid>` para ler os dados de outra pessoa:

- `GET /api/resumes/`
- `GET /api/job-postings/`
- `GET /api/matching/`
- `GET /api/assessments/`
- `GET /api/passports/`
- `GET /api/passports/waiting-readiness/`: só com `user_id`, devolve todas as autoavaliações da
  pessoa. É essa lista que liga o currículo à vaga quando o fluxo parou antes do matching.

Quem não é admin recebe `403` ao usar o parâmetro, e um id que não existe recebe `404`. O
parâmetro vale só para essas listas: `POST`, `DELETE` e as rotas de detalhe continuam
restritos a quem está logado. Uma rota de lista nova deve usar `target_user(request)`, de
`users/permissions.py`.

### Currículos e vagas

| Método | Rota | Corpo principal |
|---|---|---|
| `GET, POST` | `/api/resumes/` | texto bruto ou PDF |
| `GET, DELETE` | `/api/resumes/<uuid>/` | Consulta ou remove um currículo |
| `GET, POST` | `/api/job-postings/` | texto bruto ou PDF |
| `GET, DELETE` | `/api/job-postings/<uuid>/` | Consulta ou remove uma vaga |

As submissões são normalizadas. Em caso de falha da IA, o backend registra o estado de erro sem derrubar toda a aplicação.

### Matching

| Método | Rota | Corpo |
|---|---|---|
| `GET, POST` | `/api/matching/` | `{ "resume_id": "...", "job_id": "..." }` |
| `GET, DELETE` | `/api/matching/<uuid>/` | Consulta ou remove um matching |

O resultado inclui score geral, `matches`, `gaps`, forças e pontos de melhoria.

### Simulado

| Método | Rota | Corpo |
|---|---|---|
| `GET, POST` | `/api/assessments/` | `{ "resume_id": "...", "job_id": "..." }` |
| `GET, DELETE` | `/api/assessments/<uuid>/` | — |
| `POST` | `/api/assessments/<uuid>/result/` | `{ "answers": [{ "id": "B1Q1", "answer": "..." }] }` |

O resultado do simulado contém avaliação por pergunta, score agregado e dados por skill.

### Talent Passport

| Método | Rota | Corpo |
|---|---|---|
| `GET, POST` | `/api/passports/` | `{ "resume_id": "...", "job_id": "..." }` |
| `GET` | `/api/passports/<uuid>/` | — |
| `GET, POST` | `/api/passports/waiting-readiness/` | autoavaliação de preparo |

Pré-requisitos para gerar um Passport: currículo e vaga normalizados, matching concluído, simulado gerado e respostas corrigidas. Um Passport é único por par currículo/vaga; gerar novamente atualiza o existente.

> Ao contrário dos outros recursos, `/api/passports/<uuid>/` não tem `DELETE` implementado.

### Prompts de IA

| Método | Rota | Finalidade |
|---|---|---|
| `GET` | `/api/prompts/` | Lista prompts |
| `POST` | `/api/prompts/create/` | Cria prompt |
| `GET` | `/api/prompts/<uuid>/` | Consulta prompt |
| `PUT/PATCH` | `/api/prompts/<uuid>/update/` | Atualiza prompt |

`reasoning_effort` é opcional na criação e na atualização: `none`, `low`, `medium`,
`high`, `xhigh`, `max` ou vazio (padrão do modelo). Sem o campo, a criação mantém o nível
da versão ativa. Detalhes em
[Nível de raciocínio por prompt](ai.md#nível-de-raciocínio-por-prompt).

## Reporte de erros

`POST /api/bug-reports/` recebe `multipart/form-data`: `title` (obrigatório,
até 200 caracteres), `description` (opcional, até 5.000), `contact_email`
(opcional) e `screenshot` (opcional, PNG/JPEG/WebP de até 5 MiB). Responde
`201` com `{ "id": "<uuid>" }` após salvar o reporte e, quando enviada, a
imagem. Uma sessão JWT válida vincula o usuário; sem token o reporte é anônimo.
Um token inválido recebe `401`, permitindo ao usuário escolher enviar
anonimamente. Validações retornam `400`, excesso de envios retorna `429` e
falha no armazenamento da imagem retorna `503`. O limite é de 5 envios por
hora por usuário autenticado ou por IP anônimo, usando o cache padrão do Django;
configure cache compartilhado se houver múltiplos processos ou instâncias.

Para habilitar imagens, crie no Supabase Storage um bucket **privado** chamado
`bug-reports`, limitado a 5 MiB e aos tipos `image/png`, `image/jpeg` e
`image/webp`. O limite global do projeto deve ser pelo menos 5 MiB. Configure
no ambiente do **backend**, nunca no frontend:

```env
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_SECRET_KEY=<chave-secreta-do-servidor>
BUG_REPORT_STORAGE_BUCKET=bug-reports
```

O backend envia a chave no cabeçalho `apikey` e acessa o bucket sem expor a
chave ao navegador. Não crie políticas públicas para o bucket. Sem configuração
do bucket, reportes sem imagens continuam disponíveis; reportes com imagens
falham com `503`. No Django admin, usuários com permissão de visualização de
`bug report` podem consultar os reportes e gerar um link de imagem válido por
cinco minutos. A tela é somente leitura; exclusão não é oferecida, evitando
órfãos no bucket. Verifique no deploy o upload e a visualização com uma imagem
real, pois os testes usam um serviço de armazenamento simulado.

O painel de admin do frontend lê os reportes por duas rotas, com a mesma regra
do Django admin: conta staff **e** permissão de visualizar ou alterar
`bug report` (superusuários têm todas). Ser staff não basta, porque os reportes
trazem e-mails de contato e capturas da tela de outras pessoas. Sem login, a
resposta é `401`; sem a permissão, `403`.

| Método | Endpoint | Retorna |
|---|---|---|
| `GET` | `/api/bug-reports/list/` | Todos os reportes, do mais novo para o mais antigo: `id`, `title`, `description`, `contact_email`, `created_at`, `has_screenshot` e `reporter` (`id`, `full_name` e `email`, ou `null` se anônimo). O caminho da imagem no bucket não é exposto. |
| `GET` | `/api/bug-reports/<uuid>/screenshot/` | `{ "url": "..." }`, o mesmo link de cinco minutos do Django admin, com `Cache-Control: no-store`. `404` se o reporte não existe ou não tem imagem; `503` se o armazenamento falhar. |

Para liberar o acesso a uma conta, um superusuário dá a ela a permissão
`bug_reports | bug report | Can view bug report` no Django admin. Sem
superusuário, use o shell:
`user.user_permissions.add(Permission.objects.get(codename="view_bugreport"))`.

## Migrations

As migrations de `users` e `bug_reports` estão versionadas; as demais continuam
ignoradas, conforme a prática existente do projeto. As migrations de `users`
foram recuperadas do histórico local disponível e precisam ser comparadas com
o histórico e o esquema reais do banco antes de qualquer deploy. Execute
`python manage.py showmigrations users bug_reports` no ambiente de destino e
revise diferenças: nomes registrados como aplicados não garantem que o conteúdo
ou esquema correspondam. Se houver divergência, reconcilie com o histórico real;
não recrie migrations iniciais nem use `--fake` sem verificação.

Para um banco novo, execute `python manage.py makemigrations` para gerar as
migrations dos demais apps e depois `python manage.py migrate`. Para um banco já
existente, preserve seus arquivos de migration históricos e aplique a nova
migration de `bug_reports` depois de verificar a compatibilidade.

A coluna `prompts.reasoning_effort` precisa existir antes do deploy do código que a usa:
sem ela, toda chamada de IA falha. No Supabase ela já existe e está registrada como
`ai_core.0005_prompt_reasoning_effort`. O arquivo não está no Git, como os demais de
`ai_core`. Em outro banco, gere a migration com `python manage.py makemigrations ai_core`
e aplique com `python manage.py migrate ai_core`.

## Estado do código

Nenhuma ocorrência de `TODO`/`FIXME`/`XXX`/`HACK` em nenhum arquivo `.py` do backend
(verificado via grep repo-wide, excluindo venv e migrations).

## Fluxo de dados

> Seção reconstruída a partir dos pré-requisitos e dependências já descritos acima
> (ex.: pré-requisitos do Talent Passport) — vale revisar contra o diagrama de arquitetura
> do `README.md` para confirmar se bate exatamente com o desenho oficial do fluxo.

1. **Cadastro e login** (`/api/users/create/`, `/api/login/`) — usuário obtém par de tokens JWT.
2. **Envio de currículo e vaga** (`/api/resumes/`, `/api/job-postings/`) — texto ou PDF é
   normalizado via IA (`resume_normalization`, `job_normalization`) e persistido em formato
   estruturado.
3. **Matching** (`/api/matching/`) — currículo e vaga normalizados são comparados via IA
   (`job_resume_matching_analysis`), gerando score, skills compatíveis/faltantes, forças e
   pontos de melhoria.
4. **Simulado técnico** (`/api/assessments/`) — perguntas são geradas via IA
   (`question_generation`) a partir do currículo e da vaga; respostas do candidato são
   avaliadas em `/api/assessments/<uuid>/result/` via IA (`question_answer`).
5. **Agregação** — as avaliações individuais do simulado são consolidadas por skill em
   código (não é uma etapa de IA).
6. **Talent Passport** (`/api/passports/`) — a partir de currículo, matching e avaliação já
   concluídos, a IA gera perfil (`talent_passport_profile`) e trilha de estudo
   (`talent_passport_study_track`); o dashboard é calculado deterministicamente em código.
