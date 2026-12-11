# Cotação de Fretes · versão 1.6.0

## Atualização 1.6.0: carga, celular e exclusão simples

O romaneio agora preenche dez campos revisados: os sete campos iniciais, Volumes, Total peças e Observações da carga. As observações vêm somente do bloco 3. REGRAS / OBSERVAÇÕES DE AGENDAMENTO, respeitando os limites das células mescladas; os contatos e instruções de email à direita ficam fora. Bloco vazio produz observação vazia. Volumes e peças são inteiros não negativos, opcionais em modelos antigos; valores inválidos exigem revisão. Não há execução de fórmulas ou instruções do documento.

As fotos iniciais e adicionais têm botões Tirar foto e Escolher da galeria. A câmera solicita captura traseira por `capture=environment`, uma imagem por vez, acumulando as fotos; galeria aceita múltiplas. Há prévia, contagem e remoção antes de salvar, até quatro iniciais e as demais em adicionais. Mantêm-se JPG/PNG/WebP e 20 MB por arquivo. Inputs têm fonte de 16 px no celular, alvos de toque de pelo menos 44 px e área segura inferior. A abertura efetiva da câmera depende do navegador e sistema do celular; não foi testada em aparelho físico.

A transportadora é pesquisável por nome e o seletor mostra somente nomes. A modalidade da proposta herda a modalidade única da etapa 2. Cobertura ausente no cadastro é informada sem exigir justificativa; incompatibilidade explícita de UF/modalidade continua exigindo motivo, com aviso separado do nome.

Por solicitação posterior do usuário, a regra de exclusão foi alterada: somente Cesar Oliver e Marcelo Vilela, identificados pelos emails Microsoft autenticados e normalizados `cesar.oliver@livionsolutions.com.br` e `marcelo.vilela@livionsolutions.com.br`, com acesso interno ao app, podem excluir. Outro administrador continua bloqueado no servidor. Uma confirmação Sim, excluir envia `confirmed:true` junto ao ID, tipo e eTag; não se exige justificativa nem digitação do ID. Isso vale para cotações, cadastros, destinos, propostas e anexos deste aplicativo, sem ampliar permissões de outros módulos do portal. Auditoria independente e backup continuam obrigatórios; nenhuma exclusão real foi feita para teste.

Cadastros sem uso podem ser removidos. Quando há referências históricas, o cadastro é marcado como excluído/inativo e desaparece das listas e novas operações, preservando os IDs e dados das cotações anteriores. PUT comum não pode alterar os marcadores de exclusão nem reativar registros excluídos. A exclusão de uma proposta escolhida limpa seleção, indicadores e estados pendentes; se já existe coleta realizada, exige retirar a cotação completa. Anexos removidos da operação deixam de ser acessíveis pela API, mas arquivos físicos e auditoria permanecem. Bloqueios financeiros existentes não foram removidos.

Verificação: 51 testes Node com dados fictícios; navegador isolado em 320/390/768/1440 px para formulário, captura acumulada por inputs de arquivo, remoção da prévia, upload/vínculo de foto fictícia, busca de transportadora e exclusão simples com perfil simulado de Marcelo. Os dez campos do Excel real foram comparados com leitura tipada independente; não houve envio nem cadastro desse arquivo para teste. Sessão real de Marcelo e câmera física Android/iPhone não foram verificadas.

## Atualização 1.5.1: ações no topo e cores

O botão Anexar romaneio Excel fica no início da nova cotação, antes das etapas e dos campos. Uma faixa amarela explica o preenchimento. Ações principais usam laranja escuro com texto branco; ações secundárias usam amarelo com texto escuro. Bordas e textos têm contraste mais forte. Exclusões e alertas preservam sua semântica. O fluxo, a API e os dados não mudaram. Conferência no navegador isolado em desktop e celular, reaproveitando os testes do fluxo de romaneio.

## Atualização 1.5.0: cadastros, CNPJ e romaneio

O menu Cadastros reúne Clientes, Transportadoras e Empresas, com busca, criação, edição e inativação. Clientes têm destinos e respectivos CNPJs. A atualização administrativa pelo histórico completa cadastros e vínculos de forma aditiva e idempotente; não inventa CNPJs nem altera valores de frete/carga. Os códigos de empresa previamente importados são aliases confiáveis de autorização, sem aceitar aliases enviados pela requisição.

Na nova cotação, informar um CNPJ válido preenche cliente, UF, cidade e endereço quando existe um único destino permitido para a empresa. Havendo mais de um, o usuário escolhe. Alterar o CNPJ limpa seleções anteriores. A busca utiliza o cadastro interno; não consulta serviços públicos externos.

O cadastro por romaneio lê XLSX de até 20 MB, nas abas Pesagem/Romaneio do modelo. Extrai somente CNPJ de destino, endereço para transporte e etiquetas (prioritário), nome do cliente, UF, cidade, valor da NF e peso total. Usa valores salvos no Excel, sem executar fórmulas, macros, links ou instruções do documento. Campos ausentes exigem revisão manual. CNPJ numérico preserva zeros iniciais. O usuário confere os sete campos e a empresa antes de gravar. O leitor utiliza APIs nativas do navegador, sem dependência externa.

A API valida sessão, permissão, empresa, sete campos e eTag. Reaproveita cliente/destino compatíveis, arquiva o XLSX no OneDrive e audita a operação. O arquivo fica acessível no cadastro apenas ao escopo autorizado e com permissão de valores. Falha antes da gravação limpa apenas o upload recém-criado. Dentro da cotação, também preenche valor das notas e peso do rascunho; não cria uma cotação automaticamente.

Excluir cadastro exige a mesma identidade exclusiva do proprietário, justificativa, confirmação explícita e auditoria independente. Cadastros usados por cotações, propostas, documentos, pagamentos ou outros vínculos impeditivos são bloqueados; a opção Inativar preserva o histórico. Empresas continuam restritas ao administrador.

Verificação: 44 testes Node com dados fictícios e handlers reais (armazenamento/autenticação simulados), além do navegador em 1440/390 px para CNPJ, cadastros, permissões e um cadastro fictício via XLSX, upload e preenchimento do rascunho. O arquivo de referência fornecido pelo usuário foi lido no navegador e os sete campos foram comparados com leitura tipada independente; esse teste não cadastrou nem enviou o arquivo real. Não foram executadas exclusões reais para teste. Login e gravação em produção por outros perfis não foram verificados.

## Atualização 1.4.1: substituição por Excel

A área administrativa de Importação e migração permite conferir e aplicar um pacote JSON gerado por leitura tipada do Excel original, sem alterá-lo. A operação é exclusiva de Cesar Oliver autenticado no Microsoft Graph e com perfil administrador. Modos: `merge` preserva lançamentos fora da fonte; `replace` deixa exatamente os IDs da fonte e remove os demais registros operacionais, conforme a confirmação digitada `SUBSTITUIR <quantidade>`.

A prévia informa inclusões, atualizações, remoções, preservação de anexos, datas não convertidas e linhas com bloco final deslocado. A confirmação vincula fonte, digest e eTag; concorrência exige nova prévia. Campos, cores e referências originais ficam no legado. O bloco final deslocado é reconhecido somente quando o separador DADOS NOTA contém número e a última coluna está vazia. Valor por peça é recalculado como frete escolhido dividido por peças, com denominador ausente/zero indefinido. Referências de arquivo importadas não são declaradas disponíveis sem localização física.

Antes de qualquer substituição é obrigatório um snapshot integral e imutável em `Backups/antes_importacao_excel_*`, além do backup diário. Auditoria independente registra fonte, digest, registros removidos, caminho do backup e confirmação da aplicação. Pagamentos, cancelamentos existentes e vínculos externos impeditivos bloqueiam a aplicação; não são contornados. Arquivos físicos e auditoria permanecem. A função de download do banco é exclusiva da mesma identidade administrativa. O Excel, o pacote com dados e os backups não são publicados no repositório.

Verificação adicional: seis testes fictícios de substituição exata, preservação de anexos, mapeamento, datas Excel, bloqueio de outros administradores, integridade/financeiro, concorrência, confirmação, ordem de backup/auditoria/gravação e falha de backup. Total: 31 testes automatizados.

Repaginada limitada ao aplicativo independente `fretes-livion`. Referências: `expense-overview.css`, `expense-overview-ui.js` e `docs/expense-overview.md` do Portal Livion. Não adiciona dependências, tabelas ou migração do banco operacional.

## Interface e regras reaproveitadas

Menu claro, superfícies flat, tipografia Segoe UI, azul e cores foscas da referência. Dashboard com indicadores clicáveis, movimentações recentes e alertas textuais. Histórico com filtros independentes de busca, situação, empresa, datas e alerta; CSV utiliza dados reautorizados pela API e o recorte da tela. Desktop de 1440 px e celular de 390 px, com tabelas adaptadas e menu horizontal no celular.

Preserva cadastros, vínculos empresa/cliente/destino, propostas, seleção justificada de proposta, cálculo de datas, fluxo de cotação, coleta, entrega, fotos, PDFs e indicadores operacionais existentes. Os indicadores operacionais continuam aplicando os critérios do fluxo v1.3.0; os alertas visuais também consideram o histórico. As cores históricas não são regravadas: vermelho para problema/extravio/atraso, laranja para atenção/SEFAZ/pendência, cinza escuro para não fechado ou cancelado, verde para entregue e azul para andamento. Todos têm texto correspondente.

Frete por peça = valor da proposta escolhida ÷ quantidade de peças. Quantidade ausente ou zero produz “—”, sem inventar valor. Os indicadores de frete por kg, por volume e percentual sobre notas permanecem. O servidor recalcula os indicadores dos registros alterados.

## API e autorização

`api/index.ts` é a entrada da Edge Function `freight-api`. `runtime.mjs` consulta a API existente `portal-api/context`, que valida a sessão Microsoft e as permissões atuais; consulta também `/me` no Microsoft Graph para obter a identidade autenticada. Não utiliza email ou permissões enviados pelo navegador. PIN não concede acesso ao armazenamento Microsoft.

Leitura, gravação, anexos e exportação do aplicativo passam pela API. Ela verifica acesso a `fretes`, empresas autorizadas, recorte de cliente quando existente e as ações `fretes.visualizar_valores`, `criar_cotacao`, `editar_cotacao`, `aprovar_cotacao` e `excluir_registro`. Usuário sem valores recebe campos monetários redigidos, sem documentos financeiros nem valores em CSV. Campos financeiros redigidos são preservados na gravação de outros dados. As atualizações preservam registros fora do recorte, IDs e campos históricos. O servidor rejeita remoções por PUT, transferências de vínculos, cancelamento sem fluxo próprio, aprovação não autorizada e múltiplas propostas escolhidas.

Cadastros de clientes/destinos/transportadoras seguem as ações de criação e edição. Empresas exigem administrador por definirem o escopo de autorização. Alterações de clientes compartilhados com empresas fora do escopo exigem administrador. Não há atualmente usuários parceiros autorizados a Fretes no portal; o esquema legado não define vínculo parceiro/transportadora para leitura segura, portanto esse caso retorna escopo vazio até existir vínculo explícito.

O banco continua no OneDrive, na pasta corporativa configurada. A API usa o token delegado Microsoft existente. Gravações preservam backup diário sem substituição, inclusive sob conflito, e utilizam eTag/If-Match. Anexos são obtidos por ID autorizado e transmitidos pela API, sem devolver URLs públicas temporárias do Graph. Envio mantém o limite de 20 MB e suporte a upload em partes. A limpeza de upload exige escopo e ausência de vínculo no banco.

**Limite de segurança do armazenamento:** esta implementação controla as rotas do aplicativo. Não revoga permissões já concedidas diretamente à pasta no Microsoft 365. Quem tem acesso direto ao OneDrive pode operar os arquivos fora do app; impedir isso exige revisar as permissões da pasta e adotar uma identidade de serviço com acesso exclusivo, o que não foi feito nesta repaginada.

## Cancelamento e exclusão

Cancelamento utiliza `fretes.excluir_registro`, exige motivo e confirmação digitada, mantém cotação, propostas, anexos e vínculos, registra autor/data/motivo e encerra os estados operacionais de coleta/entrega. Registros cancelados não aceitam edição comum.

A exclusão na API segue a regra atual da versão 1.6.0 descrita acima: Cesar e Marcelo, identidade Microsoft validada, confirmação simples por operação e eTag atual. Outro administrador ou email fornecido no corpo não concede essa capacidade. Bloqueios de pagamentos e de integridade continuam aplicados. A regra não consulta sistemas financeiros externos sem vínculo no documento operacional.


São removidos a cotação e seus registros operacionais dependentes. Arquivos físicos, backups e o histórico de auditoria permanecem. Uma fotografia dos registros removidos e a justificativa são registradas antes da gravação em `access_audit`, tabela independente já existente no portal; após a gravação, outro evento confirma a conclusão. Falha da auditoria prévia interrompe a operação. OneDrive e Postgres não compartilham uma transação: uma falha após a gravação pode deixar apenas o evento de intenção, com a fotografia e o identificador da operação para reconciliação. O cliente deve recarregar antes de tentar novamente; eTag impede repetição sobre uma revisão antiga.

## Verificação

- `node --test tests/security.test.mjs tests/graph-store.test.mjs`: 25 testes com dados fictícios, handlers reais e Microsoft Graph/armazenamento/auditoria simulados. Inclui perfis, APIs diretas, exportação, identidade falsificada no corpo da requisição, administrador bloqueado, confirmação, justificativa, financeiro, vínculos, auditoria indisponível, criação de rascunho, preservação de campos e registros, concorrência, backup e uploads.
- `node tests/browser.mjs`: Chrome headless em perfil temporário Windows, desktop 1440 px e celular 390 px, interface real conectada a handler local com dados fictícios. Dashboard, histórico, filtros, CSV, cálculo por peça, detalhes, formulário novo, confirmação e permissões de proprietário/outro administrador/consulta, sem transbordamento horizontal da página ou erros JavaScript. A navegação não grava dados; as exclusões fictícias são verificadas nos testes da API.
- Não foram executados cancelamentos, exclusões, pagamentos, uploads ou alterações em dados reais para testar.
- A verificação autenticada real depende de sessão Microsoft disponível e acesso delegado ao OneDrive. Os testes simulados não comprovam login de produção por múltiplos perfis nem gravação real no Graph.

O endpoint público `/health` informa versão e modo. Rotas operacionais rejeitam requisições sem uma sessão Microsoft validada pelo portal.

## Publicação

Frontend publicado pela branch `main` de `revilorasec/fretes-livion`. Backend publicado como `freight-api` no projeto Supabase do Portal Livion, com autenticação própria no corpo da função (verificação JWT do gateway desativada para aceitar tokens Microsoft). Requer apenas as variáveis de ambiente padrão `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`, disponíveis no runtime. Não publicar arquivos operacionais, backups, anexos, tokens, segredos ou perfis de navegador no GitHub.
