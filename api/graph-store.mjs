import{fail}from'./policy.mjs';
const DRIVE='b!VXQ56DCbpUqLpZcv20CLTu54zOQjrzhLps9TgGfWTtg3fKs9Eh_FSZl0TAmERhaR';
const ROOT='00-PORTAL LIVION/COTAÇÃO DE FRETES';
const encode=path=>path.split('/').map(encodeURIComponent).join('/');
export class GraphStore{
 constructor(token,fetcher=fetch){this.token=token;this.fetcher=fetcher;this.base=`https://graph.microsoft.com/v1.0/drives/${DRIVE}/root:/${encode(ROOT)}`}
 path(path){if(typeof path!=='string'||path.startsWith('/')||path.split('/').some(x=>!x||x==='.'||x==='..')||/[\\\u0000-\u001f]/.test(path))fail('Caminho inválido.',400);return this.base+'/'+encode(path)+':'}
 async req(url,options={}){const response=await this.fetcher(url,{...options,headers:{authorization:'Bearer '+this.token,...options.headers}});if(!response.ok)fail(response.status===412?'Conflito: outra sessão atualizou os dados.':'Falha ao acessar os arquivos corporativos.',[401,403,404,409,412].includes(response.status)?response.status:502);return response}
 async load(){const path=this.path('Dados/dados.json'),meta=await(await this.req(path+'?$select=eTag')).json(),response=await this.req(path+'/content'),raw=await response.text(),data=JSON.parse(raw);
  const rows=data.solicitacoes_cotacao;if(!Array.isArray(rows)||new Set(rows.map(x=>x.id)).size!==rows.length||rows.some(x=>!x.id))fail('Integridade do banco inválida.',409);
  // Capture content eTag, then re-check metadata to avoid pairing a stale revision with newer bytes.
  const after=await(await this.req(path+'?$select=eTag')).json();if(meta.eTag!==after.eTag)fail('Banco mudou durante a leitura. Tente novamente.',412);
  this.original=data;this.raw=raw;this.etag=meta.eTag;return{data,etag:meta.eTag};
 }
 async folder(path){const parts=path.split('/');for(let i=0;i<parts.length;i++){const rel=parts.slice(0,i+1).join('/');let r=await this.fetcher(this.path(rel)+'?$select=id',{headers:{authorization:'Bearer '+this.token}});if(r.status===404){const parent=i?this.path(parts.slice(0,i).join('/')):this.base+':';r=await this.fetcher(parent+'/children',{method:'POST',headers:{authorization:'Bearer '+this.token,'content-type':'application/json'},body:JSON.stringify({name:parts[i],folder:{},'@microsoft.graph.conflictBehavior':'fail'})});if(!r.ok&&r.status!==409)fail('Não foi possível preparar pasta de arquivos.',502)}else if(!r.ok)fail('Sem acesso à pasta de arquivos.',r.status)}}
 async save(data,etag){
  await this.folder('Backups');const backup=this.path('Backups/dados_'+new Date().toISOString().slice(0,10)+'.json');
  const existing=await this.fetcher(backup+'?$select=id',{headers:{authorization:'Bearer '+this.token}});
  if(existing.status===404){const r=await this.fetcher(backup+'/content?@microsoft.graph.conflictBehavior=fail',{method:'PUT',headers:{authorization:'Bearer '+this.token,'content-type':'application/json','If-None-Match':'*'},body:this.raw||JSON.stringify(this.original)});if(!r.ok&&![409,412].includes(r.status))fail('Backup obrigatório não pôde ser preservado.',502)}else if(!existing.ok)fail('Não foi possível verificar o backup obrigatório.',502);
  const saved=await(await this.req(this.path('Dados/dados.json')+'/content',{method:'PUT',headers:{'content-type':'application/json','If-Match':etag},body:JSON.stringify(data,null,2)})).json();return saved.eTag;
 }
 async backup(path){if(!path.startsWith('Backups/antes_importacao_excel_')||!this.raw)fail('Snapshot de importação inválido.',400);await this.folder('Backups');await this.req(this.path(path)+'/content?@microsoft.graph.conflictBehavior=fail',{method:'PUT',headers:{'content-type':'application/json','If-None-Match':'*'},body:this.raw});return path}
 async upload(path,bytes,type){await this.folder(path.split('/').slice(0,-1).join('/'));
  if(bytes.byteLength<3800000){await this.req(this.path(path)+'/content?@microsoft.graph.conflictBehavior=fail',{method:'PUT',headers:{'content-type':type,'If-None-Match':'*'},body:bytes});return}
  const session=await(await this.req(this.path(path)+'/createUploadSession',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({item:{'@microsoft.graph.conflictBehavior':'fail'}})})).json();
  for(let start=0;start<bytes.byteLength;start+=3276800){const end=Math.min(start+3276800,bytes.byteLength),r=await this.fetcher(session.uploadUrl,{method:'PUT',headers:{'Content-Range':`bytes ${start}-${end-1}/${bytes.byteLength}`},body:bytes.slice(start,end)});if(!r.ok||(end===bytes.byteLength&&![200,201].includes(r.status)))fail('Falha no envio do arquivo.',502)}
 }
 file(path){return this.req(this.path(path)+'/content')}
 remove(path){return this.req(this.path(path),{method:'DELETE'})}
}
