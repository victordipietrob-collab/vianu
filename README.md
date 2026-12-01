# Vianu

Plataforma de gestão de viagens em português, com um site institucional, uma área do viajante e uma área administrativa. Esta entrega é uma versão de homologação. A matriz em ACOMPANHAMENTO.md indica quais fluxos já podem ser exercitados e o que ainda precisa de desenvolvimento, configuração ou aceite antes de atender clientes.

## Executar

Requer Node.js 22.13 ou posterior com `node:sqlite`. A versão usada na validação foi 22.23.3. Na pasta que contém este arquivo, execute:

```sh
npm start
```

Abra **http://127.0.0.1:4173**. A execução local vem sem usuários ou viagens. Os doze guias editoriais e os três planos são inicializados no primeiro acesso. O primeiro cadastro cria um viajante comum.

- Em **Vamos montar sua viagem**, escolha as cidades, distribua as noites e explore o Discover. Você pode ver o roteiro antes de entrar. Ao salvar, a Vianu vincula as reservas, os passeios e as escolhas à conta. As decisões de implementação e a cobertura estão em [REDESIGN.md](REDESIGN.md).
- Em **Reservas**, use **Importar reserva** para colar uma confirmação ou guardar um original. Confira os campos antes de salvar.
- Em **Wallet**, escolha quem pode ver o documento. **Apresentar** abre o original. A cópia offline dos planos pagos usa uma senha do dispositivo.
- Em **Financeiro**, registre uma despesa, escolha os beneficiários e consulte o acerto. Nos planos pagos, também é possível cadastrar contas manuais. Uma transferência entre suas contas movimenta os saldos separadamente dos gastos.
- Use **Viajantes** para emitir e revogar convites. Um link aberto autoriza o portador autenticado a aceitar. Restringir por e-mail exige comprovação do endereço.
- Em **Perfil**, ajuste os lembretes, abra solicitações de atendimento e encontre o identificador estável da sua conta.

## Configurar a administração

Copie `.env.example` para `.env`. No ambiente independente, configure `ADMIN_ROLES` com o ID da sua conta e um papel, por exemplo `{"ID_DA_SUA_CONTA":"Superadministrador"}`. Reinicie o processo e abra **/admin**. Na versão hospedada, o operador define a mesma variável no ambiente do Site. Os papéis disponíveis são Superadministrador, Financeiro, Conteúdo, Marketing, Suporte, Operações e Técnico. A administração lê métricas e metadados operacionais. Os originais da Wallet são autorizados pela associação à viagem e pela privacidade de cada arquivo.

## Executar verificações

```sh
npm test
npm ci
npm run build
```

Os testes usam diretórios temporários e dados sintéticos. O build gera o Worker ESM em `dist/server`. O servidor independente utiliza SQLite, guarda arquivos fora da pasta pública e aplica migrações versionadas na abertura. O Worker utiliza os bindings D1 `DB` e R2 `BUCKET`. Na hospedagem Sites, a identidade é fornecida pelo gateway confiável da plataforma. Não exponha o Worker diretamente à internet aceitando cabeçalhos de identidade de clientes.

## Variáveis de ambiente

| Nome | Aplicação |
| --- | --- |
| HOST, PORT, DATA_DIR | Interface, porta e armazenamento da execução independente. A interface padrão é loopback. |
| PUBLIC_ORIGIN | Origem HTTPS canônica em produção, sem barra final. Usada para links de acesso, checkout e validação das mutações. |
| ADMIN_ROLES | Mapeamento de IDs administrativos a papéis. |
| RESEND_API_KEY, MAIL_FROM | Envio de magic link e recuperação com remetente verificado. |
| OPENAI_API_KEY, OPENAI_MODEL | Extração estruturada, leitura de recibos, seleção de roteiro e perguntas contextuais, com consentimento. |
| GOOGLE_ROUTES_API_KEY | Serviço opcional de deslocamentos. Habilite Routes API e restrinja a chave no provedor. |
| STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, CHECKOUT_ENABLED | Checkout na execução independente. Ativação depende de HTTPS, webhook acessível e modo coerente. |
| MAIL_INBOUND_DOMAIN, MAIL_INBOUND_SECRET | Gateway próprio de encaminhamento de e-mails com autenticação de remetente. |
| PARTNER_KEYS | Mapeamento JSON de identificadores de parceiros para segredos exclusivos de assinatura. |

A chave do ambiente, os arquivos pessoais, o histórico de teste e a base ativa ficam fora do versionamento. Nenhum serviço pago precisa ser contratado para avaliar os fluxos manuais.

## Migração, backup e recuperação

As migrações locais em `drizzle` são aplicadas em transação e registradas por nome e SHA-256. Acrescente novas migrações para evoluir o esquema. Mantenha o banco e os originais no mesmo volume protegido. Para uma cópia consistente, coloque o processo em manutenção e execute:

```sh
node --env-file-if-exists=.env scripts/backup.mjs /caminho/novo/backup-vianu
```

O utilitário gera um snapshot SQLite, verifica a integridade do banco e confere o tamanho e o hash de cada original. Ele exige uma pasta de destino nova. Para ensaiar a recuperação, duplique o backup em uma pasta de restauração e inicie outra instância local com `DATA_DIR` apontando para a cópia e outra `PORT`. Valide login e downloads na cópia antes de mudar o volume de serviço. O backup contém informações privadas e precisa de proteção própria. A versão D1/R2 requer uma política de exportação e retenção no provedor, com restauração conjunta ensaiada antes de produção.

## Provedores e operação

O servidor Node processa lembretes internos a cada minuto enquanto está em execução. `npm run reminders` permite delegar a verificação a um agendador externo. No Worker, a função agendada está preparada para um trigger de cron. A consulta da caixa de notificações também verifica o período atual. O identificador do evento impede duplicatas.

O checkout da instalação hospedada depende da configuração comercial. Na instalação independente, o endpoint Stripe é `POST /api/stripe/webhook`. Os eventos implementados são `checkout.session.completed`, `checkout.session.async_payment_succeeded` e `invoice.paid`. O portal Stripe deve ser configurado no mesmo ambiente para gerenciar a assinatura. O retorno do navegador apenas abre o histórico. Os testes usam assinaturas sintéticas. A equipe precisa homologar compra, renovação, cancelamento, contestação e reembolso no sandbox antes da abertura comercial. [Checkout](https://docs.stripe.com/api/checkout/sessions/create) · [Webhooks](https://docs.stripe.com/webhooks)

As importações por IA exigem revisão. Texto colado tem prioridade sobre o arquivo. Um usuário pode autorizar o envio de um único comprovante de reserva ou despesa que ele próprio carregou. O backend valida o arquivo e as permissões, solicita um esquema estruturado com `store:false` e exige confirmação antes de registrar. A política de tratamento e retenção do provedor deve ser validada pela operação. [Entradas de arquivo](https://developers.openai.com/api/docs/guides/pdf-files) · [Saídas estruturadas](https://developers.openai.com/api/docs/guides/structured-outputs)

O mapa usa Leaflet 1.9.4 e é carregado por ação do viajante. Os marcadores usam coordenadas informadas, com navegação por endereço quando faltam coordenadas. O mapa solicita apenas os tiles da região visível e apresenta atribuição. Os tiles públicos do OpenStreetMap têm disponibilidade de melhor esforço. Para escala comercial, definir um provedor adequado ao volume e às condições de uso. [Política de tiles](https://operations.osmfoundation.org/policies/tiles/) · [Rotas de transporte público](https://developers.google.com/maps/documentation/routes/transit-route)

## Contrato dos gateways

O gateway de e-mail e os parceiros enviam JSON por HTTPS. Cada chamada inclui `Vianu-Timestamp` (segundos Unix) e `Vianu-Signature`, o HMAC-SHA256 em hexadecimal de `timestamp + "." + corpo original`, com tolerância de cinco minutos. O identificador externo é único por origem. O segredo é exclusivo da integração. Os endpoints devem estar acessíveis ao emissor.

- `POST /api/inbound/partner` recebe o cabeçalho `Vianu-Partner` e os campos `externalId`, `recipient` e `reservation` com título, tipo, fornecedor e campos opcionais. O serviço responde com um link de importação de sete dias. O viajante precisa entrar com o e-mail verificado e revisar os dados.
- `POST /api/inbound/email` recebe `externalId`, `to`, `from`, `senderAuthenticated`, `subject` e `text`. O gateway contratado deve verificar o remetente antes de assinar a mensagem. O endereço aleatório pertence a uma viagem. O texto entra em revisão. O transporte MIME/anexos e a integração DNS ficam a cargo de uma implantação posterior.

## Organização

`src` contém domínio, controle de acesso, integrações e renderização. `public` contém a interface progressiva, fotografias e carteira offline. `test` reúne os testes de integração. `ARQUITETURA.md` contém o plano de fases. `FOTOGRAFIA.md` documenta a origem das imagens. As licenças locais do Leaflet, Inter e Manrope acompanham o código-fonte.

