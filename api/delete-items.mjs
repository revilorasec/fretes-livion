import{permissions,scopedData,recordInScope,financialBlock,fail}from'./policy.mjs';
export function deleteItem(db,ctx,body){
 if(!permissions(ctx).permanentDelete)fail('Exclusão permitida somente para Cesar e Marcelo.');
 if(body.confirmed!==true)fail('Confirme que deseja excluir.',400);
 const type=body.type,id=String(body.id||'');if(!['anexos','opcoes_frete'].includes(type))fail('Tipo de item inválido.',400);
 const item=scopedData(db,ctx)[type].find(x=>x.id===id);if(!item)fail('Item não encontrado.',404);
 const request=item.solicitacao_id?recordInScope(db,ctx,item.solicitacao_id):null;
 const snapshot={item,request},related=request?['opcoes_frete','cargas','coletas','entregas','anexos'].flatMap(name=>(db[name]||[]).filter(x=>x.solicitacao_id===request.id)):[];if(financialBlock(snapshot)||financialBlock(related))fail('Item possui pagamento ou vínculo financeiro.',409);
 if(type==='opcoes_frete'&&item.escolhida&&(db.coletas||[]).some(x=>x.solicitacao_id===item.solicitacao_id&&(x.data_coleta||x.data_hora_efetiva)))fail('A proposta escolhida já possui coleta realizada. Exclua a cotação completa para retirar toda a operação.',409);
 const data=structuredClone(db);data[type]=data[type].filter(x=>x.id!==id);
 if(type==='anexos'){for(const name of ['opcoes_frete','entregas','clientes','transportadoras','empresas'])for(const row of data[name]||[])for(const key of Object.keys(row))if(/anexo_id$/.test(key)&&row[key]===id)row[key]=null;}
 if(type==='opcoes_frete'){
  const attachments=(db.anexos||[]).filter(x=>x.entidade_id===id||x.id===item.pdf_anexo_id);snapshot.attachments=attachments;data.anexos=data.anexos.filter(x=>!attachments.some(a=>a.id===x.id));
  if(item.escolhida){const r=data.solicitacoes_cotacao.find(x=>x.id===item.solicitacao_id);r.status='Aguardando cotações';for(const name of ['coletas','entregas'])for(const row of data[name]||[])if(row.solicitacao_id===r.id)row.status='nao_aplicavel_proposta_nao_fechada';for(const cargo of data.cargas||[])if(cargo.solicitacao_id===r.id)cargo.indicadores={valor_frete_por_peca:null,valor_frete_por_kg:null,valor_frete_por_volume:null,percentual_frete_sobre_notas:null};}
 }
 return{data,snapshot};
}
