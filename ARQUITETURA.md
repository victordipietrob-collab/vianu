# Arquitetura e plano de implementação

## Inventário inicial

A pasta do projeto continha apenas diretórios vazios para trabalho e entrega. O anexo termina em “Biblioteca” na seção 29. A base disponível inclui Node 22.23.3 com SQLite e Web Crypto. A aplicação usa módulos ECMAScript, HTML semântico renderizado no servidor e interações progressivas no navegador. A escolha permite executar e testar o mesmo domínio localmente sem instalar pacotes.

## Fases e critérios de saída

1. Fundação. Criar esquema versionado, adapters de persistência, identidade, autorização e controles de concorrência. Validar acesso entre contas e limites do plano.
2. Aquisição. Construir apresentação pública, guias indexáveis e catálogo comercial. Verificar navegação, conteúdo público e cópia de roteiro.
3. Operação da viagem. Unir reservas, roteiro, anexos originais, checklist, lugares, despesas, convites e memórias. Validar criação, leitura, edição, conflitos e filtros de visibilidade.
4. Operação comercial. Integrar o checkout hospedado, eventos assinados, painel e suporte. Validar operações localmente e homologar os provedores com credenciais.
5. Aceitação. Exercitar jornadas completas, visualização mobile e recuperação. Registrar lacunas de produto antes da abertura comercial.

## Componentes e dados

O roteador HTTP identifica o usuário e autoriza cada operação. O domínio usa SQL parametrizado com SQLite local ou D1 no Worker. Usuários participam de viagens como proprietários, editores ou leitores. Reservas, atividades, despesas e listas têm campos comuns pesquisáveis e detalhes específicos validados por módulo. Cada versão de um registro serve de precondição para edições. Documentos têm dono, escopo e armazenamento privado separado. Tokens de sessão e de convite são opacos e armazenados por hash. As operações administrativas registram o responsável. Preços e limites são parâmetros persistentes.

## Integrações

Sites fornece a identidade na hospedagem privada. A execução independente usa cadastro e sessão próprios. E-mail transacional, pagamentos, IA, dados de voo, meteorologia, transporte e câmbio dependem de serviços externos. O acompanhamento da entrega identifica o nível de implementação de cada conexão. O modo manual é o caminho de operação quando um provedor está ausente.

