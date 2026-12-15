import{permissions,recordInScope,financialBlock,fail}from'./policy.mjs';
import{shipmentGroups}from'../js/workspace-domain.mjs';
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export function chooseShipmentProposal(db,ctx,body){
 if(!permissions(ctx).approve||!permissions(ctx).edit)fail('Sem permissão para escolher transportadora.');
 const offer=(db.opcoes_frete||[]).find(p=>p.id===body.id);if(!offer)fail('Proposta não encontrada.',404);recordInScope(db,ctx,offer.solicitacao_id);
 const group=shipmentGroups(db).find(g=>g.requests.some(r=>r.id===offer.solicitacao_id));for(const r of group.requests){recordInScope(db,ctx,r.id);if(/cancelad/.test(norm(r.status)))fail('Cotação cancelada não pode ser escolhida.',409)}
 const ids=new Set(group.requests.map(r=>r.id)),related=[...group.requests,...['opcoes_frete','coletas','entregas'].flatMap(k=>(db[k]||[]).filter(r=>ids.has(r.solicitacao_id)))];
 for(const field of ['peso_total','quantidade_volumes','quantidade_pecas','valor_nota']){const values=new Set((db.cargas||[]).filter(c=>ids.has(c.solicitacao_id)&&c[field]!=null).map(c=>Number(c[field])));if(values.size>1)fail('Os registros têm dados de carga divergentes. Confira as cotações de origem antes de escolher a transportadora.',409)}
 if(financialBlock(related))fail('Há bloqueio financeiro nesta carga.',409);if(group.requests.some(r=>['coletado','em transporte','aguardando agendamento','entregue'].includes(norm(r.status))))fail('A carga já está em transporte ou foi entregue.',409);
 if((db.coletas||[]).some(r=>ids.has(r.solicitacao_id)&&(r.data_coleta||r.data_hora_efetiva))||(db.entregas||[]).some(r=>ids.has(r.solicitacao_id)&&(r.data_entrega_real||r.data_entrega||norm(r.status)==='entregue')))fail('A carga já foi coletada ou entregue; a transportadora não pode ser substituída por esta ação.',409);
 if(offer.valor==null||!Number.isFinite(Number(offer.valor))||Number(offer.valor)<0)fail('Informe um valor válido para a proposta.',400);
 const previous=group.selected.filter(x=>x.id!==offer.id);if(previous.length&&body.confirmed!==true)fail('Confirme a substituição da proposta escolhida.',400);
 const priced=group.offers.filter(p=>p.valor!=null&&Number.isFinite(Number(p.valor))),min=Math.min(...priced.map(p=>Number(p.valor)));if(Number(offer.valor)>min&&String(body.reason||'').trim().length<5)fail('Informe o motivo da escolha acima do menor preço.',400);
 const result=structuredClone(db);for(const p of result.opcoes_frete.filter(p=>ids.has(p.solicitacao_id))){p.escolhida=p.id===offer.id;p.status=p.escolhida?'Fechada':'Não fechada';if(p.escolhida)p.justificativa_escolha=String(body.reason||'Escolha do usuário').trim()}
 for(const r of result.solicitacoes_cotacao.filter(r=>ids.has(r.id)))r.status=r.id===offer.solicitacao_id?'Cotação escolhida':'Não fechado';
 for(const c of result.coletas.filter(c=>ids.has(c.solicitacao_id)))c.status=c.solicitacao_id===offer.solicitacao_id?'aguardando_solicitacao':'nao_aplicavel_proposta_nao_fechada';
 for(const d of result.entregas.filter(d=>ids.has(d.solicitacao_id))){d.status=d.solicitacao_id===offer.solicitacao_id?'aguardando_transporte':'nao_aplicavel_proposta_nao_fechada';if(d.solicitacao_id===offer.solicitacao_id)d.data_prometida_transportadora=offer.data_prometida_transportadora||offer.previsao||null}
 const cargo=result.cargas.find(c=>c.solicitacao_id===offer.solicitacao_id);if(cargo){const divide=v=>Number(v)>0?Number(offer.valor)/Number(v):null;cargo.indicadores={valor_frete_por_peca:divide(cargo.quantidade_pecas),valor_frete_por_kg:divide(cargo.peso_total),valor_frete_por_volume:divide(cargo.quantidade_volumes),percentual_frete_sobre_notas:divide(cargo.valor_nota)}}
 return{data:result,requestId:offer.solicitacao_id,requestIds:[...ids],proposalId:offer.id};
}
export function completeDelivery(db,ctx,body){
 if(!permissions(ctx).edit)fail('Sem permissão para registrar entrega.');const request=recordInScope(db,ctx,body.id);if(/cancelad/.test(norm(request.status)))fail('Cotação cancelada.',409);
 if(!['Coletado','Em transporte','Aguardando agendamento'].includes(request.status))fail('Esta cotação não está em entrega.',409);
 const date=String(body.date||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(+new Date(date))||new Date(date).toISOString().slice(0,10)!==date)fail('Informe a data real da entrega.',400);
 const proof=(db.anexos||[]).some(a=>a.solicitacao_id===request.id&&a.tipo==='comprovante_entrega'&&a.localizado),reason=String(body.reason||'').trim();if(!proof&&reason.length<5)fail('Informe a observação da entrega sem comprovante.',400);
 const result=structuredClone(db),r=result.solicitacoes_cotacao.find(x=>x.id===request.id),d=result.entregas.find(x=>x.solicitacao_id===r.id);if(!d)fail('Registro de entrega não encontrado.',409);r.status='Entregue';Object.assign(d,{status:'entregue',data_entrega_real:date,data_entrega:date,justificativa_sem_comprovante:proof?d.justificativa_sem_comprovante||null:reason});return{data:result,requestId:r.id};
}
