# Documentação do Frontend — Kando

## Escopo e autoria

A camada de Frontend do Kando foi concebida e desenvolvida por  Nícolas [![GitHub](https://img.shields.io/badge/GitHub-NicolasSG-181717?style=flat&logo=github)](https://github.com/NicolasSG) 

## Visão geral

O frontend do Kando é uma aplicação React que conduz a pessoa candidata pelo fluxo de envio de currículo e vaga, análise de compatibilidade, simulado, dashboard, trilha de estudo e Talent Passport.

## Stack

- React 19 (19.2.7) e Vite (8.1.1) — SPA pura, sem Next.js
- React Router (`react-router-dom`, v7.18.1)
- Axios para comunicação com a API
- Mantine (`@mantine/core`) e Material UI (`@mui/material`) para componentes
- `devicon`, `lucide-react` e `@phosphor-icons` para ícones; `react-hot-toast` para notificações
- jsPDF para exportar o certificado
- Canvas/compositor de imagens para o Talent Passport
- `react-pdf` e `react-dropzone` para upload e visualização de PDF
- `react-archer` e `@react-spring/web` para elementos visuais/animações (ex.: trilha de estudo)

## Estrutura principal

```text
frontend/src/
  pages/        # telas da aplicação
  components/   # componentes reutilizáveis e layout
  services/     # chamadas à API e composição de imagem
  hooks/        # estado e lógica reutilizável
  routes/       # rotas públicas e autenticadas
  utils/        # utilitários do fluxo
```

> **Divergência conhecida:** `routes/routeConfig.js` lista uma rota `/report` que **não
> existe** em `AppRoutes.jsx` (ver seção "Rotas" abaixo). Pode ser uma rota planejada e nunca
> implementada, ou removida sem atualizar essa lista de config — vale confirmar com o time
> antes de tratar `routeConfig.js` como fonte de verdade das rotas.

## Rotas

| Rota | Tela | Finalidade |
|---|---|---|
| `/` | HomePage | Página inicial |
| `/login` | Login | Autenticação |
| `/signup` | Signup | Criação de conta |
| `/forgot-password` | ForgotPassword | Pedido de link para redefinir a senha |
| `/verify-email/:uid/:token` | VerifyEmail | Confirmação do e-mail do cadastro |
| `/reset-password/:uid/:token` | ResetPassword | Escolha da nova senha |
| `/upload` | UploadProfile | Envio de currículo e vaga |
| `/upload/reliability` | Reliability | Autoavaliação de preparo |
| `/score` | Score | Resultado do matching |
| `/simulation/instructions` | SimulationInstructions | Instruções do simulado |
| `/simulation/questions` | SimulationQuestions | Perguntas e respostas |
| `/dashboard` | Dashboard | Desempenho e recomendações |
| `/study-path` | StudyPath | Trilha de estudo |
| `/talent-passport` | TalentPassport | Certificado e compartilhamento |

As rotas de produto usam `ProtectedRoute` e exigem sessão ativa. As rotas de autenticação
(`/login`, `/signup`, `/forgot-password`, `/verify-email/...` e `/reset-password/...`) são
públicas.

## Painel de administração

O painel fica em `/admin` e só abre para contas com `is_staff`. O `AdminRoute` consulta
`GET /users/<user_id>/` (hook `useCurrentUser`) e mostra um aviso para quem não é staff.
O backend confere `is_staff` de novo em cada endpoint de admin. Para quem é staff, o
`Header` mostra um link "Admin" ao lado do botão Sair.

O painel usa componentes do Mantine (`AppShell`, `Table`, `Modal` etc.) em vez do CSS
próprio das outras telas. As seções ficam registradas em `pages/admin/adminSections.js`:
as rotas `/admin/<path>`, o menu lateral e os cards da página inicial do painel saem dessa
lista. Para criar uma seção nova, crie a página em `pages/admin/<seção>/` e acrescente um
item com `path`, `label`, `description`, `icon`, `Component` e, se precisar, `children`.

| Rota | Tela | Finalidade |
|---|---|---|
| `/admin` | AdminHome | Cards das seções |
| `/admin/users` | UserList | Funil por etapa e lista de usuários, com busca e filtro |
| `/admin/users/:userId` | UserDetail | Dados da conta e um cartão por fluxo (currículo + vaga) |
| `/admin/users/:userId/:resumeId/:jobId?etapa=` | FlowDetail | Uma aba por etapa, do currículo à trilha, com o JSON completo |
| `/admin/prompts` | PromptList | Lista dos prompts, com versão ativa, nível de raciocínio e variáveis |
| `/admin/prompts/:key` | PromptEditor | Edição do texto e do nível de raciocínio, histórico, diff e restauração de versões |
| `/admin/bug-reports` | BugReportList | Reportes enviados pelo botão de reportar erro, do mais novo para o mais antigo |
| `/admin/bug-reports/:reportId` | BugReportDetail | Reporte completo, com link para a pessoa que enviou e a imagem |

Na edição de prompts, cada publicação cria uma versão nova e a anterior fica no histórico.
Restaurar uma versão antiga publica o texto e o nível de raciocínio dela como versão nova.
A tela bloqueia a publicação quando falta uma variável que o código preenche
(`utils/promptPlaceholders.js` segue as mesmas regras do `string.Template` do backend). Os
níveis de raciocínio e seus nomes ficam em `pages/admin/prompts/reasoningEffort.js`, com os
mesmos valores de `Prompt.ReasoningEffort` no backend.

Na seção de usuários, um fluxo é um par currículo + vaga. A API não tem esse registro:
`pages/admin/users/candidateFlows.js` monta os fluxos juntando as listas de cada etapa, e
currículo ou vaga sem par vira um fluxo só com aquela metade (`-` na URL). As telas só leem:
abrir uma pessoa nunca gera passaporte nem chama a IA. O JSON vem da IA e pode fugir do
formato, então os painéis passam todo campo por `aiData.js` antes de mostrar.

A seção de reportes de erro exige, além de `is_staff`, a permissão "view bug report" do
Django, a mesma do Django admin. Sem ela, o backend responde `403` e a tela explica qual
permissão falta. A imagem fica num bucket privado: o detalhe pede ao backend um link válido
por cinco minutos só quando abre e carrega a imagem sem `Referer`. A lista já traz todos os
campos, então o detalhe lê a mesma lista e escolhe o reporte, sem rota própria.

## Autenticação e sessão

Após login ou cadastro, o frontend armazena:

```text
localStorage.token   # access token JWT
localStorage.user_id # UUID do usuário
```

O token é enviado no header:

```text
Authorization: Bearer <token>
```

No logout, token, `user_id` e estados locais relacionados ao fluxo são removidos.

### Login com Google, confirmação de e-mail e redefinição de senha

- **Login com Google:** `components/auth/GoogleSignInButton.jsx` carrega o Google Identity
  Services só nas telas de login e cadastro e envia o `credential` para `POST /auth/google/`.
  O Kando devolve o mesmo par `access`/`user_id` do login por senha. Se o Google estiver
  indisponível ou bloqueado, o login por e-mail e senha continua disponível. Um e-mail que já
  tem conta por senha recebe o aviso de conflito (409 `google_email_conflict`).
- **Cadastro por senha:** depois do `201`, o `JoinForm` não faz login. Ele mostra "Confira seu
  e-mail" (`components/auth/EmailVerificationNotice.jsx`) com o botão "Reenviar link". O mesmo
  aviso aparece quando o login volta `403` com o código `email_verification_required`.
- **`/verify-email/:uid/:token`:** pede a senha do cadastro, confirma e volta para `/login`
  com a mensagem "E-mail confirmado. Entre para continuar."
- **`/forgot-password` e `/reset-password/:uid/:token`:** a primeira pede o e-mail e mostra a
  mesma mensagem para qualquer e-mail aceito. A segunda pede a nova senha com confirmação e
  volta para `/login` com "Senha redefinida. Entre com sua nova senha."
- **Erros em comum:** `429` usa o `Retry-After` (`hooks/useRetryAfter.js`) e bloqueia o envio
  durante a contagem. Falha de rede ou `502/503/504` mostra o aviso de serviço indisponível e o
  botão vira "Tentar novamente" (`isServiceUnavailable` em `utils/errors.js`).
- **Token na URL:** `frontend/vercel.json` aplica `Referrer-Policy: no-referrer` às duas rotas com
  token de e-mail, e `index.html` repete a política para todo o app. O mesmo arquivo faz as
  rotas abrirem direto, sem 404. Ele precisa ficar na pasta raiz do projeto na Vercel
  (`frontend`), porque ela ignora os `vercel.json` de outras pastas.
- **Configuração:** `VITE_GOOGLE_CLIENT_ID` no frontend e `GOOGLE_CLIENT_ID` no backend devem
  ser o mesmo client ID, e a origem do frontend precisa estar nas origens JavaScript
  autorizadas do cliente OAuth.

> **Onde isso acontece no código:** a gravação ocorre em `utils/auth.js` (`completeSignIn`,
> chamado pelo `JoinForm` nos dois tipos de login); a leitura, em `hooks/useAuth.js` (usado pelo
> `ProtectedRoute`) e nos interceptors Axios dos três services listados abaixo; a remoção
> acontece em `components/layout/Header.jsx` (logout) e também ao montar `pages/Login.jsx`.
> Não há cookie nem Context API/provider de auth dedicado — é `localStorage` puro.

## Integração com a API

A URL-base da API é configurada por variável de ambiente:

```env
VITE_API_URL=http://localhost:8000/api
```

Os clientes Axios em `services/api.js`, `services/simulationService.js` e
`services/talentPassportService.js` usam `import.meta.env.VITE_API_URL` e
enviam automaticamente o JWT quando disponível.

```http
Authorization: Bearer <access_token>
```

> **Débito técnico conhecido:** cada um desses três arquivos cria sua própria instância
> `axios.create()` e seu próprio interceptor, em vez de compartilhar uma configuração única
> — duplicação já assinalada em comentário no próprio código-fonte.

Principais services:

| Arquivo | Responsabilidade |
|---|---|
| `services/api.js` | cadastro, login, login com Google, confirmação de e-mail, redefinição de senha, usuários, currículos, vagas e matching |
| `services/simulationService.js` | criação, consulta e envio das respostas do simulado |
| `services/talentPassportService.js` | Passport, dashboard, trilha e autoavaliação |
| `services/passportService.js` | adaptação dos dados para o certificado visual |
| `services/imageComposer/` | composição do certificado em canvas |
| `utils/uploadTracker.js` | coordenação das requisições assíncronas de upload, matching e simulado |

> **Nota:** nenhum mock ou dado hardcoded foi encontrado substituindo chamada real de API —
> todas as telas com dados consomem a API de fato. Os únicos arquivos "falsos" no projeto são
> stubs vazios **sem consumidores** (não são mocks ativos em uso hoje):
> `services/githubService.js` e `services/resumeService.js` (ambos com comentário explícito
> "not implemented"), e os hooks `hooks/useProfileAnalysis.js` e `hooks/useSimulation.js`
> (placeholders retornando `{}`, também sem uso real em nenhuma tela).

### Fluxo integrado

1. A pessoa candidata envia currículo e vaga.
2. O frontend cria o matching e encaminha para a tela de score.
3. O simulado é carregado com perguntas geradas pelo backend.
4. As respostas são enviadas para correção; é possível pular uma pergunta, que é enviada como resposta vazia.
5. Dashboard, trilha e Passport usam os dados reais da API.

## Score e simulado

A tela de score exibe skills compatíveis e lacunas. Quando há muitas skills, mostra as seis primeiras e oferece **"Ver mais"**.

Ela abre logo após a comparação e, depois, pelo link **"Compatibilidade"** do `Header`. Mostra
sempre a comparação mais recente, como o Dashboard, a trilha e o Passport:

- **Sem comparação, ou comparação que falhou:** mostra o motivo e o botão "Comparar vaga". Se só
  a consulta falhou, o botão é "Tentar novamente".
- **Simulado desta vaga já corrigido:** "Começar teste" vira "Simulado já realizado", que abre o
  mesmo aviso do link "Simulado" do menu.

A tela e o link do menu descobrem se o simulado foi corrigido em `GET /assessments/`, pelo par
currículo + vaga da última comparação (`utils/simulation.js`). O menu consulta só no clique e, se
a consulta falhar, abre as instruções. A chave `kando_simulation_completed` do `localStorage` não
diz de qual vaga é o simulado, então só define se o logo leva ao Dashboard ou a "Comparar vaga".

No simulado:

- perguntas usam o campo `prompt` da API;
- respostas usam o campo `answer`;

## Débitos técnicos conhecidos

Não há marcadores formais `TODO`/`FIXME` no frontend, mas há trabalho incompleto sinalizado
diretamente no código:

- Stubs/placeholders sem uso real (`githubService.js`, `resumeService.js`,
  `useProfileAnalysis.js`, `useSimulation.js` — ver seção "Integração com a API").
- Duplicação de `axios.create()`/interceptor entre `api.js`, `simulationService.js` e
  `talentPassportService.js`.
- Um `console.error` de debug esquecido em `hooks/useImageComposer.js` (linha 33).
- Um "Caveat" documentado em `utils/uploadTracker.js`: o rastreamento de promises usa um
  **slot único** (não é por usuário/aba), e é **sobrescrito silenciosamente** caso um novo
  ciclo de upload/matching/simulado comece antes do anterior terminar — vale atenção em
  cenários de múltiplas abas ou uploads concorrentes. Cada login limpa esse slot
  (`completeSignIn`), para uma conta não ver requisições de outra na mesma aba.
- A divergência entre `routes/routeConfig.js` e `AppRoutes.jsx` (rota `/report`), já
  sinalizada na seção "Estrutura principal".
