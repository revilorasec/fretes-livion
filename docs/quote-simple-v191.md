# Cotação com várias transportadoras — 1.9.1

Preencha empresa, cliente, destino e carga uma vez. A proposta mostra os campos essenciais; número, validade, anexo e observações ficam em uma seção opcional. Use **Cotar com outra transportadora** para guardar a proposta atual e preencher a próxima, mantendo nota, peso, volumes e peças.

Ao salvar, é criada uma solicitação com uma carga e várias propostas. O comparativo destaca o menor preço e o menor prazo informado. Prazos úteis e corridos são identificados separadamente. Propostas canceladas, expiradas e não fechadas ficam fora da recomendação. A escolha continua sendo uma decisão do usuário. Uma carga pode ser salva antes de receber propostas.

O Excel é lido no navegador e enviado à API autenticada como JSON com os bytes codificados. O servidor valida nome, tamanho e assinatura XLSX, preserva o original e registra o cadastro em auditoria. A rota continua aceitando multipart para clientes antigos. Erros de rede preservam os campos e permitem tentar novamente; operações POST não são repetidas automaticamente.

Cotações em rascunho, cotando, aguardando cotações, com cotações recebidas ou em análise podem ser excluídas com um clique por quem tem `fretes.excluir_registro`, dentro do seu escopo. A autorização é verificada no servidor. Auditoria independente, arquivos físicos, pagamentos e vínculos externos continuam protegidos. A autorização anterior para exclusão de outros estados e cadastros permanece restrita às identidades já configuradas.

Verificação: 77 testes de domínio/API e navegador isolado com dados fictícios. Inclui Excel com falha de rede e nova tentativa, preenchimento automático, duas propostas para uma única carga, recomendação e exclusão por operador autorizado. Não executar exclusões, escolhas ou confirmações de entrega reais para testar.
