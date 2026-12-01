# Redesign da experiência de viagem

O projeto conserva o Worker, a aplicação Node independente, os adaptadores D1/SQLite e R2, os módulos privados e a autorização por viagem. A entrada pública e a criação a partir do painel compartilham o mesmo fluxo de sete capítulos.

## Plano

1. Substituir os tokens globais e centralizar a marca. Implementar geografia e a camada artística separadamente do mapa operacional.
2. Conectar seleção de cidades, ordem, noites, datas, perfil, preferências e restrições em um rascunho temporário por navegador.
3. Integrar Discover, escolhas reversíveis, reservas fixas e prévia calculada localmente. Validar a distribuição no servidor na gravação definitiva.
4. Migrar escolhas e atividades em uma transação idempotente, preservar a proteção dos módulos privados e validar atualização aditiva.
5. Testar os fluxos, o pacote distribuído e a publicação no mesmo Site.

## Dados e licenças

As coordenadas das cidades e lugares são provenientes de GeoNames (CC BY 4.0). Os nomes geográficos não indicam que um local está aberto ao público. Os recortes editoriais permitem consulta na fonte. As fronteiras simplificadas do Natural Earth (1:110m, domínio público) servem à ilustração. As fotografias editoriais têm créditos em FOTOGRAFIA.md. Os objetos ilustrados da biblioteca Fluent Emoji são usados sob licença MIT. O globo, os seus monumentos e as composições de interface são procedurais, com Three.js sob licença MIT.

- [GeoNames e licença](https://www.geonames.org/export/)
- [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/)
- [Fluent Emoji](https://github.com/microsoft/fluentui-emoji)


## Experiência implementada

A página inicial e o planejador em `/explorar` são públicos. Uma pessoa pode pesquisar um país, clicar no globo, alternar para o mapa plano, combinar até doze cidades, escolher datas ou uma duração aproximada e distribuir as noites. O perfil, o ritmo, os interesses, o orçamento e o transporte acompanham o rascunho. O Discover aceita gestos horizontais, setas do teclado e botões. Aceites, recusas e itens guardados podem ser revistos antes de montar a viagem.

O catálogo combina 34.255 cidades georreferenciadas e 289 experiências em 20 cidades-base. O globo usa fronteiras simplificadas e as coordenadas das cidades. Em locais sem curadoria, o planejamento de dias e reservas funciona, e a interface informa a falta de sugestões. Fotografias específicas são identificadas pelo lugar. Quando só há fotografia editorial da cidade, o cartão traz a legenda “Vista de”. Preço, acessibilidade, abertura e disponibilidade exigem confirmação junto ao estabelecimento.

O motor ordena visitas por proximidade e prioridade, estima margens conforme distância e modo de transporte, respeita o ritmo e preserva horários fixos. Sobras e escolhas marcadas como talvez aparecem nas alternativas. Viagens entre cidades recebem um intervalo estimado. O usuário pode revisar a sequência antes de aplicar uma sugestão. O mapa diário mostra pontos numerados e permite abrir a navegação. Os tempos são estimativas geográficas. Não incluem trânsito, filas, oferta real de voos ou negociação de tarifas. A consulta operacional de rotas no painel depende da configuração do Google Routes.

## Persistência, colaboração e privacidade

O rascunho local expira após sete dias. Uma prova de sessão aleatória em cookie HttpOnly tem correspondência por hash no banco. A gravação exige essa prova e uma conta autenticada. O servidor resolve as cidades pelo identificador, recalcula o roteiro e grava viagem, entradas, versões e votos em uma transação. O identificador determinístico e a associação exclusiva ao proprietário protegem a repetição de uma tentativa. A base mantém até cinco prévias do rascunho salvo. Datas flexíveis permanecem em aberto e a posição relativa do dia acompanha a atividade.

Descobrir fica disponível também nas viagens existentes. Cada participante registra suas decisões. Duas pessoas interessadas formam um match. A aba exibe as escolhas individuais de quem está usando o painel e a contagem coletiva. Quem pode editar a viagem consegue levar uma descoberta ao roteiro, escolher um intervalo livre ou deixá-la sem horário. A verificação de conflito ocorre na mesma operação que inclui o passeio. Wallet, originais, reservas, despesas, mapas operacionais e administração mantêm os controles prévios.

As etapas do funil são contabilizadas por sessão que aceitou a medição. O painel apresenta contagens e percentuais relativos ao início consentido, tempo até salvar, escolhas médias, retornos ao planejador e pagantes após salvar. A medição não cobre quem recusa o consentimento. O custo variável de API da geração inicial é zero porque o cálculo usa dados distribuídos com o produto. As métricas do provedor de hospedagem e custos da operação comercial ficam fora desse valor.

## Verificação e integrações pendentes

A suíte executa 19 testes com Node.js e SQLite. Os testes específicos do redesign cobrem rotas públicas, geografia, distribuição diária, conflitos, exigência de conta para salvar, expiração, recuperação idempotente, votos individuais, matches e autorização de edição. A suíte anterior cobre, entre outros módulos, Wallet, financeiro, convites e restauração de originais. No navegador foi exercitado o planejamento sem conta de Lisboa, das escolhas no globo à prévia, com revisão dos cards, recarga e pedido de conta apenas ao salvar.

A versão hospedada usa a identidade do ChatGPT. A instalação independente oferece cadastro por e-mail. Serviços de pagamento, e-mail transacional, rotas ao vivo e assistente pago exigem as credenciais e a homologação descritas no README. A cobertura de fotografias individuais, as recomendações em cidades sem curadoria, os horários de funcionamento verificados e a integração com inventário de atrações dependem de fontes adicionais. A aceitação em aparelhos físicos e leitores de tela continua pendente.
