# Consultas e operação — versão 1.9.0

Os filtros do dashboard por empresa, cliente e cidade/UF permanecem durante a navegação. Um aviso nas outras telas permite limpar o filtro geral. Esses filtros apenas organizam os dados já autorizados pela API; não substituem permissões. O formulário de nova cotação respeita a empresa, o cliente e o local selecionados.

As consultas têm campos próprios para cliente, número da nota, local e período da cotação. Digitação aplica a pesquisa após uma pequena pausa; seleções e datas atualizam imediatamente. Não há botão Aplicar filtros. Exportações usam os mesmos registros filtrados e a autorização do servidor.

Cotações em andamento mostram uma ficha por carga ainda sem transportadora escolhida. O agrupamento exige as mesmas notas, empresa, cliente, endereço e ano. Registros incompletos permanecem separados. A ficha abre os dados e as propostas, com IDs e anexos originais preservados. A comparação permite selecionar aguardando escolha, sem escolha, fechadas e as situações das notas.

A escolha na carga agrupada é validada no servidor: autorização, escopo, eTag, substituição explícita, motivo quando acima do menor preço, bloqueios financeiros e carga já coletada/em transporte/entregue. Somente uma proposta fica escolhida para o grupo; os registros não são fundidos.

Entregas em andamento oferecem Confirmar entrega. A operação pede data e mantém a exigência de comprovante ou observação justificando sua ausência. Após a confirmação, a carga passa para Entregue e sai da lista de entregas em andamento. O servidor registra auditoria independente antes e depois da gravação.

Documentos e fotos são apresentados em grupos identificados por nota, cliente, local e cotação, com os arquivos da carga juntos. Os filtros de datas usam a data da cotação. Fotos continuam sendo lidas pela API autenticada existente.

Peso, volumes e peças aparecem em campos separados. Valores zero são preservados. Um campo vazio pode aproveitar um valor consistente de outra proposta da mesma carga; valores conflitantes não são adivinhados. Editar dados da carga permite correções autorizadas, sem alterar a planilha original. A etapa ativa do formulário recebe destaque também durante a rolagem.

Validação desta entrega: 66 testes unitários e de integração; Chrome isolado nas larguras 320, 390, 768 e 1440, usando exclusivamente dados fictícios. Inclui escolha e entrega pelas novas rotas com persistência em memória, filtros globais/automáticos, agrupamento de fotos, edição de carga, perfil de consulta e destaque das etapas. Não houve confirmação de entrega nem troca de transportadora em registros reais durante os testes.
