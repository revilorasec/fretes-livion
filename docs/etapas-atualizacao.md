# Atualização por etapas

## 1. Histórico e fotos — 1.7.0
- Ordenação por data, nota e cliente; notas em destaque e acesso direto à coleta.
- Galeria autenticada com ampliação, navegação, download e identificação das fotos recuperadas por ID.
- Carregamento por demanda, duas requisições simultâneas e cache temporário limitado ao navegador.

## 2. Consultas operacionais — 1.7.0
- Inclusão dos registros importados nas consultas e indicadores.
- Propostas não fechadas não contam como fretes abertos nem geram atraso de entrega.
- Entregas históricas com situação conhecida continuam entregues, sem inventar datas.
- Os dados originais e as permissões existentes são preservados.

## Próximas etapas
3. Comparação de propostas em registros relacionados por notas e destino, sem fusão automática.
4. Simplificação de atualizações e verificação em celular real, inclusive câmera.
5. Reconciliação final dos registros e anexos alterados enquanto o AppSheet continua em uso.

## Verificação desta versão
54 testes unitários e de integração passaram localmente. Navegador Chrome isolado: larguras de 320, 390, 768 e 1440 px, miniaturas, navegação entre fotos, marcação de recuperadas, filtros, perfis e exportação. Todos os registros, imagens e exclusões nos testes são fictícios. A câmera física e o conteúdo visual de cada foto histórica não foram verificados por estes testes.
