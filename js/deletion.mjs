const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
export const ongoingQuote = row => ['rascunho', 'cotando', 'aguardando_cotacoes', 'cotacoes_recebidas', 'em_analise'].includes(normalize(row?.status));
