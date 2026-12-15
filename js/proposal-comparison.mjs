const text=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toLowerCase();
const notes=r=>[...new Set((r.notas||[]).map(text).filter(Boolean))].sort();
// Related means a consultation aid. It never establishes ownership or moves records.
export function comparisonKey(r){
 const n=notes(r),date=String(r.data_solicitacao||''),parts=[r.empresa_id,r.cliente_id,r.uf_destino,r.cidade_destino,r.destino_original].map(text);
 if(!n.length||parts.some(x=>!x)||!/^\d{4}-\d{2}-\d{2}/.test(date))return null;
 return JSON.stringify([...parts,date.slice(0,4),n]);
}
export function comparisonGroups(db){
 const requests=new Map((db.solicitacoes_cotacao||[]).map(r=>[r.id,r])),groups=new Map();
 for(const p of db.opcoes_frete||[]){const r=requests.get(p.solicitacao_id);if(!r)continue;const key=comparisonKey(r)||'request:'+r.id;if(!groups.has(key))groups.set(key,{id:r.id,requests:[],offers:[]});const group=groups.get(key);if(!group.requests.some(x=>x.id===r.id))group.requests.push(r);group.offers.push(p)}
 return [...groups.values()].filter(g=>g.offers.length>1).sort((a,b)=>String(b.requests[0].data_solicitacao||'').localeCompare(String(a.requests[0].data_solicitacao||''))||String(a.id).localeCompare(String(b.id)));
}
export function relatedGroup(db,id){return comparisonGroups(db).find(g=>g.requests.some(r=>r.id===id))||null}
export function comparisonSearch(group,query){const key=text(query);return!key||text(group.requests.flatMap(r=>[r.id,r.cliente_original,r.cidade_destino,r.uf_destino,...(r.notas||[])]).concat(group.offers.map(p=>p.transportadora_original)).join(' ')).includes(key)}
export function dateInputType(value){return /^\d{4}-\d{2}-\d{2}$/.test(String(value||''))?'date':'datetime-local'}
