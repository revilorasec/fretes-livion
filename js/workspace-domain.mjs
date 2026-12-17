import{comparisonKey}from'./proposal-comparison.mjs';
export const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/\s+/g,' ');
export const locationKey=r=>norm([r.cidade_destino,r.uf_destino].filter(Boolean).join(' / '));
export function matchesRequest(r,f={}){return(!f.company||r.empresa_id===f.company)&&(!f.client||r.cliente_id===f.client)&&(!f.location||locationKey(r)===f.location)&&(!f.note||(r.notas||[]).some(n=>norm(n).includes(norm(f.note))))&&(!f.from||String(r.data_solicitacao||'').slice(0,10)>=f.from)&&(!f.to||String(r.data_solicitacao||'').slice(0,10)<=f.to)}
// Somente na apresentação. Não retirar referências do cadastro nem da gravação.
const EMPTY_SHA256='e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
export function isEmptyPhotoCopy(file){
 return file.tipo==='foto_carga' && !!file.vinculo_inferido && file.tamanho===0 &&
  file.hash_sha256===EMPTY_SHA256 && / \(\d+\)\.[^.]+$/.test(file.nome_original||'');
}
export function scopeDatabase(db,f={}){
 const requests=(db.solicitacoes_cotacao||[]).filter(r=>matchesRequest(r,f)),ids=new Set(requests.map(x=>x.id)),out={...db,solicitacoes_cotacao:requests};
 for(const key of ['opcoes_frete','cargas','coletas','entregas','volumes','anexos'])out[key]=(db[key]||[]).filter(x=>ids.has(x.solicitacao_id)||key==='anexos'&&!x.solicitacao_id&&(!f.company||x.empresa_id===f.company)&&(!f.client||[x.cliente_id,x.entidade_id].includes(f.client))&&!f.location);
 out.anexos=out.anexos.filter(a=>!isEmptyPhotoCopy(a));
 const clients=new Set(requests.map(x=>x.cliente_id));for(const link of db.vinculos_empresa_cliente||[])if(!f.company||link.empresa_id===f.company)clients.add(link.cliente_id);
 out.empresas=(db.empresas||[]).filter(x=>!f.company||x.id===f.company);out.clientes=(db.clientes||[]).filter(x=>(!f.client||x.id===f.client)&&(!f.company||clients.has(x.id)));const clientIds=new Set(out.clientes.map(x=>x.id));out.enderecos=(db.enderecos||[]).filter(x=>clientIds.has(x.cliente_id)&&(!f.location||norm([x.cidade,x.uf].filter(Boolean).join(' / '))===f.location));return out;
}
export function shipmentGroups(db){
 const groups=new Map(),offers=new Map();for(const p of db.opcoes_frete||[]){if(!offers.has(p.solicitacao_id))offers.set(p.solicitacao_id,[]);offers.get(p.solicitacao_id).push(p)}
 for(const r of db.solicitacoes_cotacao||[]){const key=comparisonKey(r)||'request:'+r.id;if(!groups.has(key))groups.set(key,{id:r.id,requests:[],offers:[]});const g=groups.get(key);g.requests.push(r);g.offers.push(...(offers.get(r.id)||[]))}
 return [...groups.values()].map(g=>{g.selected=g.offers.filter(p=>p.escolhida);g.representative=g.requests.find(r=>g.selected.some(p=>p.solicitacao_id===r.id))||g.requests[0];g.status=g.representative.status;g.undecided=!g.selected.length&&g.requests.some(r=>['aguardando cotacoes','cotacoes recebidas','em analise','rascunho','cotando'].includes(norm(r.status)));return g});
}
export function proposalGroups(db,f={}){return shipmentGroups(db).filter(g=>g.offers.length&&(!f.decision||(f.decision==='undecided'?g.undecided:f.decision==='unselected'?!g.selected.length:f.decision==='closed'?g.selected.length>0:true))&&(!f.status||g.status===f.status)&&g.requests.some(r=>matchesRequest(r,f)))}
export function resolveCargo(db,r){
 const fields={valor_nota:'valor_total_notas',peso_total:'peso_total',quantidade_volumes:'quantidade_volumes',quantidade_pecas:'quantidade_pecas'},own=(db.cargas||[]).find(c=>c.solicitacao_id===r.id)||{},result={},group=shipmentGroups(db).find(g=>g.requests.some(x=>x.id===r.id));
 for(const[key,requestKey]of Object.entries(fields)){result[key]=own[key]??r[requestKey]??null;if(result[key]!=null)continue;const candidates=(group?.requests||[]).filter(x=>x.id!==r.id).map(x=>({id:x.id,value:(db.cargas||[]).find(c=>c.solicitacao_id===x.id)?.[key]??x[requestKey]??null})).filter(x=>x.value!=null);const distinct=new Set(candidates.map(x=>Number(x.value)));if(distinct.size===1&&Number.isFinite([...distinct][0])){result[key]=candidates[0].value;result.shared=true}else if(distinct.size>1)result.conflict=true}
 return result;
}
export function documentGroups(db,f={}){
 const groups=shipmentGroups(db),byRequest=new Map();groups.forEach(g=>g.requests.forEach(r=>byRequest.set(r.id,g)));const out=new Map();
 for(const a of db.anexos||[]){const g=byRequest.get(a.solicitacao_id),r=g?.representative;if(r&&!g.requests.some(x=>matchesRequest(x,f)))continue;if(!r&&(f.client||f.note||f.location||f.from||f.to))continue;
  const key=g?.id||'catalog:'+a.entidade_id;if(!out.has(key))out.set(key,{id:key,request:r,requests:g?.requests||[],files:[]});out.get(key).files.push(a)}return [...out.values()];
}
