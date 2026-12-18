# Gestor IXTV

Painel web para revendas de IPTV gerenciarem **clientes, planos, servidores, renovações, cobranças Pix e mensagens de WhatsApp**, com automações de cobrança, área do cliente e página de pagamento.

Este documento descreve a arquitetura, a configuração, todas as rotas e os módulos com suas funções.

> Os demais arquivos Markdown do projeto continuam fora do git (`.gitignore`). Só este README é versionado.

---

## Sumário

1. [Visão geral](#1-visão-geral)
2. [Arquitetura](#2-arquitetura)
3. [Como rodar](#3-como-rodar)
4. [Variáveis de ambiente](#4-variáveis-de-ambiente)
5. [Telas do painel](#5-telas-do-painel)
6. [Rotas do backend](#6-rotas-do-backend)
7. [Módulos e funções](#7-módulos-e-funções)
8. [Núcleo (core)](#8-núcleo-core)
9. [Frontend (Next.js)](#9-frontend-nextjs)
10. [Scripts, testes e CI](#10-scripts-testes-e-ci)
11. [Integração com a API de WhatsApp](#11-integração-com-a-api-de-whatsapp)

---

## 1. Visão geral

| Área | O que faz |
|---|---|
| **Clientes** | Cadastro com até duas contas (servidor, plano, vencimento), teste grátis, arquivamento, histórico, senha IPTV protegida, renovação individual ou conjunta. |
| **Cadastros** | Planos, servidores (com créditos), aplicativos e dispositivos. |
| **Cobrança** | Regras automáticas (antes, no dia e depois do vencimento; após o cadastro; fim do teste), envios programados (campanhas) e disparo manual. |
| **Pagamentos** | Pix estático (chave própria) ou integrações: Mercado Pago, Asaas, OpenPix, PagBank, Pagar.me, AbacatePay, PushinPay, Efí, Inter, PicPay, Stripe. Confirmação por webhook e renovação automática. |
| **WhatsApp** | Aparelhos por conta, QR Code ou código, envio de mensagens, mídia, áudio, Status (stories), recusa de ligações, acompanhamento de entrega (✓/✓✓/lido). |
| **Área do cliente** | O cliente final entra com usuário e senha IPTV, vê o vencimento e renova pelo Pix. |
| **Conta** | Dados, Pix, senha, 2FA (TOTP), sessões ativas, backup dos próprios dados. |
| **Sistema (admin)** | Erros do sistema. |
| **Avisos** | Notificações no painel e push no navegador (PWA). Biblioteca de APKs para download. |

---

## 2. Arquitetura

```
 Navegador ──► Frontend Next.js 16 (SSR)  ──►  Backend NestJS 12 + Express 5  ──► MySQL (TLS)
                (apps/web)                     (apps/api)                       │
                                                  │                             │
                                                  ├──► API WhatsApp (sendwpp)   │
                                                  ├──► Provedores de pagamento  │
                                                  └──► Worker de automações ────┘
```

- **Monorepo** com `apps/api` (backend), `apps/web` (frontend), `shared` (código comum aos dois) e `scripts`.
- **Frontend Next.js:** renderiza todas as telas. Cada página chama o backend (`loadSitePage`) e recebe **só os campos daquela tela** (contratos em `frontendPageData.ts`).
- **Backend NestJS + Express:** controllers por módulo, middlewares de sessão, CSRF, rate limit e autorização. Formulários enviam POST normal ou `x-gestor-action: 1` (resposta JSON).
- **Supervisor** (`scripts/runtime/run-stack.mts`): sobe frontend, backend e, opcionalmente, o worker. Na hospedagem eles conversam por **sockets internos**, sem portas abertas.
- **Automações:** rodam *inline* no backend ou num *worker* separado (`GESTOR_AUTOMATIONS_MODE`). Com mais de uma cópia do site no ar, uma **trava no MySQL** (`GET_LOCK`) garante que só uma executa.
- **Sessões** no MySQL (`express-mysql-session`), com cookies separados para o painel e para a área do cliente.
- **Hospedagem:** Hostinger (LiteSpeed + Node 22), com HTTPS terminado antes do Node (Cloudflare/LiteSpeed) e `trust proxy` restrito.

---

## 3. Como rodar

```powershell
npm install          # também prepara o Next e o connect-flash (postinstall)
npm run dev          # supervisor em modo dev: frontend (porta 80), backend (3001), worker (3002)
npm run check        # typecheck + testes + build do backend + build dos assets
npm run build        # build completo de produção
npm start            # produção (verifica o build antes: prestart)
```

**Modo dev:**
- **Usa o banco configurado no `.env`.** Use um banco de desenvolvimento: tudo o que for alterado no painel vale nesse banco.
- **Automações desligadas:** nenhuma regra dispara sozinha (`automationPolicy.ts`).
- **Envios manuais saem de verdade** pelo WhatsApp configurado em `WHATSAPP_API_URL`.
- O backend usa a porta 3001. Se rodar o `sendwpp` no mesmo PC, use outra porta para ele (ex.: 3005).

---

## 4. Variáveis de ambiente

### Essenciais
| Variável | Descrição |
|---|---|
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | MySQL. |
| `DB_TRANSPORT` / `DB_SSL` / `DB_SSL_CA` | Conexão criptografada com o banco (TLS com verificação do nome do host). |
| `SESSION_SECRET` | Assina os cookies de sessão. **Em produção, precisa de 32+ caracteres** e não pode ser o padrão de dev, senão o servidor não sobe. |
| `APP_URL` | Endereço público (links de pagamento, mídia, sitemap). |
| `WHATSAPP_API_URL`, `WHATSAPP_API_TOKEN` | API de WhatsApp (`sendwpp`). |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | E-mail da recuperação de senha. Sem `SMTP_HOST` e `SMTP_FROM`, nenhum e-mail é enviado. Porta 465 usa TLS; 587 usa STARTTLS. |
| `TOTP_ENCRYPTION_KEY_FILE` | Arquivo com a chave que criptografa os segredos do 2FA. |

### Segurança e rede
| Variável | Descrição |
|---|---|
| `COOKIE_SECURE` | Cookies só por HTTPS (padrão em produção). |
| `ENFORCE_HTTPS` | Redireciona HTTP → HTTPS. |
| `TRUSTED_PROXY_CIDRS` | Proxies confiáveis para ler o IP real do visitante. |
| `SHARED_RATE_LIMITS` | Contadores de rate limit no MySQL, compartilhados entre cópias do site. |
| `DATA_ENCRYPTION_WRITE`, `DATA_ENCRYPTION_REQUIRED` | Criptografia (AES-256-GCM) de segredos gravados no banco. `REQUIRED=true` impede subir sem chave. |
| `WEBHOOK_SECURITY_FILE` | JSON com os segredos de assinatura dos webhooks de pagamento, por conta e provedor. |

### Processos e automações
| Variável | Descrição |
|---|---|
| `AUTOMATIONS_ENABLED` | `true` liga as automações (só em produção). |
| `GESTOR_AUTOMATIONS_MODE` | `inline` (no backend) ou `process` (worker separado). |
| `LOCAL_MODE` | Força o modo local (sem automações). |
| `FRONTEND_PORT`, `BACKEND_PORT`, `WORKER_PORT`, `HOST`, `PORT` | Portas (dev e hospedagem). |
| `WA_SEND_MIN_DELAY`, `WA_SEND_MAX_DELAY` | Intervalo entre envios de uma regra. |
| `WA_SESSION_*_PATH` | Caminhos das rotas da API de WhatsApp (permite trocar de provedor). |
| `PUSH_PUBLIC_KEY`, `PUSH_PRIVATE_KEY`, `PUSH_CONTACT_EMAIL` | Notificações push (VAPID). |
| `LOG_LEVEL`, `LOG_VERBOSE`, `GESTOR_COMPACT_LOGS` | Logs. |

---

## 5. Telas do painel

| Grupo | Tela | URL | Descrição |
|---|---|---|---|
| Operação | Dashboard | `/dashboard` | Resumo: ativos, vencendo, vencidos, receita, mapa por estado/país, pendências. |
| | Clientes | `/clientes` | Lista com busca, filtros, arquivados, ações (renovar, mensagem, link de pagamento, histórico). |
| | Teste | `/clientes-em-teste` | Clientes em período de teste. |
| | Transações | `/transacoes` | Pagamentos e renovações. |
| | Relatórios | `/relatorios` | Previsão de caixa (30 dias), resumo de 12 meses, lucro por servidor com CSV, recuperação de vencidos, conversão de testes e indicações. |
| | Cupons | `/cupons` | Cupons de desconto (percentual ou fixo, validade, limite de usos, uma vez por cliente). |
| Cadastros | Planos, Servidores, Aplicativos, Dispositivos | `/planos` etc. | Catálogos usados no cadastro do cliente. |
| Comunicação | Avisos | `/avisos` | Notificações e biblioteca de APKs. |
| | Status | `/status` | Status (stories) do WhatsApp, com agendamento. |
| | Mensagens | `/mensagens` | Modelos de mensagem com variáveis (`{nome}`, `{vencimento}`, `{cobranca_pix}`…). Cada card mostra onde a mensagem é usada e quando é enviada. |
| | Automação | `/automacao` | Regras, central de disparos e envios programados. |
| | Respostas automáticas | `/respostas-automaticas` | Liga/desliga e regras: palavras que o cliente manda → cobrança Pix, vencimento ou mensagem própria. Mostra as últimas respostas. |
| | WhatsApp | `/whatsapp` | Aparelhos, conexão, recusa de ligações. |
| Conta | Integração de pagamento | `/integracao-pagamento` | Escolha e configuração do provedor. |
| | Configurações | `/minha-conta` | Dados, Pix, senha, 2FA, sessões, backup. |
| | Acessos de clientes | `/acessos-clientes` | Quem acessou a área do cliente. |
| **Sistema** (admin) | Erros do sistema | `/admin/erros` | Erros do servidor e das telas, agrupados, últimos 30 dias. |
| Público | Início, Sobre, Contato, Aparelhos, Termos, Privacidade | `/`, `/sobre`… | Site público. |
| | Área do cliente | `/area-cliente` | Login do cliente final e renovação. |
| | Pagamento | `/pagar/:token`, `/p/:token`, `/r/:alias` | Página de pagamento Pix do cliente. |

---

## 6. Rotas do backend

Todas as telas acima têm um `GET` que devolve os dados. Abaixo, as ações e APIs.

### Autenticação e conta
| Rota | Descrição |
|---|---|
| `GET/POST /login`, `POST /login/segundo-fator`, `POST /login/cancelar` | Login com senha e, se ativo, código 2FA. Limite: 5 tentativas a cada 15 min por IP. |
| `POST /login/esqueci`, `GET/POST /login/redefinir` | "Esqueceu a senha?": link por e-mail, válido por 30 min e uma única vez (o banco guarda só o hash, em `password_resets`). A resposta não revela se o e-mail existe. A troca encerra as sessões da conta. Limite: 10 a cada 15 min por IP. |
| `GET/POST /register` | Cadastro de conta. |
| `POST /logout` | Sair. |
| `GET/POST /api/session/activity`, `GET/POST /api/session/confirm` | Controle de inatividade e confirmação de identidade. |
| `GET /api/account/two-factor`, `POST /api/account/two-factor/:action` | Ativar e desativar o 2FA. |
| `POST /minha-conta`, `POST /minha-conta/pix`, `GET /minha-conta/backup`, `POST /minha-conta/sessoes/revogar` | Dados, Pix, backup e encerrar sessões. |

### Clientes e catálogos
| Rota | Descrição |
|---|---|
| `GET /clientes`, `GET /api/clientes` | Lista (página e API paginada). |
| `POST /clientes` | Criar, editar, arquivar, renovar, enviar mensagem (ação no corpo). |
| `GET /clientes/:id/historico`, `/clientes/:id/planos-renovacao`, `/clientes/:id/link-pagamento` | Histórico, opções de renovação, link de pagamento. |
| `GET /api/clientes/:id/senha` | Revela a senha IPTV (exige login recente). |
| `GET/POST /clientes/preferencias/mensagem-pagamento` | Mensagem padrão de pagamento. |
| `GET/POST /planos`, `/servidores`, `/aplicativos`, `/dispositivos` | Catálogos. |

### Relatórios e cupons
| Rota | Descrição |
|---|---|
| `GET /relatorios` | Página de relatórios. |
| `GET /relatorios/transacoes.csv?mes=AAAA-MM` | Vendas do mês em CSV (Excel em português). |
| `POST /relatorios` | `action=indicacao` (dias de bônus por indicação) ou `action=recuperacao` (cria a sequência de recuperação, pausada). |
| `GET/POST /cupons` | Lista, cria, edita, pausa e apaga cupons (cupom já usado é pausado, não apagado). |

### Automação e mensagens
| Rota | Descrição |
|---|---|
| `POST /automacao` | Criar, editar, ativar, apagar e disparar regras e envios programados. |
| `GET /api/automacao/status`, `/api/automacao/central` | Situação dos envios do dia. |
| `POST /api/automacao/previa` | Prévia da mensagem para um cliente. |
| `POST /api/automacao/midia`, `GET /envios/midia/:userId/:arquivo` | Anexo dos envios agendados: imagem até 10 MB ou vídeo até 64 MB. A leitura é pública (nome aleatório), para o `sendwpp` baixar. |
| `GET /automacao/regra/:id/recebedores`, `/automacao/clientes` | Quem recebe a regra hoje. |
| `POST /mensagens` | Criar, editar e apagar modelos. |

### Pagamentos
| Rota | Descrição |
|---|---|
| `GET /pagar/:token`, `/p/:token`, `/r/:alias` | Página pública de pagamento (alias curto com limite de 60/min por IP). |
| `POST /pagar/:token/criar` | Gera a cobrança Pix (10 a cada 5 min por IP). Aceita `cupom`. |
| `GET /pagar/:token/status/:pagamentoId` | Consulta se foi pago. |
| `POST /webhook/{mercadopago,asaas,openpix,pagbank,pagarme,abacatepay,pushinpay,efi,efi/pix,inter,…}` | Confirmação dos provedores, com **assinatura verificada** (HMAC, RSA ou ECDSA). |
| `POST /pagamentos/:id/confirmar-renovacao` | Confirmação manual de renovação. |
| `GET/POST /integracao-pagamento` | Configuração do provedor. |

### WhatsApp, Status e avisos
| Rota | Descrição |
|---|---|
| `GET/POST /whatsapp`, `GET /whatsapp/status`, `POST /whatsapp/device/:id/:op` | Aparelhos e conexão. |
| `POST /webhook/whatsapp/delivery` | Avisos de entrega vindos do `sendwpp` (token obrigatório). |
| `GET/POST /respostas-automaticas` | Tela e ações das respostas automáticas (salvar, pausar, apagar, ordem, ligar). |
| `POST /webhook/whatsapp/incoming` | Mensagens de texto dos clientes vindas do `sendwpp` (token obrigatório), para a resposta automática. |
| `GET/POST /status`, `GET /status/historico`, `GET /status/:id/imagem` | Status (stories). |
| `GET /notificacoes`, `POST /notificacoes/...` | Notificações do sino. |
| `GET /push/public-key`, `POST /push/subscribe`, `/push/unsubscribe` | Push no navegador. |
| `/api/avisos/apks`, `/a/:token`, `/downloads/apk/:token` | Biblioteca e download de APKs. |

### Área do cliente
| Rota | Descrição |
|---|---|
| `GET/POST /area-cliente/login`, `POST /area-cliente/sair` | Login com usuário e senha IPTV (10 tentativas a cada 15 min por IP). |
| `GET /area-cliente`, `POST /area-cliente/renovar`, `GET /area-cliente/renovacoes`, `GET /area-cliente/sessao` | Painel do cliente e renovação. |

### Admin (`/admin/*`: admin + login recente para escrever)
| Rota | Descrição |
|---|---|
| `GET /admin/erros`, `POST /admin/erros/:id/apagar` | Erros do sistema. |
| `GET /admin/security/events` | Últimos 100 eventos de segurança (JSON). |

### Outras
`GET /healthz` (saúde), `POST /api/erros` (relato de erro do navegador, mesma origem, 60 a cada 15 min por IP), `GET/POST /api/termos/aceite`, `GET /sitemap.xml`, `GET /em-breve/:slug`, `GET /ix-streaming`.

---

## 7. Módulos e funções

Em `apps/api/src/modules/`. Cada módulo costuma ter um `*.controller.ts` (rotas Nest) e um `*.workflow.ts` (regras de negócio, independentes do HTTP).

### account
| Arquivo | Funções |
|---|---|
| `account.workflow.ts` | `createAccountWorkflow`: dados da conta, Pix, troca de senha, backup dos dados do usuário. |

### auth
| Arquivo | Funções |
|---|---|
| `auth.service.ts` | `AuthService`: login, cadastro, logout. |
| `loginAttempts.ts` | `createLoginAttempts`: conta tentativas e bloqueia força bruta. |
| `sessionSecurity.ts` | `sessionLimits` (inatividade e duração máxima), `startSessionSecurity`, `hasRecentAuthentication`, `credentialRevision`. |
| `twoFactor.ts` | `createTwoFactorService`, `authenticator`, `validTotpStep`: 2FA TOTP com proteção contra reuso de código. |
| `twoFactorVault.ts` | `persistentTwoFactorVault`: chave do 2FA fora do banco e das pastas públicas. |
| `termsAcceptances.ts` | `createTermsAcceptanceRecorder`: registro do aceite dos termos. |

### automation
| Arquivo | Funções |
|---|---|
| `automation.workflow.ts` | `createAutomationWorkflow`: tela de Automação, regras padrão, ações. |
| `cobrancaAutomatica.ts` | `processarCobrancaAutomatica`: executa uma regra para todos os destinatários. |
| `cobrancaDestinatarios.ts` | `consultaDestinatariosCobranca`, `selecionarDestinatarios`, `diasDoVencimentoDaRegra`, `regraPorVencimento`, `agruparAvisosCobranca`, `mensagemCobranca…`: quem recebe e com qual texto. |
| `cobrancaDisparoManual.ts` | `dispararRegraManual`: "Disparar agora". |
| `cobrancaEnvioRegistro.ts` | `reservarEnvioCobranca`, `finalizarEnvioCobranca`, `enviarComRegistro`…: **reserva antes de enviar**, para nunca mandar duas vezes. |
| `cobrancaRitmo.ts` | `delayEntreEnvios`, `deveExecutarNoDia`. |
| `cobrancasScheduler.ts` | `startCobrancasScheduler`, `executarCobrancasAutomaticas`, `executarCobrancasAutomaticasUmaVez`. |
| `campanhas.ts`, `campaigns.workflow.ts` | `lerCampanha`, `campanhaPodeExecutar`, `campanhaExpirada`, `createCampaignActions`: envios programados. |
| `automationHistory*.ts` | Histórico de envios e limpeza. |
| `automationPreview.ts` | `createAutomationPreview`. |
| `schedulerLock.ts` | `withSchedulerLock`: uma execução por vez. |
| `inlineAutomations.ts` | `createInlineAutomations`: automações dentro do backend. |

### backup
| Arquivo | Funções |
|---|---|
| `backup.ts` | `gerarDumpSql`, `rodarBackupAgendado`: dump SQL do banco. |
| `dailyBackup.ts` | `createDailyBackup`: um backup por dia (`gestor-AAAA-MM-DD.sql`, ou `.sql.enc` se houver chave). Só apaga o anterior depois de confirmar que o novo está completo. |
| `backupScheduler.ts` | `startBackupScheduler`, `stopBackupScheduler`. |

### catalogs, plans-servers
| Arquivo | Funções |
|---|---|
| `catalog.service.ts` | `CatalogService`: aplicativos e dispositivos. |
| `catalogSeeds.ts` | `seedMensagensPadrao`, `jaSemeou`, `marcarSemeado`: modelos padrão, criados uma vez. |
| `creditos.ts` | `debitarCreditos`: créditos do servidor na renovação. |
| `plans.service.ts`, `servers.service.ts`, `plans-servers.store.ts` | Planos e servidores. |

### clients
| Arquivo | Funções |
|---|---|
| `clientListing.ts` | `clientListing`: busca, filtros e paginação. |
| `clientMutations.ts`, `clientMutationContext.ts` | `createClientMutationWorkflow`, `createClientMutationHelpers`: todas as alterações de cliente. |
| `clientCreateAction.ts`, `clientSaveAction.ts` | Criar e editar. |
| `clientRenewalActions.ts`, `renovacaoConjunta.ts` | `createPlanRenewalAction`, `createPaymentAction`, `renovarPlanosDoCliente`, `validarPlanoAdicional`. |
| `autoRenovacao.ts` | `renovarClienteAutomatico`, `verificarCreditosServidor`: renovação após o pagamento confirmado. |
| `clientMutationOperations.ts` | `createClientOperationGuard`: **impede aplicar a mesma operação duas vezes** (clique duplo, reenvio). |
| `clientWhatsappAction.ts`, `clientMessageUpload.ts` | Enviar mensagem ao cliente (com anexo). |
| `clientHistory.ts` | `readClientHistory`, `createClientActivityWriter`: linha do tempo do cliente. |
| `createTrial.ts` | `createTrialWorkflow`: teste grátis. |
| `linkCliente.ts` | `tokenDoCliente`, `urlPagamentoDoCliente`: link de pagamento (token aleatório de 128 bits). |
| `renovacoesPendentes.ts`, `renewalTracking.ts` | Renovações aguardando confirmação. |

### dashboard
`createDashboardWorkflow`, `loadDashboardAttention`, `resumirAcessos`, `dashboardState`/`invalidateDashboard` (cache), `contasSql`/`rotuloConta`, `geo.ts` (`ufFromTelefone`, `paisFromTelefone`).

### downloads
`createApkLibrary`, `validateApk` (confere que o arquivo é mesmo um APK), `apkFileName`: biblioteca de aplicativos com link de download.

### messages
`createMessagesWorkflow`: modelos de mensagem. A lista informa, para cada modelo, as regras que o usam (origem, quando envia, se está ativa).

### monitoring
| Arquivo | Funções |
|---|---|
| `errorReports.ts` | `recordErrorReport`, `listErrorReports`, `deleteErrorReport`, `pruneErrorReports`, `installErrorReportRoutes`. |
| `errorReportFormat.ts` | `redactErrorText` (remove senhas e tokens do texto), `cleanErrorPath`, `isSameOriginReport`. |
| `deliveryTracker.ts`, `deliveryMonitoring*.ts` | Acompanha cada envio automático e abre alerta quando algo falha ou atrasa. |
| `schedulerHealth*.ts` | Batimento do agendador: detecta automação parada. |

### notifications, push
`notificar`, `listarNotificacoes`, `marcarLida`, `limparTodas`, `sincronizarAlertasCreditos`; `enviarPushParaUsuario`, `vapidPublicKey`.

### payments
| Arquivo | Funções |
|---|---|
| `paymentProvider.ts` | `getProvider`, `escolherProvedor`, `carregarConfigsDoUsuario`, `salvarConfig`, `normalizeStatus`. |
| `providers/*.ts` | Um arquivo por provedor (12) e `mtls.ts` para certificados (Efí/Inter). |
| `paymentWebhooks.ts` | `authenticateWebhook`, `webhookSecurityFor`: confere a assinatura de cada provedor. |
| `paymentWorkflow.ts`, `payment-defaults.ts` | Criar cobrança, consultar status, página de pagamento. |
| `paymentConfirmation*.ts` | `createPaymentConfirmationWorkflow`, `queuePaymentConfirmation`: confirma, renova e avisa o cliente, **uma vez só** por pagamento. |
| `paymentReconciliation.ts` | Confere pagamentos pendentes junto ao provedor. |
| `paymentChecks.ts` | `claimPaymentCheck`: evita checagens simultâneas. |
| `pixConfig.ts`, `mensagemPix.ts`, `linkPagamentoUrl.ts` | Pix da conta, mensagem de confirmação, URL de pagamento. |

### portal (área do cliente)
`createPortalWorkflow` (login com usuário e senha IPTV, renovação), `PortalAuthGuard`, `servePortalSession`/`notifyPortalAccessChanged` (sessão ao vivo).

### status
`createStatusWorkflow`, `executarAgendados` (publica no horário), `removerStatusNoHorario`, `removerStatusExpirados`, `validStatusMedia`, `statusUploadMiddleware`.

### transactions
`createTransactionsWorkflow`, `transactionDetails`, `createTransactionHistoryRetention`.

### whatsapp
| Arquivo | Funções |
|---|---|
| `whatsapp.ts` | Cliente da API `sendwpp`: `enviarTexto`, `enviarMidia`, `enviarAudio`, `enviarCobrancaPix`, `enviarMensagemModelo` (modelo + variáveis + Pix + anexo), `enviarMensagemModeloComRetry`, `postarStatus`, `apagarStatus`, `verificarConexaoSessao`, `aguardarSessaoConectada`, `montarMensagem`, `normalizarTelefone`, `confirmarResultadoEnvio`. |
| `whatsapp.workflow.ts` | `createWhatsappWorkflow`: tela de aparelhos. Cada conta ganha uma sessão própria (`u<id>-principal`). |
| `messageDeliveryStatus.ts` | `registerWhatsappMessageDelivery`, `acceptWhatsappDeliveryEvents`: guarda ✓/✓✓/lido por mensagem (90 dias). |
| `messageAttachment.ts` | `prepareMessageAttachment`. |

### growth
| Arquivo | Funções |
|---|---|
| `growthSchema.ts` | `ensureGrowthSchema`: tabelas `cupons` e `indicacao_recompensas` e colunas `pagamentos.cupom_id`/`valor_original`, `clientes.indicado_por`, `users.indicacao_dias` (criadas ao iniciar). |
| `cupomRules.ts`, `cupons.ts` | `createCouponApplier`/`aplicarCupom` (valida e calcula o desconto), `descontoEmCentavos`, `listarCupons`, `installCouponRoutes`. |
| `reportData.ts`, `reports.ts` | `resumoMensal`, `previsaoDeCaixa`, `vencidosPorFaixa`, `conversaoDeTestes`, `transacoesCsv`, `dadosRelatorios`, `installReportRoutes`. |
| `recovery.ts` | `createRecoverySequence`: mensagens e regras "Vencidos" de 7, 15 e 30 dias, criadas pausadas. |
| `referrals.ts` | `createReferralRewards`, `createReferralRewardJob` (a cada 10 min): quem indicou ganha dias quando o indicado paga pela primeira vez. |

### Outros
`health` (`/healthz`), `landing` (site público e aceite de termos), `placeholder` (páginas "em breve").

---

## 8. Núcleo (core)

Em `apps/api/src/core/`.

| Pasta | Arquivo | Função |
|---|---|---|
| config | `env.ts` | Lê e valida o ambiente. Em produção, recusa `SESSION_SECRET` fraco. |
| | `http.ts` | helmet, CSP com nonce, HSTS, `trust proxy` só para proxies conhecidos. |
| | `storagePaths.ts`, `processResources.ts` | Pastas persistentes e limites de threads. |
| db | `mysql.ts` | Pool MySQL com parâmetros nomeados (`:id`): **todas as consultas são parametrizadas**. |
| | `namedLock.ts` | Trava `GET_LOCK` enquanto uma tarefa roda. |
| | `poolLifecycle.ts` | Respeita o limite da hospedagem (500 conexões novas por hora). |
| | `sessionStore.ts`, `startup.ts` | Sessões no MySQL e checagem do banco ao subir. |
| http | `publicServer.ts`, `serveNext.ts`, `internalSockets.ts` | Servidor público, Next e sockets internos entre processos. |
| lib | `logger.ts`, `errorSink.ts` | Logs estruturados. Erros vão para "Erros do sistema". |
| | `http.ts`, `publicNetwork.ts` | Chamadas externas com limite de tamanho e bloqueio de rede interna (SSRF). |
| middleware | `auth.ts` | `requireAuth`, `requireAdmin` (consulta `is_admin` no banco a cada acesso), `exposeLocals`. |
| | `csrf.ts` | Token CSRF por sessão, comparação segura. |
| | `sessions.ts`, `sessionSecurity.ts`, `recentAuthentication.ts` | Cookies separados (painel e cliente), expiração por inatividade e duração máxima, login recente para ações sensíveis. |
| | `rateLimits.ts` | Limites por rota (tabela na seção 12). |
| | `errorHandler.ts` | Nunca mostra SQL ou credenciais ao usuário. |
| | `nativeRoutes.ts` | Webhooks, admin e erros. |
| | `frontendPages.ts`, `frontendActions.ts`, `assets.ts`, `invalidarCache.ts` | Ligação com o Next, ações, arquivos públicos e cache do dashboard. |
| runtime | `automationLeader.ts`, `supervisorLifecycle.ts`, `runtimeStorage.ts` | Uma só cópia roda as automações; ciclo de vida dos processos. |
| security | `secretVault.ts`, `storedSecrets.ts` | Criptografia AES-256-GCM de segredos com rotação de chaves (`gestor:v2:`). |
| | `databaseTls.ts`, `localDatabasePolicy.ts` | TLS obrigatório com o banco e regras para banco local. |
| | `accountSessions.ts`, `securityEvents.ts`, `sharedRateStore.ts` | Sessões ativas, eventos de segurança, rate limit compartilhado. |
| | `safeError.ts`, `runtimeSecurity.ts`, `publicBuild.ts`, `automationPolicy.ts` | Erros seguros, checagens ao subir, build público, política de automações. |
| web | `frontendPageData.ts`, `pageResponse.ts` | Contrato de dados por tela: **só os campos necessários** vão ao navegador. |

---

## 9. Frontend (Next.js)

`apps/web/`:
- `app/`: rotas do Next. As telas do painel ficam em `app/panel/*` e as URLs públicas são reescritas (`/clientes` → `/panel/clientes`).
- `features/<tela>/`: componentes de cada tela (`clientes`, `automacao`, `mensagens`, `erros`, `pagamentos`, `area-cliente`, `dashboard`, `whatsapp`…).
- `components/`: layout (`PanelShell` com o menu lateral, `NativePanel`) e UI (`PanelSearch`, `NativeDialog`, `PanelNotice`, `Icon`).
- `lib/siteBackend.ts`: `loadSitePage()` busca os dados da tela no backend, repassando o cookie. Admin sem permissão vê "página não encontrada".
- `lib/browser/`: scripts do navegador (sino de notificações, telefone com DDI, relato de erros, temas).
- Estilos em `public/assets/css/` (minificados no build). PWA com service worker e página offline.

---

## 10. Scripts, testes e CI

| Script | Descrição |
|---|---|
| `scripts/runtime/run-stack.mts` | Supervisor (dev e produção). |
| `scripts/build/*.mts` | Build do backend (esbuild), dos assets (CSS) e do Next; notas de versão; verificação antes do start. |
| `scripts/check/*.mts` | `check-types` (TypeScript em backend, frontend, scripts e navegador), `check-public-assets` (nada sensível em `public/`). |
| `scripts/deploy/*.mts` | Checagem de deploy e entrada da hospedagem. |
| `scripts/backup/restore-backup.mts` | Restaurar um backup (`npm run security:restore`). |
| `scripts/automation/run-scheduled.mts` | Rodar as automações uma vez (`npm run automation:run-once`). |

**Testes** (`npm test`, 97 testes em `tests/`): cobranças automáticas e agendador, trava de líder, mutações de cliente (sem duplicidade), TLS do banco, relatos de erro, webhooks de pagamento, confirmação de pagamento, renovação com duas contas, status da API de WhatsApp, formatação.

**CI** (`.github/workflows/check.yml`): a cada push e pull request, roda `npm ci`, `typecheck` e `test` no Node 22.

---

## 11. Integração com a API de WhatsApp

- O gestor chama o `sendwpp` com `WHATSAPP_API_URL` + `WHATSAPP_API_TOKEN`.
- **Todos** os envios de Pix (manual pelo cliente, "Disparar agora", automações, confirmação de renovação) passam por `enviarMensagemModelo` → `/api/messages/send/pix`. O formato do botão é definido no `sendwpp` (`PIX_BUTTON_FORMAT`) e vale para todos.
- Respostas `429`/`503` (nada saiu) podem ser repetidas. `202`/`500` (pode ter saído) viram "envio sem confirmação" e **não são repetidas**.
- Os avisos ✓✓/lido chegam em `POST /webhook/whatsapp/delivery` e aparecem no histórico do cliente.
- **Resposta automática** (liga em WhatsApp, nasce desligada): o `sendwpp` repassa as mensagens de texto para `POST /webhook/whatsapp/incoming`; `autoReply.ts` aplica a primeira regra da lista que combinar (modo "contém" ou "exata", palavras a ignorar), acha o cliente pelo telefone e responde com a cobrança Pix (ou o link, sem chave Pix), a data de vencimento ou um texto próprio. Cada mensagem é respondida uma vez e cada regra tem seu tempo para não repetir o mesmo número.
- Ordem de deploy quando as duas partes mudam: **primeiro o `sendwpp`, depois o gestor**.
