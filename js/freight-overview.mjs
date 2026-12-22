import{isOperationalRequest,pendingCollectionIds}from'./quote-v130.js?v=1.7.0';
export const VERSION='1.10.0';
export const normalize=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'');
export function visualState(request,delivery={},today=new Date().toLocaleDateString('en-CA',{timeZone:'America/Sao_Paulo'})){
 const status=normalize(request.status),state=normalize(delivery.status),marker=normalize(request.marcador?.cor||request.marcador_cor_historico);
 if(/cancelad/.test(status)||/nao_fechad/.test(status))return{tone:'neutral',label:/cancelad/.test(status)?'Cancelada':'Não fechado'};
 if(/extravi|ocorrencia/.test(state)||marker==='red')return{tone:'bad',label:/extravi/.test(state)?'Extravio':'Problema informado'};
 if(state==='entregue'||status==='entregue')return{tone:'ok',label:'Entregue'};
 const due=delivery.data_agendada_cliente||delivery.data_prometida_transportadora||delivery.data_prevista_calculada;
 if(due&&String(due).slice(0,10)<today&&!delivery.data_entrega_real&&!delivery.data_entrega)return{tone:'bad',label:'Entrega atrasada'};
 if(/sefaz|retida/.test(state)||marker==='orange')return{tone:'warn',label:/sefaz|retida/.test(state)?'Retenção SEFAZ':'Atenção necessária'};
 if(marker==='black')return{tone:'neutral',label:'Não fechado · marcador histórico'};
 if(/aguardando|cotando|rascunho|analise/.test(status))return{tone:'warn',label:'Aguardando andamento'};
 return{tone:'blue',label:'Em andamento'};
}
export function filterRequests(items,filters={}){
 const text=normalize(filters.query);
 return items.filter(row=>(!text||normalize([row.id,row.cliente_original,row.cidade_destino,row.uf_destino,...(row.notas||[])].join(' ')).includes(text))&&(!filters.status||row.status===filters.status)&&(!filters.company||row.empresa_id===filters.company)&&(!filters.from||String(row.data_solicitacao||'').slice(0,10)>=filters.from)&&(!filters.to||String(row.data_solicitacao||'').slice(0,10)<=filters.to));
}
export function metricRequestIds(db,key,current=new Date().toLocaleDateString('en-CA',{timeZone:'America/Sao_Paulo'})){
 const requests=(db.solicitacoes_cotacao||[]).filter(isOperationalRequest),ids=new Set(requests.map(x=>x.id));
 if(key==='open')return new Set(requests.filter(x=>!['entregue','cancelado','cancelada','nao_fechado'].includes(normalize(x.status))).map(x=>x.id));
 if(key==='quote')return new Set(requests.filter(x=>['cotando','aguardando_cotacoes','cotacoes_recebidas','em_analise'].includes(normalize(x.status))).map(x=>x.id));
 if(key==='collect')return pendingCollectionIds(db);
 const collected=new Set((db.coletas||[]).filter(x=>ids.has(x.solicitacao_id)&&(x.data_hora_efetiva||x.data_coleta||normalize(x.status)==='coletada')).map(x=>x.solicitacao_id)),terminal=new Set(['entregue','cancelada','devolvida_a_origem','extraviada','nao_aplicavel_proposta_nao_fechada']);
 const deliveries=(db.entregas||[]).filter(x=>ids.has(x.solicitacao_id));
 return new Set(deliveries.filter(x=>{
  const state=normalize(x.status),due=x.data_agendada_cliente||x.data_prometida_transportadora||x.data_prevista_calculada;
  if(key==='done')return state==='entregue';
  if(key==='transit')return ['coletada','a_caminho_do_cliente','aguardando_agendamento','retida_em_posto_fiscal_sefaz','ocorrencia_no_transporte'].includes(state)&&!x.data_entrega_real;
  if(key==='schedule')return collected.has(x.solicitacao_id)&&x.exige_agendamento===true&&!x.data_agendada_cliente&&!terminal.has(state);
  if(key==='expired')return x.data_agendada_cliente&&String(x.data_agendada_cliente).slice(0,10)<current&&!x.data_entrega_real&&!terminal.has(state);
  if(key==='late')return due&&String(due).slice(0,10)<current&&!x.data_entrega_real&&!terminal.has(state);
  return false;
 }).map(x=>x.solicitacao_id));
}
export function csvExport(rows){const cell=value=>'"'+String(value??'').replaceAll('"','""').replace(/^[=+@\-\t\r]/,'\'$&')+'"';return '\ufeff'+rows.map(row=>row.map(cell).join(';')).join('\r\n')}
