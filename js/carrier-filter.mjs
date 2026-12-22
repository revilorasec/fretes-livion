export const carrierText=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/\s+/g,' ');
export function createCarrierIndex(db){
 const names=new Map((db.transportadoras||[]).map(t=>[t.id,t.nome_exibicao||t.nome||''])),byRequest=new Map(),options=new Map();
 for(const p of db.opcoes_frete||[]){
  const label=String(p.transportadora_original||names.get(p.transportadora_id)||'').trim(),key=carrierText(label),entry={id:p.id,key,label,chosen:p.escolhida===true,search:carrierText([label,names.get(p.transportadora_id)].filter(Boolean).join(' '))};
  if(key&&!options.has(key))options.set(key,{id:key,label});
  if(!byRequest.has(p.solicitacao_id))byRequest.set(p.solicitacao_id,[]);byRequest.get(p.solicitacao_id).push(entry);
 }
 return {byRequest,options:[...options.values()].sort((a,b)=>a.label.localeCompare(b.label,'pt-BR'))};
}
export function requestCarrierMatches(index,requestId,f={}){
 const offers=index.byRequest.get(requestId)||[],chosen=f.carrierSelection==='chosen',carrier=carrierText(f.carrier);
 if(!chosen&&!carrier)return true;
 return offers.some(p=>(!chosen||p.chosen)&&(!carrier||p.key===carrier));
}
export function historySearchMatches(index,r,f={}){
 if(!requestCarrierMatches(index,r.id,f))return false;
 if(!f.query)return true;
 const names=(index.byRequest.get(r.id)||[]).filter(p=>f.carrierSelection!=='chosen'||p.chosen).map(p=>p.search);
 return carrierText([r.id,r.cliente_original,r.destino_original,r.cidade_destino,r.uf_destino,...r.notas||[],...names].join(' ')).includes(carrierText(f.query));
}
