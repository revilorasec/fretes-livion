# Exportação Excel — 1.10.0

Os relatórios tabulares são exportados como .xlsx com abas Resumo, Por UF, Entregas, Prazos, Cargas, Propostas e Filtros. O resumo contém três gráficos nativos e editáveis do Excel. As planilhas de dados têm filtros, cabeçalho fixo, valores numéricos, moeda e datas formatadas.

O relatório mantém os IDs filtrados da tela e reaplica transportadora e apenas vencedoras ao resultado atual da API. As propostas respeitam os mesmos critérios. Cargas com várias cotações são contadas uma vez no resumo, usando o mesmo vínculo de carga do aplicativo. Fretes consolidados consideram somente carga com vencedora única e valor informado; conflitos e valores ausentes são indicados.

A previsão usa primeiro o agendamento com o cliente, depois a data prometida pela transportadora e depois a previsão calculada. Atraso é contado em dias corridos, pela entrega real ou pela data de referência no Brasil para pendentes. Falta de previsão ou data real fica explicitamente sem classificação de pontualidade.

A API mantém autenticação, escopo e permissão de valores. Sem permissão financeira, não envia colunas monetárias nem detalhes de valores nas propostas; o Excel usa contagens para os gráficos. Texto é gravado como texto literal, inclusive entradas começando por sinal de igual. Não há macros, links externos ou fórmulas executáveis em células de dados.

O gerador usa OOXML e ZIP sem dependência nova em produção. A validação usa testes de domínio/API, navegador isolado e openpyxl no CI com arquivos fictícios. Os arquivos originais e anexos não são alterados.
