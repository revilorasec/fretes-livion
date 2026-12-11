import{OWNER,email,fail,normalize,permissions,scopedData,financialBlock}from'./policy.mjs';
import{validCnpj}from'./cnpj.mjs';
export{validCnpj}from'./cnpj.mjs';
const text=v=>String(v??'').trim(),digits=v=>text(v).replace(/\D/g,'');
const nameOf=x=>x.nome||x.nome_exibicao||'';
const addressKey=x=>[x.cliente_id,normalize(x.uf),normalize(x.cidade),normalize(x.logradouro_completo)].join('|');
const stable=async(prefix,value)=>prefix+'-BD-'+[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))].map(x=>x.toString(16).padStart(2,'0')).join('').slice(0,16);
export async function registerFromHistory(current,ctx){
 if(!permissions(ctx).admin)fail('Somente administrador pode cadastrar a partir do histórico.');
 const db=structuredClone(current),report={clientsAdded:0,addressesAdded:0,linksAdded:0,requestsLinked:0,clientCnpjsFilled:0,clients:0,addresses:0,validDestinationCnpjs:0,ambiguousClientCnpjs:0};
 for(const name of ['clientes','enderecos','vinculos_empresa_cliente'])db[name]??=[];
 const clients=new Map(db.clientes.map(x=>[normalize(x.nome),x])),clientIds=new Map(db.clientes.map(x=>[x.id,x]));
 async function clientFor(name){const key=normalize(name);if(!key)return null;let c=clients.get(key);if(!c){c={id:await stable('CLI',key),nome:text(name),ativo:true,cnpj:null,contatos:[],campos_operacionais:{esmart_nokia:key==='nokia',personalizados:[]},origem:'historico_cotacoes'};db.clientes.push(c);clients.set(key,c);clientIds.set(c.id,c);report.clientsAdded++}return c}
 for(const address of db.enderecos)if(!clientIds.has(address.cliente_id)&&text(address.cliente_original)){const c=await clientFor(address.cliente_original);address.cliente_id=c.id;report.requestsLinked++}
 const addresses=new Map(db.enderecos.map(x=>[addressKey(x),x])),links=new Map(db.vinculos_empresa_cliente.map(x=>[x.empresa_id+'|'+x.cliente_id,x]));
 for(const request of db.solicitacoes_cotacao||[]){
  const c=clientIds.get(request.cliente_id)||await clientFor(request.cliente_original);if(!c)continue;
  if(!request.cliente_id||!clientIds.has(request.cliente_id)){request.cliente_id=c.id;report.requestsLinked++}
  let destination=null;
  if(text(request.destino_original)&&text(request.uf_destino)&&text(request.cidade_destino)){
   const value={cliente_id:c.id,uf:text(request.uf_destino).toUpperCase(),cidade:text(request.cidade_destino),logradouro_completo:text(request.destino_original)},key=addressKey(value);destination=addresses.get(key);
   if(!destination){const explicit=request.cnpj_destino||request.cnpj_cliente||request.legado?.campos_originais?.['CNPJ'];destination={id:await stable('END',key),...value,cliente_original:c.nome,cnpj:validCnpj(explicit)?digits(explicit):null,contato:request.responsavel_destino||null,ativo:true,principal:false,exige_agendamento:false,origem:'historico_cotacoes'};db.enderecos.push(destination);addresses.set(key,destination);report.addressesAdded++}
   if(!request.endereco_destino_id){request.endereco_destino_id=destination.id;report.requestsLinked++}
  }
  if(request.empresa_id){const key=request.empresa_id+'|'+c.id;let link=links.get(key);if(!link){link={id:await stable('VEC',key),empresa_id:request.empresa_id,cliente_id:c.id,ativo:true,destinos_ids:null,origem:'historico_cotacoes'};db.vinculos_empresa_cliente.push(link);links.set(key,link);report.linksAdded++}
   // Restricted destination lists are not broadened automatically.
  }
 }
 for(const client of db.clientes){const cnpjs=new Set(db.enderecos.filter(x=>x.cliente_id===client.id&&x.ativo!==false&&validCnpj(x.cnpj)).map(x=>digits(x.cnpj)));if(!text(client.cnpj)&&cnpjs.size===1){client.cnpj=[...cnpjs][0];report.clientCnpjsFilled++}if(cnpjs.size>1)report.ambiguousClientCnpjs++}
 report.clients=db.clientes.length;report.addresses=db.enderecos.length;report.validDestinationCnpjs=db.enderecos.filter(x=>validCnpj(x.cnpj)).length;
 report.changed=report.clientsAdded+report.addressesAdded+report.linksAdded+report.requestsLinked+report.clientCnpjsFilled>0;
 return{data:db,report};
}
export async function registerRomaneio(current,ctx,body,fileMeta){
 const p=permissions(ctx);if(!p.catalogs&&!p.admin)fail('Sem permissão para cadastrar clientes e destinos.');
 const company=(current.empresas||[]).find(x=>x.id===body.companyId&&x.ativo!==false),visible=scopedData(current,ctx);if(!company||!visible.empresas.some(x=>x.id===company.id))fail('Empresa fora do escopo.');
 const f=body.fields||{},cnpj=digits(f.cnpj),clientName=text(f.client),uf=text(f.uf).toUpperCase(),city=text(f.city),address=text(f.address),noteValue=Number(f.noteValue),weight=Number(f.weight);
 if(!validCnpj(cnpj)||!clientName||clientName.length>200||!/^\w{2}$/.test(uf)||!['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'].includes(uf)||!city||city.length>150||address.length<5||address.length>2000||f.noteValue==null||f.noteValue===''||!Number.isFinite(noteValue)||noteValue<0||f.weight==null||f.weight===''||!Number.isFinite(weight)||weight<=0)fail('Confira CNPJ, cliente, endereço, UF, cidade, valor da NF e peso total.',400);
 const db=structuredClone(current);for(const name of ['clientes','enderecos','vinculos_empresa_cliente','anexos'])db[name]??=[];
 let client=db.clientes.find(x=>normalize(x.nome)===normalize(clientName));
 if(client&&!visible.clientes.some(x=>x.id===client.id)&&!p.admin)fail('Cliente fora do escopo.');
 if(!client){client={id:await stable('CLI',normalize(clientName)),nome:clientName,cnpj:null,ativo:true,contatos:[],origem:'romaneio',campos_operacionais:{esmart_nokia:false,personalizados:[]}};if(db.clientes.some(x=>x.id===client.id))fail('Identificador de cliente em conflito.',409);db.clientes.push(client)}
 if(client.ativo===false)fail('Cliente inativo. Reative o cadastro antes de usar o romaneio.',409);
 let destination=db.enderecos.find(x=>x.cliente_id===client.id&&normalize(x.logradouro_completo)===normalize(address)&&normalize(x.cidade)===normalize(city)&&text(x.uf).toUpperCase()===uf&&(!x.cnpj||digits(x.cnpj)===cnpj));
 if(!destination){destination={id:await stable('END',[client.id,cnpj,uf,normalize(city),normalize(address)].join('|')),cliente_id:client.id,cliente_original:client.nome,uf,cidade:city,logradouro_completo:address,cnpj,ativo:true,principal:false,exige_agendamento:false,origem:'romaneio'};if(db.enderecos.some(x=>x.id===destination.id))fail('Destino já existe e precisa de revisão.',409);db.enderecos.push(destination)}else{if(destination.ativo===false)fail('Destino inativo. Reative-o antes de continuar.',409);if(!destination.cnpj)destination.cnpj=cnpj}
 let link=db.vinculos_empresa_cliente.find(x=>x.empresa_id===company.id&&x.cliente_id===client.id);if(link&&link.ativo!==true&&!p.admin)fail('Vínculo do cliente com a empresa está inativo.');if(!link){link={id:await stable('VEC',company.id+'|'+client.id),empresa_id:company.id,cliente_id:client.id,ativo:true,destinos_ids:null,origem:'romaneio'};db.vinculos_empresa_cliente.push(link)}else{link.ativo=true;if(Array.isArray(link.destinos_ids)&&link.destinos_ids.length&&!link.destinos_ids.includes(destination.id))link.destinos_ids.push(destination.id)}
 const optionalCount=key=>{if(f[key]===null||f[key]===undefined||f[key]==='')return null;const n=Number(f[key]);if(!Number.isSafeInteger(n)||n<0)fail('Volumes e peças devem ser inteiros não negativos.',400);return n},volumes=optionalCount('volumes'),pieces=optionalCount('pieces'),cargoObservations=text(f.cargoObservations);if(cargoObservations.length>12000)fail('Observações excedem 12.000 caracteres.',400);const fields={cnpj,client:client.nome,uf,city,address,noteValue,weight,volumes,pieces,cargoObservations},existing=db.anexos.find(x=>x.tipo==='romaneio_cadastro'&&x.hash_sha256===fileMeta.sha256&&x.empresa_id===company.id&&x.endereco_id===destination.id);
 const attachment=existing||{id:crypto.randomUUID(),entidade_tipo:'cliente',entidade_id:client.id,solicitacao_id:null,empresa_id:company.id,cliente_id:client.id,endereco_id:destination.id,etapa:'cadastro',tipo:'romaneio_cadastro',nome_original:fileMeta.name,caminho_vinculado:fileMeta.path,hash_sha256:fileMeta.sha256,tamanho:fileMeta.size,mime:fileMeta.type,localizado:true,estado:'disponivel',novo_upload:true,usuario_anexo:ctx.user.email,data_anexo:new Date().toISOString(),dados_romaneio:fields};if(!existing)db.anexos.push(attachment);
 return{data:db,clientId:client.id,addressId:destination.id,companyId:company.id,fields,attachment,reused:!!existing};
}
const containsId=(value,ids)=>typeof value==='string'?ids.has(value):value&&typeof value==='object'?Object.values(value).some(x=>containsId(x,ids)):false;
export function deleteCatalog(current,ctx,body){
 if(!permissions(ctx).permanentDelete)fail('Exclusão permitida somente para Cesar e Marcelo.');
 const type=body.type,id=text(body.id);if(!['clientes','transportadoras','empresas','enderecos'].includes(type))fail('Tipo de cadastro inválido.',400);
 const item=(current[type]||[]).find(x=>x.id===id),visible=scopedData(current,ctx);if(!item||item.excluido_em||!visible[type].some(x=>x.id===id))fail('Cadastro não encontrado.',404);
 const reason=body.confirmed===true?'Exclusão confirmada pelo usuário':text(body.reason);if(body.confirmed!==true&&(reason.length<5||reason.length>2000||body.confirmation!=='EXCLUIR CADASTRO '+id))fail('Informe a justificativa e a confirmação do cadastro.',400);
 const names=new Set([nameOf(item),...(item.origens_historicas||[])].map(normalize));
 const requests=current.solicitacoes_cotacao||[],proposals=current.opcoes_frete||[];
 const referenced=type==='clientes'&&requests.some(x=>x.cliente_id===id||names.has(normalize(x.cliente_original)))||type==='empresas'&&requests.some(x=>x.empresa_id===id||names.has(normalize(x.empresa_original)))||type==='transportadoras'&&proposals.some(x=>x.transportadora_id===id||names.has(normalize(x.transportadora_original)))||type==='enderecos'&&requests.some(x=>x.endereco_destino_id===id||x.endereco_origem_id===id);
 const children=type==='clientes'?(current.enderecos||[]).filter(x=>x.cliente_id===id):[],ids=new Set([id,...children.map(x=>x.id)]),ignore=new Set([type,'historico_alteracoes','vinculos_empresa_cliente',...(type==='clientes'?['enderecos']:[])]);
 const linked=referenced||type==='enderecos'&&(current.vinculos_empresa_cliente||[]).some(x=>(x.destinos_ids||[]).includes(id))||Object.entries(current).some(([name,rows])=>!ignore.has(name)&&Array.isArray(rows)&&rows.some(x=>containsId(x,ids)));
 if(financialBlock(item)||children.some(financialBlock))fail('Cadastro possui bloqueio financeiro.',409);
 if(linked){const db=structuredClone(current),deleted=db[type].find(x=>x.id===id);Object.assign(deleted,{ativo:false,excluido_em:new Date().toISOString(),excluido_por:ctx.user.email});if(type==='clientes')for(const child of db.enderecos.filter(x=>x.cliente_id===id))Object.assign(child,{ativo:false,excluido_em:deleted.excluido_em,excluido_por:ctx.user.email});return{data:db,snapshot:{item,addresses:children},reason,archived:true}}
 const db=structuredClone(current),links=(db.vinculos_empresa_cliente||[]).filter(x=>x.cliente_id===id||x.empresa_id===id);
 db[type]=db[type].filter(x=>x.id!==id);if(type==='clientes')db.enderecos=db.enderecos.filter(x=>x.cliente_id!==id);db.vinculos_empresa_cliente=(db.vinculos_empresa_cliente||[]).filter(x=>x.cliente_id!==id&&x.empresa_id!==id);
 return{data:db,snapshot:{item,addresses:children,links},reason};
}
