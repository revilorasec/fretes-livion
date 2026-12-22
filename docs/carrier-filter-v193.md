# Histórico por transportadora — 1.9.3

O histórico permite escolher a transportadora e alternar entre todas as propostas e apenas as vencedoras/escolhidas. Os critérios são aplicados à mesma proposta: uma oferta perdedora da Braspress não aparece como vencedora porque outra transportadora ganhou a mesma carga.

A busca livre inclui nomes de transportadoras. A lista mostra as transportadoras da cotação e identifica a vencedora quando existe. O detalhe também informa seu nome, além do valor para usuários autorizados.

Os filtros continuam automáticos e combinam com cliente, nota, situação, datas e filtros gerais do dashboard. A exportação usa os IDs do resultado filtrado. Transportadoras antigas/inativas presentes no histórico continuam pesquisáveis. O filtro usa somente as propostas já autorizadas e recebidas pela tela.

Nenhum vencedor é criado ou alterado e não há migração de dados nesta mudança. Testes de domínio cobrem propostas perdedoras/vencedoras, valores zero, ausência de escolha, acentos e escopo. O teste de navegador usa dados fictícios e executa também no CI.
