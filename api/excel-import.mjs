import{OWNER,email,fail,normalize,financialBlock,deleteRecord}from'./policy.mjs';
export function requireImporter(ctx){if(!ctx.administrator||email(ctx.user?.email)!==OWNER)fail('Importação restrita à conta administrativa de Cesar Oliver.');}
const txt=value=>value==null?'':String(value).trim();
const numeric=value=>{if(value==null||txt(value)==='')return null;if(typeof value==='number')return Number.isFinite(value)?value:null;const s=txt(value).replace(/R\$|kg|\s/gi,'');if(!/^-?[\d.,]+$/.test(s))return null;const result=Number(s.includes(',')?s.replaceAll('.','').replace(',','.'):s);return Number.isFinite(result)?result:null};
const notes=value=>txt(value).split(/[,;\n/]+/).map(x=>x.trim().replace(/^(\d+)\.0$/,'$1')).filter(Boolean);
const day=value=>{if(!txt(value))return null;if(/^\d{4}-\d{2}-\d{2}/.test(txt(value)))return txt(value).slice(0,10);const n=numeric(value);if(n>=20000&&n<=80000)return new Date(Date.UTC(1899,11,30)+Math.floor(n)*86400000).toISOString().slice(0,10);const m=/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(txt(value));if(m){const year=Number(m[3])+(m[3].length===2?2000:0),date=new Date(Date.UTC(year,Number(m[2])-1,Number(m[1])));return date.getUTCFullYear()===year&&date.getUTCMonth()===Number(m[2])-1&&date.getUTCDate()===Number(m[1])?date.toISOString().slice(0,10):null}return null};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const hash=async data=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(data)))].map(x=>x.toString(16).padStart(2,'0')).join('');
export const sourceDigest=source=>hash(JSON.stringify(source));
function originalFields(table,row){return Object.fromEntries(table.headers.map((header,i)=>[txt(header)||'_column_'+(i+1),row.cells[i]??null]));}
const markerStatus=(quote,delivery,collected)=>normalize(delivery)==='cancelada'||normalize(quote)==='cancelada'?'Cancelado':normalize(delivery)==='entregue'?'Entregue':normalize(quote)==='nao_fechado'?'Não fechado':normalize(quote)==='cotando'?'Aguardando cotações':normalize(delivery)==='cliente'?'Em transporte':normalize(collected)==='sim'?'Coletado':normalize(quote)==='fechado'?'Cotação escolhida':'Rascunho';
export function validateSource(source){
 if(source?.format!=='livion-freight-excel-v1'||!['replace','merge'].includes(source.mode)||!/^[a-f0-9]{64}$/.test(source.source?.sha256||''))fail('Arquivo de importação inválido.',400);
 const table=source.sheets?.Dados;if(!Array.isArray(table?.headers)||!Array.isArray(table?.rows)||table.headers[0]!=='ID'||table.headers[15]!=='Valor Frete'||table.rows.length<1||table.rows.length>30000)fail('Estrutura da aba Dados inválida.',400);
 const ids=table.rows.map(row=>txt(row.cells?.[0]));if(ids.some(x=>!x)||new Set(ids).size!==ids.length||source.source.records!==ids.length)fail('IDs vazios, duplicados ou quantidade divergente.',400);
 for(const name of ['Dados','Endereços','Logos']){const t=source.sheets[name];if(!Array.isArray(t?.rows)||!Array.isArray(t?.headers)||t.rows.some(r=>!Array.isArray(r.cells)||r.cells.length>100||!Number.isInteger(r.row)))fail('Aba inválida: '+name,400)}
 return ids;
}
export async function buildImport(current,source,ctx){
 requireImporter(ctx);const ids=validateSource(source);let db=structuredClone(current);const table=source.sheets.Dados,now=new Date().toISOString(),digest=await sourceDigest(source);
 const report={mode:source.mode,source:source.source,sourceDigest:digest,before:(current.solicitacoes_cotacao||[]).length,sourceRecords:ids.length,added:0,updated:0,unchanged:0,preservedOutsideExcel:0,removedRequests:[],removedSnapshots:[],protectedRecords:[],shiftedNoteRows:0,addedAttachments:0,addedMasters:{},invalidDates:0};
 for(const name of ['empresas','clientes','enderecos','transportadoras','vinculos_empresa_cliente','solicitacoes_cotacao','opcoes_frete','cargas','coletas','entregas','anexos','historico_alteracoes'])db[name]??=[];
 let initial=new Map(db.solicitacoes_cotacao.map(r=>[r.id,r]));const originalIds=new Set(ids),changes=[],masterCache=new Map();
 report.preservedOutsideExcel=db.solicitacoes_cotacao.filter(x=>!originalIds.has(x.id)).length;
 if(source.mode==='replace'){
  const removeRelated=new Set();for(const row of db.solicitacoes_cotacao.filter(x=>!originalIds.has(x.id))){try{const deletion=deleteRecord(db,ctx,row.id,{validateOnly:true});for(const id of deletion.relatedIds)removeRelated.add(id);report.removedRequests.push(row.id);report.removedSnapshots.push(deletion.snapshot)}catch(error){report.protectedRecords.push(row.id)}}
  db.solicitacoes_cotacao=db.solicitacoes_cotacao.filter(x=>!removeRelated.has(x.id));for(const name of ['opcoes_frete','cargas','volumes','coletas','entregas','anexos'])if(Array.isArray(db[name]))db[name]=db[name].filter(x=>!removeRelated.has(x.id));
  report.preservedOutsideExcel=0;
 }
 initial=new Map(db.solicitacoes_cotacao.map(r=>[r.id,r]));
 const childIndexes=new Map(['opcoes_frete','cargas','coletas','entregas','anexos'].map(name=>{const index=new Map();for(const row of db[name]){const list=index.get(row.solicitacao_id)||[];list.push(row);index.set(row.solicitacao_id,list)}return[name,index]}));
 const collectionIds=new Map(['opcoes_frete','cargas','coletas','entregas'].map(name=>[name,new Set(db[name].map(x=>x.id))]));
 const attachmentRefs=new Set(db.anexos.flatMap(x=>[x.referencia_original,x.caminho_vinculado].filter(Boolean).map(ref=>x.solicitacao_id+'|'+ref)));
 async function master(collection,name){
  if(!txt(name))return null;const key=collection+'|'+txt(name);if(masterCache.has(key))return masterCache.get(key);
  let row=db[collection].find(x=>txt(x.nome||x.nome_exibicao||x.cliente_original)===txt(name)||collection==='empresas'&&x.origens_historicas?.includes(txt(name)));
  if(!row){const matches=db[collection].filter(x=>normalize(x.nome||x.nome_exibicao)===normalize(name));if(matches.length===1)row=matches[0]}
  if(!row){const prefix={empresas:'EMP',clientes:'CLI',transportadoras:'TRA'}[collection],id=prefix+'-XLSX-'+(await hash(txt(name))).slice(0,16);row={id,...(collection==='clientes'?{nome:txt(name),contatos:[],campos_operacionais:{esmart_nokia:normalize(name)==='nokia',personalizados:[]}}:{nome_exibicao:txt(name),origens_historicas:[txt(name)]}),ativo:true,cnpj:null,origem_importacao:source.source.sha256};if(collection==='transportadoras')Object.assign(row,{regioes:[],modalidades:[],contatos:[]});db[collection].push(row);report.addedMasters[collection]=(report.addedMasters[collection]||0)+1}
  masterCache.set(key,row.id);return row.id;
 }
 // Preserve company IDs from the previous migration, even when legal names differ from Excel codes.
 for(const [code,id]of Object.entries({LIVION:'EMP-LIVION',RHCS:'EMP-RHCS',RHTE:'EMP-RHTE-HIST'}))if(db.empresas.some(x=>x.id===id))masterCache.set('empresas|'+code,id);
 for(const item of source.sheets.Endereços.rows){const cells=item.cells,name=txt(cells[1]),clientId=await master('clientes',name),id=txt(cells[0])||'END-XLSX-'+(await hash(JSON.stringify(cells))).slice(0,16),old=db.enderecos.find(x=>x.id===id),record={...(old||{}),id,cliente_id:clientId,cliente_original:name,uf:txt(cells[2])||null,cidade:txt(cells[3])||null,logradouro_completo:txt(cells[4])||null,contato:txt(cells[5])||null,cnpj:txt(cells[6])||null,centro:txt(cells[7])||null,...(!old?{ativo:true,principal:false,exige_agendamento:false}:{}),legado:{...(old?.legado||{}),aba:'Endereços',linha:item.row,campos_originais:originalFields(source.sheets.Endereços,item),fonte_sha256:source.source.sha256}};if(old)Object.assign(old,record);else{db.enderecos.push(record);report.addedMasters.enderecos=(report.addedMasters.enderecos||0)+1}}
 const byRequest=(name,id)=>childIndexes.get(name)?.get(id)||[];
 const upsertChild=(name,id,prefix,fields,selector)=>{const rows=byRequest(name,id),old=selector?rows.find(selector):rows[0];if(old){Object.assign(old,fields);return old}const row={id:prefix+'-XLSX-'+id,solicitacao_id:id,...fields};if(collectionIds.get(name).has(row.id))fail('Colisão de identificador em '+name,409);db[name].push(row);collectionIds.get(name).add(row.id);rows.push(row);childIndexes.get(name).set(id,rows);return row};
 for(const item of table.rows){
  const r=item.cells,id=txt(r[0]),old=initial.get(id);
  const quote=normalize(r[5]),delivery=normalize(r[30]),existingFamily=Object.fromEntries(['opcoes_frete','cargas','coletas','entregas','anexos'].map(name=>[name,byRequest(name,id)]));
  if(old&&(old.cancelamento||financialBlock({record:old,...existingFamily}))){report.protectedRecords.push(id);continue}
  // A numeric value in the visual separator DADOS NOTA identifies the 238 historical rows whose final block is one column left.
  const shifted=numeric(r[39])!==null&&txt(r[44])==='';if(shifted)report.shiftedNoteRows++;
  const offset=shifted?-1:0,noteValue=numeric(r[40+offset]),weight=numeric(r[41+offset]),volumes=numeric(r[42+offset]),pieces=numeric(r[43+offset]),freight=numeric(r[15]);
  const companyId=await master('empresas',txt(r[2])),clientId=await master('clientes',txt(r[7])),carrierId=await master('transportadoras',txt(r[13]));
  if(!companyId)fail('Empresa ausente na linha '+item.row,400);
  const requestFields={empresa_id:companyId,empresa_original:txt(r[2]),marcador_cor_historico:txt(r[3])||null,marcador:{...(old?.marcador||{}),cor:txt(r[3])||null,historico:true},cliente_id:clientId,cliente_original:txt(r[7])||null,uf_destino:txt(r[9])||null,cidade_destino:txt(r[10])||null,destino_original:txt(r[11])||null,responsavel_destino:txt(r[12])||null,notas:notes(r[4]),valor_total_notas:noteValue,quantidade_pecas:pieces,peso_total:weight,quantidade_volumes:volumes,data_solicitacao:day(r[6]),observacoes:txt(r[19])||null,status:markerStatus(r[5],r[30],r[21]),legado:{...(old?.legado||{}),aba:'Dados',linha:item.row,id_original:id,campos_originais:originalFields(table,item),fonte_sha256:source.source.sha256,mapeamento_bloco_nota:shifted?'deslocado_uma_coluna':'cabecalhos'}};
  for(const index of [6,17,22,23,32,33])if(txt(r[index])&&!day(r[index]))report.invalidDates++;
  const before=old?JSON.stringify([old,existingFamily]):null;
  const request=old||{id,endereco_origem_id:null,endereco_destino_id:null,tipo_carga:null,modalidade_desejada:null,urgencia:false,qualidade_dados:[],criado_por:'Importação Excel',criado_em:now};Object.assign(request,requestFields);if(!old)db.solicitacoes_cotacao.push(request);
  const candidates=db.enderecos.filter(x=>x.cliente_id===clientId&&normalize(x.cidade)===normalize(r[10])&&normalize(x.uf)===normalize(r[9]));if(!request.endereco_destino_id&&candidates.length===1)request.endereco_destino_id=candidates[0].id;
  if(clientId&&!db.vinculos_empresa_cliente.some(x=>x.empresa_id===companyId&&x.cliente_id===clientId))db.vinculos_empresa_cliente.push({id:'VEC-XLSX-'+companyId+'-'+clientId,empresa_id:companyId,cliente_id:clientId,ativo:true,origem:'importacao_excel',destinos_ids:null});
  const proposal=upsertChild('opcoes_frete',id,'OPT',{transportadora_id:carrierId,transportadora_original:txt(r[13])||null,numero_cotacao:txt(r[14])||null,valor:freight,prazo:txt(r[16])||null,data_proposta:day(r[6]),previsao:day(r[17]),data_prometida_transportadora:day(r[17]),observacoes:txt(r[19])||null,status:quote==='fechado'?'Fechada':quote==='cotando'?'Cotando':quote==='cancelada'?'Cancelada':'Não fechada',status_historico:txt(r[5])||null,escolhida:quote==='fechado',legado:{linha:item.row,status_original:r[5]??null,fonte_sha256:source.source.sha256}},x=>x.legado||x.origem_importacao==='excel');
  for(const other of byRequest('opcoes_frete',id))if(other.id!==proposal.id&&other.escolhida){other.escolhida=false;other.status='Não fechada'}
  const chosen=byRequest('opcoes_frete',id).find(x=>x.escolhida),divide=d=>chosen?.valor!=null&&d>0?chosen.valor/d:null;
  upsertChild('cargas',id,'CAR',{valor_nota:noteValue,peso_total:weight,quantidade_volumes:volumes,quantidade_pecas:pieces,valor_por_peca_legado:r[44+offset]??null,indicadores:{valor_frete_por_peca:divide(pieces),valor_frete_por_kg:divide(weight),valor_frete_por_volume:divide(volumes),percentual_frete_sobre_notas:divide(noteValue)}});
  const collection=normalize(r[21]);upsertChild('coletas',id,'COL',{status:collection==='sim'?'coletada':quote==='fechado'?'aguardando_solicitacao':'nao_aplicavel_proposta_nao_fechada',data_coleta:day(r[23]),data_hora_efetiva:day(r[23]),data_esmart_nokia:day(r[22]),observacoes:txt(r[28])||null,valor_original_coletado:r[21]??null});
  const deliveryState={cliente:'a_caminho_do_cliente',entregue:'entregue',sefaz:'retida_em_posto_fiscal_sefaz',extraviada:'extraviada',cancelada:'cancelada',nao_fechado:'nao_aplicavel_proposta_nao_fechada'}[delivery]||(quote==='fechado'?'aguardando_transporte':'nao_aplicavel_proposta_nao_fechada');
  upsertChild('entregas',id,'ENT',{status:deliveryState,status_historico:txt(r[30])||null,exige_agendamento:normalize(r[31])==='sim'?true:normalize(r[31])==='nao'?false:null,data_agendada_cliente:day(r[32]),data_prometida_transportadora:day(r[17]),data_entrega_real:day(r[33]),data_entrega:day(r[33]),dias_atraso_original:r[34]??null,observacoes:txt(r[38])||null});
  for(const[index,stage,type]of[[18,'propostas','pdf_cotacao'],[24,'coleta','foto_carga'],[25,'coleta','foto_carga'],[26,'coleta','foto_carga'],[27,'coleta','foto_carga'],[35,'entrega','pdf_nota_fiscal'],[36,'entrega','romaneio'],[37,'entrega','comprovante_entrega']]){
   const reference=txt(r[index]);if(!reference)continue;const refKey=id+'|'+reference,exists=attachmentRefs.has(refKey);if(!exists){const attachment={id:'ANX-XLSX-'+id+'-'+index,solicitacao_id:id,entidade_tipo:'solicitacao_cotacao',entidade_id:id,etapa:stage,tipo:type,nome_original:reference.split(/[\\/]/).at(-1),referencia_original:reference,caminho_vinculado:null,localizado:false,estado:'pendente',motivo:'Referência importada do Excel; arquivo físico preservado e sujeito à reconciliação.',novo_upload:false,fonte_sha256:source.source.sha256};db.anexos.push(attachment);const list=byRequest('anexos',id);list.push(attachment);childIndexes.get('anexos').set(id,list);attachmentRefs.add(refKey);report.addedAttachments++}
  }
  const after=JSON.stringify([request,Object.fromEntries(['opcoes_frete','cargas','coletas','entregas','anexos'].map(name=>[name,byRequest(name,id)]))]);
  if(!old){report.added++;changes.push(id)}else if(before!==after){report.updated++;changes.push(id)}else report.unchanged++;
 }
 for(const item of source.sheets.Logos.rows){const name=txt(item.cells[0]),reference=txt(item.cells[1]);if(!name||!reference)continue;const clientId=await master('clientes',name),client=db.clientes.find(x=>x.id===clientId);if(!client.logo_anexo_id){let logo=db.anexos.find(x=>x.entidade_id===clientId&&x.referencia_original===reference);if(!logo){logo={id:'LOGO-XLSX-'+clientId,entidade_tipo:'cliente',entidade_id:clientId,solicitacao_id:null,etapa:'cadastro',tipo:'logo_cliente',nome_original:reference.split(/[\\/]/).at(-1),referencia_original:reference,localizado:false,caminho_vinculado:null,novo_upload:false,estado:'pendente'};db.anexos.push(logo)}client.logo_anexo_id=logo.id}}
 db.configuracoes??={};db.configuracoes.status_permitidos=[...new Set([...(db.configuracoes.status_permitidos||[]),'Não fechado'])];
 report.after=db.solicitacoes_cotacao.length;report.changedIds=changes;
 // Preserve all retained IDs and their attachment links; removed records remain in the full snapshot and independent audit.
 const finalRequestIds=new Set(db.solicitacoes_cotacao.map(x=>x.id)),finalAttachmentIds=new Set(db.anexos.map(x=>x.id)),removedIds=new Set(report.removedRequests);
 if(current.solicitacoes_cotacao.some(x=>!removedIds.has(x.id)&&!finalRequestIds.has(x.id))||current.anexos.some(x=>!removedIds.has(x.solicitacao_id)&&!finalAttachmentIds.has(x.id)))fail('Falha na preservação de registros ou anexos.',409);
 const unique=new Set(db.solicitacoes_cotacao.map(x=>x.id));if(unique.size!==db.solicitacoes_cotacao.length||ids.some(id=>!unique.has(id))||(source.mode==='replace'&&!report.protectedRecords.length&&unique.size!==ids.length))fail('Reconciliação dos IDs falhou.',409);
 return{data:db,report};
}
