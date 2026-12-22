import{ongoingQuote}from'../js/deletion.mjs';
import{validCnpj}from'./cnpj.mjs';
export const OWNER='cesar.oliver@livionsolutions.com.br';
export const VERSION='1.10.0';
export const DELETERS=new Set([OWNER,'marcelo.vilela@livionsolutions.com.br']);
export const normalize=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'');
export const email=value=>String(value||'').trim().toLowerCase();
export function fail(message,status=403){throw Object.assign(new Error(message),{status})}
export const can=(ctx,key)=>ctx.administrator===true||ctx.actions?.includes('*')||ctx.actions?.includes('fretes.'+key);
export function requireAccess(ctx){if(!ctx?.authenticated||!ctx.apps?.includes('fretes'))fail('Acesso ao aplicativo não autorizado.');return ctx}
export function permissions(ctx){return{read:true,values:can(ctx,'visualizar_valores'),create:can(ctx,'criar_cotacao'),edit:can(ctx,'editar_cotacao'),catalogs:ctx.userType==='INTERNO'&&(can(ctx,'criar_cotacao')||can(ctx,'editar_cotacao')),approve:can(ctx,'aprovar_cotacao'),cancel:can(ctx,'excluir_registro'),deleteOngoing:can(ctx,'excluir_registro'),permanentDelete:ctx.userType==='INTERNO'&&DELETERS.has(email(ctx.user?.email)),admin:ctx.administrator===true}}
export function inScope(ctx,row,db){
 const company=(db.empresas||[]).find(x=>x.id===row.empresa_id);
 const keys=[row.empresa_id,row.empresa_original,company?.codigo,company?.sigla,company?.nome_exibicao,...(company?.origens_historicas||[])].filter(Boolean).map(normalize);
 const companies=ctx.companies||[];
 if(!ctx.administrator&&!companies.includes('*')&&!companies.some(x=>keys.includes(normalize(x))))return false;
 if(ctx.userType==='CLIENTE'){
  const client=(db.clientes||[]).find(x=>x.id===row.cliente_id),key=normalize(ctx.clientKey||ctx.entityKey);
  if(!key||![row.cliente_id,row.cliente_original,client?.nome,client?.codigo].some(x=>x&&normalize(x)===key))return false;
 }
 if(ctx.userType==='PARCEIRO')return false; // No partner-to-carrier binding exists in the legacy schema; fail closed.
 return true;
}
const owned=['opcoes_frete','cargas','volumes','coletas','entregas','anexos'];
const catalogs=['empresas','clientes','enderecos','transportadoras','vinculos_empresa_cliente'];
const moneyKey=key=>/^(valor($|_)|percentual_frete|indicadores$|legado$|detalhes$)/i.test(key);
export function redact(value){if(Array.isArray(value))return value.map(redact);if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,v])=>[key,moneyKey(key)?null:redact(v)]));return value}
export function scopedData(db,ctx){
 db=structuredClone(db);const copy={...db},requests=(db.solicitacoes_cotacao||[]).filter(x=>inScope(ctx,x,db)),ids=new Set(requests.map(x=>x.id));
 const related=new Set(ids);for(const name of owned)for(const row of db[name]||[])if(ids.has(row.solicitacao_id))related.add(row.id);
 copy.solicitacoes_cotacao=requests;
 for(const name of owned)copy[name]=(db[name]||[]).filter(x=>ids.has(x.solicitacao_id)||related.has(x.entidade_id));
 copy.historico_alteracoes=(db.historico_alteracoes||[]).filter(x=>ids.has(x.entidade_id));
 copy.usuarios_permissoes=[];
 const companies=new Set(requests.map(x=>x.empresa_id));
 copy.empresas=(db.empresas||[]).filter(x=>ctx.administrator||(ctx.companies||[]).includes('*')||(ctx.companies||[]).some(k=>[x.id,x.nome_exibicao,x.sigla,x.codigo,...(x.origens_historicas||[])].some(v=>v&&normalize(v)===normalize(k)))||companies.has(x.id));
 const companyIds=new Set(copy.empresas.map(x=>x.id));
 copy.vinculos_empresa_cliente=(db.vinculos_empresa_cliente||[]).filter(x=>companyIds.has(x.empresa_id));
 let clientIds=new Set([...requests.map(x=>x.cliente_id),...copy.vinculos_empresa_cliente.map(x=>x.cliente_id)]);
 if(ctx.userType==='CLIENTE'){const key=normalize(ctx.clientKey||ctx.entityKey);clientIds=new Set((db.clientes||[]).filter(x=>[x.id,x.nome,x.codigo].some(v=>v&&normalize(v)===key)).map(x=>x.id));copy.vinculos_empresa_cliente=copy.vinculos_empresa_cliente.filter(x=>clientIds.has(x.cliente_id))}
 copy.clientes=(db.clientes||[]).filter(x=>ctx.administrator||clientIds.has(x.id));
 const visibleClients=new Set(copy.clientes.map(x=>x.id));copy.enderecos=(db.enderecos||[]).filter(x=>visibleClients.has(x.cliente_id));
 copy.anexos=(db.anexos||[]).filter(x=>ids.has(x.solicitacao_id)||related.has(x.entidade_id)||(x.etapa==='cadastro'&&visibleClients.has(x.cliente_id||x.entidade_id)&&(!x.empresa_id||companyIds.has(x.empresa_id))));
 // Unknown top-level collections are not part of the public contract.
 const result=Object.fromEntries(['meta','configuracoes','solicitacoes_cotacao','historico_alteracoes','usuarios_permissoes',...owned,...catalogs].map(name=>[name,copy[name]??([])]));
 if(!permissions(ctx).values){result.anexos=result.anexos.filter(x=>x.tipo==='foto_carga');return redact(result)}return result;
}
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function restoreRedactions(incoming,old){if(!incoming||typeof incoming!=='object')return incoming;if(Array.isArray(incoming))return incoming.map((v,i)=>restoreRedactions(v,old?.[i]));return Object.fromEntries(Object.entries(incoming).map(([k,v])=>{if(moneyKey(k)){if(v!==null&&!equal(v,old?.[k]))fail('Sem permissão para alterar valores.');return[k,old?.[k]??null]}return[k,restoreRedactions(v,old?.[k])]}))}
function unique(rows){if(!Array.isArray(rows)||rows.some(x=>!x||typeof x.id!=='string'||!x.id)||new Set(rows.map(x=>x.id)).size!==rows.length)fail('Coleção inválida ou IDs duplicados.',400)}
export function mergeSave(db,incoming,ctx){
 const p=permissions(ctx),result=structuredClone(db),before=scopedData(db,ctx),changed=[];
 for(const name of ['solicitacoes_cotacao',...owned,...catalogs]){
  const submitted=incoming[name]||[];unique(submitted);const visible=new Map((before[name]||[]).map(x=>[x.id,x])),all=new Map((db[name]||[]).map(x=>[x.id,x]));
  for(const id of visible.keys())if(!submitted.some(x=>x.id===id))fail('Remoção exige a operação específica de exclusão.');
  const merged=new Map(all);
  for(const raw of submitted){
   const old=all.get(raw.id);if(old&&!visible.has(raw.id))fail('Registro fora do escopo.');
   if(old&&equal(raw,visible.get(raw.id)))continue;
   const row=p.values?structuredClone(raw):restoreRedactions(raw,old);if(['excluido_em','excluido_por'].some(key=>row[key]!==old?.[key])||old?.excluido_em&&!equal(row,old))fail('Registro excluído não pode ser alterado por gravação comum.');
   if(old&&Object.keys(old).some(key=>!Object.hasOwn(row,key)))fail('Campos históricos não podem ser removidos.');
   if(catalogs.includes(name)){
    if(['clientes','transportadoras','empresas'].includes(name)&&!String(row.nome||row.nome_exibicao||'').trim())fail('Informe o nome do cadastro.',400);
    if(row.cnpj!==old?.cnpj&&String(row.cnpj||'').trim()&&!validCnpj(row.cnpj))fail('CNPJ do cadastro inválido.',400);
    if(!p.admin){
     if(!p.catalogs||(old?!p.edit:!p.create)||name==='empresas')fail('Sem permissão para alterar este cadastro.');
     const companies=new Set((before.empresas||[]).map(x=>x.id));
     if(name==='vinculos_empresa_cliente'&&(!companies.has(row.empresa_id)||!(incoming.clientes||[]).some(x=>x.id===row.cliente_id)))fail('Vínculo fora do escopo.');
     if(name==='enderecos'&&!(before.clientes||[]).some(x=>x.id===row.cliente_id)&&!(incoming.clientes||[]).some(x=>x.id===row.cliente_id&&!all.has(x.id)))fail('Cliente fora do escopo.');
     if(name==='clientes'&&old&&(db.vinculos_empresa_cliente||[]).some(x=>x.cliente_id===row.id&&!companies.has(x.empresa_id)))fail('Cliente compartilhado com empresa fora do escopo; solicite ao administrador.');
     if(old&&['cliente_id','empresa_id'].some(k=>old[k]!==row[k]))fail('Não é permitido transferir vínculos.');
    }
   }
   else{
    const request=name==='solicitacoes_cotacao'?row:incoming.solicitacoes_cotacao?.find(x=>x.id===row.solicitacao_id);
    if(!request||!inScope(ctx,request,result))fail('Registro fora do escopo.');
    const existingRequest=(db.solicitacoes_cotacao||[]).find(x=>x.id===request.id);
    if(existingRequest&&/cancelad/.test(normalize(existingRequest.status)))fail('Registro cancelado não pode ser alterado.');
    if(existingRequest?!p.edit:!p.create)fail('Sem permissão para esta operação.');
    if(old&&['empresa_id','cliente_id','solicitacao_id','entidade_id','caminho_vinculado'].some(k=>old[k]!==row[k]))fail('Não é permitido transferir vínculos por esta operação.');
    if(/cancelad/.test(normalize(row.status))&&!/cancelad/.test(normalize(old?.status)))fail('Use Cancelar cotação e informe o motivo.');
    if((name==='opcoes_frete'&&((old?row.escolhida!==old.escolhida:row.escolhida===true)||(normalize(row.status)==='fechada'&&old?.status!==row.status)))||(name==='solicitacoes_cotacao'&&row.status==='Cotação escolhida'&&old?.status!==row.status)){if(!p.approve)fail('Sem permissão para aprovar cotação.');}
    if(name==='cargas'){for(const key of ['peso_total','quantidade_volumes','quantidade_pecas','valor_nota'])if(row[key]!==old?.[key]&&row[key]!=null&&(row[key]===''||!Number.isFinite(Number(row[key]))||Number(row[key])<0||(['quantidade_volumes','quantidade_pecas'].includes(key)&&!Number.isInteger(Number(row[key])))))fail('Dados da carga inválidos.',400);}
    if(name==='anexos'){const path=String(row.caminho_vinculado||'');if(!old&&(!path.startsWith('Anexos/Fretes/'+request.id+'/')&&!path.startsWith('Fretes/'+request.id+'/')))fail('Caminho de anexo inválido.');if(!p.values&&row.tipo!=='foto_carga')fail('Documento contém valores restritos.');}
   }
   merged.set(row.id,row);changed.push({collection:name,id:row.id,requestId:row.solicitacao_id||row.id});
  }
  result[name]=[...merged.values()];
 }
 for(const requestId of new Set(changed.map(x=>x.requestId))){
  const request=(result.solicitacoes_cotacao||[]).find(x=>x.id===requestId);if(!request)continue;
  if(!Array.isArray(request.notas)||typeof request.status!=='string'||!request.status)fail('Dados da cotação inválidos.',400);
  const proposals=(result.opcoes_frete||[]).filter(x=>x.solicitacao_id===requestId),selected=proposals.filter(x=>x.escolhida===true);
  if(selected.length>1)fail('Uma cotação só pode ter uma proposta escolhida.',409);
  if(proposals.some(x=>x.valor!=null&&(!Number.isFinite(Number(x.valor))||Number(x.valor)<0)))fail('Valor de frete inválido.',400);
  const cargo=(result.cargas||[]).find(x=>x.solicitacao_id===requestId);
  if(cargo){if(cargo.quantidade_pecas!=null&&(!Number.isInteger(Number(cargo.quantidade_pecas))||Number(cargo.quantidade_pecas)<0))fail('Quantidade de peças inválida.',400);if(selected.length){const value=selected[0].valor,divide=divisor=>value!=null&&Number(divisor)>0?Number(value)/Number(divisor):null;cargo.indicadores={valor_frete_por_peca:divide(cargo.quantidade_pecas),valor_frete_por_kg:divide(cargo.peso_total),valor_frete_por_volume:divide(cargo.quantidade_volumes),percentual_frete_sobre_notas:divide(cargo.valor_nota)}}}
 }
 // Config defaults added by prepareSchema are derived, not client authority.
 if(incoming.configuracoes&&!equal(incoming.configuracoes,db.configuracoes)){
  const additions={modalidades_cotacao:['Terrestre','Aéreo'],responsaveis_frete:['nossa_conta','conta_cliente'],status_proposta:['Cotando','Cotação recebida','Fechada','Não fechada','Cancelada','Expirada'],status_entrega_v130:['Não aplicável — proposta não fechada','Aguardando coleta','Coletada','A caminho do cliente','Aguardando agendamento','Retida em posto fiscal/SEFAZ','Ocorrência no transporte','Extraviada','Entregue','Devolvida à origem','Cancelada']};
  for(const [key,value]of Object.entries(incoming.configuracoes))if(!equal(value,db.configuracoes?.[key])&&!(db.configuracoes?.[key]===undefined&&equal(value,additions[key])))fail('Configurações não podem ser alteradas por esta operação.');
 }
 const now=new Date().toISOString();result.meta={...db.meta,atualizado_em:now,atualizado_por:ctx.user.email};
 result.historico_alteracoes=[...(db.historico_alteracoes||[]),...changed.map(x=>({id:crypto.randomUUID(),tipo:'alteracao_validada_servidor',entidade_id:x.requestId,usuario:ctx.user.email,data:now,detalhes:x}))];
 return{data:result,changed};
}
export function recordInScope(db,ctx,id){const row=(db.solicitacoes_cotacao||[]).find(x=>x.id===id);if(!row||!inScope(ctx,row,db))fail('Registro não encontrado.',404);return row}
export function validateReason(body,id,verb){if(verb==='EXCLUIR'&&body.confirmed===true)return 'Exclusão confirmada pelo usuário';if(verb==='EXCLUIR'&&!body.confirmation)fail('Confirme que deseja excluir.',400);const reason=String(body.reason||'').trim();if(reason.length<5||reason.length>2000)fail('Informe uma justificativa de 5 a 2.000 caracteres.',400);if(body.confirmation!==`${verb} ${id}`)fail('Confirmação explícita inválida.',400);return reason}
export function financialBlock(value){if(!value||typeof value!=='object')return false;return Object.entries(value).some(([k,v])=>/pagamento|pagamentos|payment|financeiro|fatura|contas_pagar|conta_pagar|reembolso|^(pago|paga|paid|quitado|quitada|liquidado|liquidada)$/i.test(k)&&v!==null&&v!==false&&v!==''&&!(Array.isArray(v)&&!v.length)||/^(pago|paga|paid|quitado|quitada|liquidado|liquidada|reembolsado)$/.test(normalize(v))||financialBlock(v))}
export function cancelRecord(db,ctx,id,reason){if(!permissions(ctx).cancel)fail('Sem permissão para cancelar.');const row=recordInScope(db,ctx,id),records=[row,...owned.flatMap(name=>(db[name]||[]).filter(x=>x.solicitacao_id===id))];if(financialBlock(records))fail('Registro possui bloqueio financeiro.',409);const result=structuredClone(db),r=result.solicitacoes_cotacao.find(x=>x.id===id);r.status='Cancelado';r.cancelamento={motivo:reason,usuario:ctx.user.email,data:new Date().toISOString()};for(const name of ['coletas','entregas'])for(const child of result[name]||[])if(child.solicitacao_id===id)child.status='cancelada';return result}
export function deleteRecord(db,ctx,id,options={}){
 const row=recordInScope(db,ctx,id),p=permissions(ctx);if(!p.permanentDelete&&!(p.deleteOngoing&&ongoingQuote(row)))fail('Sem permissão para excluir esta cotação.');
 const related=new Set([id]);let changed=true;while(changed){changed=false;for(const name of owned)for(const row of db[name]||[])if(related.has(row.solicitacao_id)||related.has(row.entidade_id)||related.has(row.carga_id)){if(!related.has(row.id)){related.add(row.id);changed=true}}}
 const snapshot={solicitacoes_cotacao:(db.solicitacoes_cotacao||[]).filter(x=>x.id===id)};
 for(const name of owned)snapshot[name]=(db[name]||[]).filter(x=>related.has(x.id));
 if(financialBlock(snapshot))fail('Registro possui pagamento ou vínculo financeiro; exclusão bloqueada.',409);
 for(const [name,rows]of Object.entries(db)){
  if(['solicitacoes_cotacao','historico_alteracoes',...owned].includes(name)||!Array.isArray(rows))continue;
  if(rows.some(x=>JSON.stringify(x).match(/"[^"]+"/g)?.some(v=>related.has(v.slice(1,-1)))))fail('Registro possui vínculos externos; exclusão bloqueada.',409);
 }
 if(options.validateOnly)return{snapshot,relatedIds:[...related]};
 const result=structuredClone(db);result.solicitacoes_cotacao=result.solicitacoes_cotacao.filter(x=>x.id!==id);for(const name of owned)result[name]=(result[name]||[]).filter(x=>!related.has(x.id));
 // Existing audit history and physical attachments are deliberately retained.
 return{data:result,snapshot};
}
