import{chooseShipmentProposal,completeDelivery}from'./shipment-actions.mjs';
import{VERSION,requireAccess,permissions,scopedData,mergeSave,recordInScope,validateReason,cancelRecord,deleteRecord,fail}from'./policy.mjs';
import{requireImporter,buildImport}from'./excel-import.mjs';
import{deleteItem}from'./delete-items.mjs';
import{registerFromHistory,deleteCatalog,registerRomaneio}from'./catalog.mjs';
const origins=new Set(['https://portal.livionsolutions.com.br','https://revilorasec.github.io','http://localhost:3000','http://localhost:5173']);
export function createHandler({authenticate,repository,audit}){
 return async req=>{
  const origin=req.headers.get('origin'),headers={'content-type':'application/json','cache-control':'no-store','Vary':'Origin','Access-Control-Allow-Origin':origins.has(origin)?origin:'https://portal.livionsolutions.com.br','Access-Control-Allow-Headers':'authorization,content-type,if-match,x-file-name','Access-Control-Allow-Methods':'GET,POST,PUT,DELETE,OPTIONS'};
  const out=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  try{
   const url=new URL(req.url),path=url.pathname.split('/freight-api')[1]||'/';
   if(path==='/health'&&req.method==='GET')return out({ok:true,version:VERSION,auth:'portal-context-and-microsoft-graph',storage:'onedrive'});
   const ctx=requireAccess(await authenticate(req)),p=permissions(ctx);
   if(path==='/context'&&req.method==='GET')return out({permissions:p,user:ctx.user,version:VERSION});
   const repo=repository(req),loaded=await repo.load(),db=loaded.data;
   if((path==='/proposal/choose'||path==='/delivery/complete')&&req.method==='POST'){
    const body=await req.json();if(body.etag!==loaded.etag)fail('O banco mudou. Atualize antes de continuar.',412);const plan=path==='/proposal/choose'?chooseShipmentProposal(db,ctx,body):completeDelivery(db,ctx,body),operation=crypto.randomUUID(),kind=path==='/proposal/choose'?'FREIGHT_SHIPMENT_CHOICE':'FREIGHT_DELIVERY_COMPLETE';
    await audit(ctx,kind+'_INTENT',plan.requestId,{operation,proposalId:plan.proposalId,requestIds:plan.requestIds,date:body.date,reason:body.reason});const now=new Date().toISOString();plan.data.meta={...db.meta,atualizado_em:now,atualizado_por:ctx.user.email};plan.data.historico_alteracoes.push({id:operation,entidade_id:plan.requestId,tipo:path==='/proposal/choose'?'transportadora_escolhida':'entrega_confirmada',usuario:ctx.user.email,data:now,detalhes:{proposalId:plan.proposalId,requestIds:plan.requestIds,date:body.date,reason:body.reason}});const etag=await repo.save(plan.data,loaded.etag);await audit(ctx,kind+'_COMMITTED',plan.requestId,{operation,etag});return out({ok:true,requestId:plan.requestId,etag});
   }
   if(path==='/catalog/romaneio'&&req.method==='POST'){
    if(!p.catalogs&&!p.admin)fail('Sem permissão para cadastrar clientes e destinos.');let body,file;
    if(req.headers.get('content-type')?.includes('application/json')){const payload=await req.json();body=payload.data;const upload=payload.file;if(!body||!upload||typeof upload.base64!=='string'||upload.base64.length>27962032)fail('Dados de romaneio inválidos.',400);let bytes;try{bytes=Uint8Array.from(atob(upload.base64),c=>c.charCodeAt(0))}catch{fail('Arquivo XLSX inválido.',400)}file=new File([bytes],String(upload.name||''),{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});}else{const form=await req.formData();file=form.get('file');try{body=JSON.parse(String(form.get('data')||''))}catch{fail('Dados de romaneio inválidos.',400)}}if(body.etag!==loaded.etag)fail('O banco mudou. Atualize antes de cadastrar.',412);
    if(!file||typeof file.arrayBuffer!=='function'||!String(file.name).toLowerCase().endsWith('.xlsx')||file.size<4||file.size>20971520)fail('Anexe um romaneio .xlsx de até 20 MB.',400);const bytes=await file.arrayBuffer(),signature=new Uint8Array(bytes,0,4);if(signature[0]!==80||signature[1]!==75||signature[2]!==3||signature[3]!==4)fail('Arquivo XLSX inválido.',400);
    const sha256=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join(''),safe=String(file.name).replace(/[^\p{L}\p{N}._-]+/gu,'_').slice(-160),path='Anexos/Cadastros/romaneios/'+crypto.randomUUID()+'_'+safe,type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',plan=await registerRomaneio(db,ctx,body,{name:file.name,path,sha256,size:file.size,type}),operation=crypto.randomUUID(),now=new Date().toISOString();let uploaded=false,saved=false;
    try{await audit(ctx,'FREIGHT_ROMANEIO_REGISTER_INTENT',operation,{companyId:plan.companyId,clientId:plan.clientId,addressId:plan.addressId,sha256,fields:plan.fields});if(!plan.reused){await repo.upload(path,bytes,type);uploaded=true}plan.data.meta={...db.meta,atualizado_em:now,atualizado_por:ctx.user.email};plan.data.historico_alteracoes.push({id:operation,tipo:'cadastro_por_romaneio',entidade_id:plan.clientId,usuario:ctx.user.email,data:now,detalhes:{endereco_id:plan.addressId,arquivo_sha256:sha256}});const etag=await repo.save(plan.data,loaded.etag);saved=true;await audit(ctx,'FREIGHT_ROMANEIO_REGISTER_COMMITTED',operation,{clientId:plan.clientId,addressId:plan.addressId,attachmentId:plan.attachment.id,sha256,etag});return out({ok:true,etag,clientId:plan.clientId,addressId:plan.addressId,companyId:plan.companyId,fields:plan.fields,attachmentId:plan.attachment.id,reused:plan.reused})}catch(error){if(uploaded&&!saved)try{await repo.remove(path)}catch{}throw error}
   }
   if(path==='/item/delete'&&req.method==='POST'){if(!p.permanentDelete)fail('Exclusão permitida somente para Cesar e Marcelo.');const body=await req.json();if(body.etag!==loaded.etag)fail('O banco mudou. Atualize antes de excluir.',412);const plan=deleteItem(db,ctx,body),operation=crypto.randomUUID(),now=new Date().toISOString();await audit(ctx,'FREIGHT_ITEM_DELETE_INTENT',body.id,{operation,type:body.type,snapshot:plan.snapshot});plan.data.meta={...db.meta,atualizado_em:now,atualizado_por:ctx.user.email};plan.data.historico_alteracoes.push({id:operation,tipo:'item_excluido',entidade_id:body.id,usuario:ctx.user.email,data:now,detalhes:{tipo:body.type}});const etag=await repo.save(plan.data,loaded.etag);await audit(ctx,'FREIGHT_ITEM_DELETE_COMMITTED',body.id,{operation,type:body.type,etag});return out({ok:true,etag})}
   if(path==='/catalog/sync'&&req.method==='POST'){
    if(!p.admin)fail('Somente administrador pode cadastrar a partir do histórico.');const body=await req.json();if(body.etag!==loaded.etag)fail('O banco mudou. Atualize os cadastros antes de continuar.',412);
    const plan=await registerFromHistory(db,ctx);if(!plan.report.changed)return out({ok:true,etag:loaded.etag,report:plan.report});
    const operation=crypto.randomUUID(),now=new Date().toISOString();await audit(ctx,'FREIGHT_CATALOG_SYNC_INTENT',operation,plan.report);plan.data.meta={...db.meta,atualizado_em:now,atualizado_por:ctx.user.email};plan.data.historico_alteracoes.push({id:operation,tipo:'cadastros_historico',entidade_id:'cadastros',usuario:ctx.user.email,data:now,detalhes:plan.report});const etag=await repo.save(plan.data,loaded.etag);await audit(ctx,'FREIGHT_CATALOG_SYNC_COMMITTED',operation,{report:plan.report,etag});return out({ok:true,etag,report:plan.report});
   }
   if(path==='/catalog/delete'&&req.method==='POST'){
    if(!p.permanentDelete)fail('Exclusão permitida somente para Cesar e Marcelo.');const body=await req.json();if(body.etag!==loaded.etag)fail('O cadastro mudou. Atualize antes de excluir.',412);const plan=deleteCatalog(db,ctx,body),operation=crypto.randomUUID(),now=new Date().toISOString();await audit(ctx,'FREIGHT_CATALOG_DELETE_INTENT',body.id,{operation,type:body.type,reason:plan.reason,snapshot:plan.snapshot});plan.data.meta={...db.meta,atualizado_em:now,atualizado_por:ctx.user.email};plan.data.historico_alteracoes.push({id:operation,tipo:'cadastro_excluido',entidade_id:body.id,usuario:ctx.user.email,data:now,detalhes:{tipo:body.type,motivo:plan.reason}});const etag=await repo.save(plan.data,loaded.etag);await audit(ctx,'FREIGHT_CATALOG_DELETE_COMMITTED',body.id,{operation,type:body.type,reason:plan.reason,etag});return out({ok:true,etag});
   }
   if(path==='/import/backup'&&req.method==='GET'){requireImporter(ctx);return new Response(JSON.stringify(db,null,2),{headers:{...headers,'Content-Disposition':'attachment; filename="fretes-backup-antes-importacao.json"'}})}
   if(['/import/preview','/import/apply'].includes(path)&&req.method==='POST'){
    requireImporter(ctx);const text=await req.text();if(text.length>15000000)fail('Arquivo de importação excede o limite.',400);let body;try{body=JSON.parse(text)}catch{fail('JSON de importação inválido.',400)}
    if(path==='/import/apply'&&body.etag!==loaded.etag)fail('O banco mudou após a prévia. Execute a conferência novamente.',412);
    const plan=await buildImport(db,body.source,ctx);
    if(path==='/import/preview')return out({etag:loaded.etag,report:plan.report});
    if(body.confirmation!==(plan.report.mode==='replace'?'SUBSTITUIR ':'ATUALIZAR ')+plan.report.sourceRecords||body.sourceDigest!==plan.report.sourceDigest)fail('Confirmação ou arquivo divergente da prévia.',400);
    if(plan.report.protectedRecords.length)fail('Há registros com cancelamento ou bloqueio financeiro. Revise a prévia antes da importação.',409);
    const operation=crypto.randomUUID(),now=new Date().toISOString(),backupPath='Backups/antes_importacao_excel_'+now.replace(/[^0-9TZ]/g,'')+'_'+operation+'.json';
    if(typeof repo.backup!=='function')fail('Backup de importação indisponível.',503);
    // A complete, immutable snapshot is mandatory, in addition to the normal daily backup.
    await repo.backup(backupPath);
    await audit(ctx,'FREIGHT_EXCEL_IMPORT_INTENT',operation,{source:body.source.source,report:plan.report,backupPath,etag:loaded.etag});
    plan.data.meta={...plan.data.meta,atualizado_em:now,atualizado_por:ctx.user.email,ultima_importacao_excel:{source:body.source.source,operation,backupPath,aplicada_em:now}};
    plan.data.historico_alteracoes.push(...plan.report.changedIds.map(id=>({id:crypto.randomUUID(),tipo:'atualizacao_excel',entidade_id:id,usuario:ctx.user.email,data:now,detalhes:{operation,fonte_sha256:body.source.source.sha256,backupPath}})));
    const etag=await repo.save(plan.data,loaded.etag);await audit(ctx,'FREIGHT_EXCEL_IMPORT_COMMITTED',operation,{report:plan.report,etag,backupPath});return out({ok:true,etag,operation,backupPath,report:plan.report});
   }
   if(path==='/data'&&req.method==='GET')return out({data:scopedData(db,ctx),etag:loaded.etag,permissions:p,version:VERSION});
   if(path==='/export'&&req.method==='GET'){const data=scopedData(db,ctx),rows=data.solicitacoes_cotacao.map(r=>{const proposal=data.opcoes_frete.find(x=>x.solicitacao_id===r.id&&x.escolhida),cargo=data.cargas.find(x=>x.solicitacao_id===r.id);return{ID:r.id,Empresa:r.empresa_original,Cliente:r.cliente_original,Destino:[r.cidade_destino,r.uf_destino].filter(Boolean).join(' / '),Status:r.status,Data:r.data_solicitacao,Notas:(r.notas||[]).join(', '),...(p.values?{'Frete escolhido':proposal?.valor??null,'Quantidade de peças':cargo?.quantidade_pecas??null,'Frete por peça':proposal?.valor!=null&&cargo?.quantidade_pecas>0?proposal.valor/cargo.quantidade_pecas:null}:{})}});return out({rows,version:VERSION})}
   if(path==='/data'&&req.method==='PUT'){
    if(!p.create&&!p.edit&&!p.admin)fail('Sem permissão para gravar.');
    const body=await req.json();if(body.etag!==loaded.etag)fail('Conflito: atualize os dados antes de salvar.',412);
    const merged=mergeSave(db,body.data,ctx);if(!merged.changed.length)return out({etag:loaded.etag});
    const operation=crypto.randomUUID();await audit(ctx,'FREIGHT_SAVE_INTENT',operation,{changed:merged.changed});
    const etag=await repo.save(merged.data,loaded.etag);await audit(ctx,'FREIGHT_SAVE_COMMITTED',operation,{changed:merged.changed,etag});return out({etag});
   }
   if(['/cancel','/delete'].includes(path)&&req.method==='POST'){
    // Check identity before parsing user-supplied email or confirmation.
    if(path==='/delete'&&!p.permanentDelete&&!p.deleteOngoing)fail('Sem permissão para excluir cotações.');
    if(path==='/cancel'&&!p.cancel)fail('Sem permissão para cancelar.');
    const body=await req.json(),id=String(body.id||''),row=recordInScope(db,ctx,id),reason=validateReason(body,id,path==='/delete'?'EXCLUIR':'CANCELAR');
    if(body.etag!==loaded.etag)fail('Conflito: atualize os dados antes de continuar.',412);
    const operation=crypto.randomUUID(),mutation=path==='/delete'?deleteRecord(db,ctx,id):{data:cancelRecord(db,ctx,id,reason),snapshot:{record:row}};
    const action=path==='/delete'?'FREIGHT_DELETE':'FREIGHT_CANCEL',now=new Date().toISOString();
    mutation.data.meta={...db.meta,atualizado_em:now,atualizado_por:ctx.user.email};
    mutation.data.historico_alteracoes.push({id:operation,tipo:path==='/delete'?'exclusao_definitiva':'cancelamento',entidade_id:id,usuario:ctx.user.email,data:now,detalhes:{motivo:reason,operation}});
    // Independent audit MUST succeed before any mutation of the OneDrive document.
    await audit(ctx,action+'_INTENT',id,{operation,reason,snapshot:mutation.snapshot,expectedEtag:loaded.etag});
    const etag=await repo.save(mutation.data,loaded.etag);
    await audit(ctx,action+'_COMMITTED',id,{operation,reason,etag});return out({ok:true,etag,operation});
   }
   if(path==='/attachment'&&req.method==='GET'){
    const data=scopedData(db,ctx),attachment=data.anexos.find(x=>x.id===url.searchParams.get('id'));
    if(!attachment?.localizado||!attachment.caminho_vinculado)fail('Anexo não encontrado.',404);
    const file=await repo.file(attachment.caminho_vinculado);return new Response(file.body,{headers:{...headers,'content-type':file.headers.get('content-type')||'application/octet-stream','Content-Disposition':`attachment; filename*=UTF-8''${encodeURIComponent(attachment.nome_original||'anexo')}`,'X-Content-Type-Options':'nosniff'}});
   }
   if(path==='/upload'&&req.method==='POST'){
    const id=url.searchParams.get('id'),request=recordInScope(db,ctx,id);
    if(!p.edit&&!p.create)fail('Sem permissão para enviar anexos.');
    if(/cancelad/i.test(request.status))fail('Cotação cancelada.');
    const stage=url.searchParams.get('stage'),type=req.headers.get('content-type')?.split(';')[0];
    if(!['coleta','entrega','propostas'].includes(stage)||!['image/jpeg','image/png','image/webp','application/pdf'].includes(type))fail('Tipo de arquivo inválido.',400);
    if(!p.values&&(type==='application/pdf'||stage!=='coleta'))fail('Documento contém valores restritos.');
    const bytes=await req.arrayBuffer();if(!bytes.byteLength||bytes.byteLength>20971520)fail('Arquivo deve ter até 20 MB.',400);
    const name=(req.headers.get('x-file-name')?decodeURIComponent(req.headers.get('x-file-name')):'anexo').replace(/[^\p{L}\p{N}._-]+/gu,'_').slice(-180),path=`Anexos/Fretes/${id}/${stage}/${crypto.randomUUID()}_${name}`;
    await repo.upload(path,bytes,type);return out({path});
   }
   // Client rollback cleanup is limited to unlinked uploads inside its request scope.
   if(path==='/upload'&&req.method==='DELETE'){
    if(!p.edit&&!p.create)fail('Sem permissão.');const body=await req.json(),match=/^Anexos\/Fretes\/([^/]+)\/(coleta|entrega|propostas)\/[^/]+$/.exec(body.path||'');
    if(!match)fail('Caminho inválido.');recordInScope(db,ctx,match[1]);
    if((db.anexos||[]).some(x=>x.caminho_vinculado===body.path))fail('Anexo vinculado não pode ser removido.',409);
    await repo.remove(body.path);return out({ok:true});
   }
   return out({error:'Rota não encontrada.'},404);
  }catch(error){const status=error.status||500;console.error('freight-api',status,error.message);return out({error:status===500?'Não foi possível concluir. Atualize os dados antes de tentar novamente.':error.message},status)}
 };
}
