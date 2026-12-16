const number = value => value === '' || value == null ? null : Number(String(value).replace(/\s/g, '').includes(',') ? String(value).replace(/\./g, '').replace(',', '.') : value);
export function rankProposals(offers) {
  const active = offers.filter(p => !/cancel|expir|não fech|nao fech/i.test(p.status || p.proposalStatus || ''));
  const priced = active.filter(p => number(p.valor ?? p.freight) > 0);
  const fastest = active.filter(p => number(p.prazo ?? p.deadline) != null && number(p.prazo ?? p.deadline) >= 0);
  const lowest = priced.length ? Math.min(...priced.map(p => number(p.valor ?? p.freight))) : null;
  const byType = new Map();
  for (const p of fastest) { const type = p.tipo_prazo || p.deadlineType || 'corridos', days = number(p.prazo ?? p.deadline); byType.set(type, Math.min(byType.get(type) ?? Infinity, days)); }
  const cheapest = priced.filter(p => number(p.valor ?? p.freight) === lowest);
  return { cheapest, lowest, fastest: fastest.filter(p => number(p.prazo ?? p.deadline) === byType.get(p.tipo_prazo || p.deadlineType || 'corridos')), comparableDeadlines: byType.size <= 1 };
}
