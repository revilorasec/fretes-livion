export const escapeHtml=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function sortHistory(items,order='newest'){
 const dateKey=x=>{const s=String(x.data_solicitacao||'').slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;const d=new Date(s+'T12:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s?s:null};
 const collator=new Intl.Collator('pt-BR',{numeric:true,sensitivity:'base'});
 return items.slice().sort((a,b)=>{
  if(order==='client'||order==='note'){const text=x=>order==='client'?x.cliente_original:(x.notas||[]).join(', ');const c=collator.compare(text(a)||'',text(b)||'');if(c)return c;}
  const da=dateKey(a),db=dateKey(b);if(da===null&&db!==null)return 1;if(db===null&&da!==null)return-1;
  return (da&&db?da.localeCompare(db)*(order==='oldest'?1:-1):0)||collator.compare(a.id,b.id);
 });
}
export function photoMarkup(a){
 const e=escapeHtml,available=a.localizado&&a.caminho_vinculado;
 return `<figure class="cargo-photo"><button type="button" class="cargo-photo-open" data-photo-id="${e(a.id)}" ${available?'':'disabled'} aria-label="Ampliar foto ${e(a.nome_original)}"><img alt="${e(a.nome_original)}" decoding="async" hidden><span class="photo-message">${available?'Carregando foto…':'Arquivo pendente'}</span></button><figcaption>${e(a.nome_original)}${a.vinculo_inferido?'<small>Histórica recuperada por ID</small>':''}</figcaption></figure>`;
}
export function photoGroups(photos){
 const current=photos.filter(x=>!x.vinculo_inferido),recovered=photos.filter(x=>x.vinculo_inferido);
 return `<div class="cargo-photo-grid">${current.map(photoMarkup).join('')}</div>${recovered.length?`<details class="recovered-photos"><summary>${recovered.length} foto(s) histórica(s) recuperada(s) por ID</summary><p class="muted">O ID no nome do arquivo corresponde à cotação. Estas fotos não estavam nos campos atuais da planilha.</p><div class="cargo-photo-grid">${recovered.map(photoMarkup).join('')}</div></details>`:''}${photos.length?'':'<p class="muted">Nenhuma foto anexada a esta cotação.</p>'}`;
}
// Reuses the authenticated attachment API. No public file links or persistent media cache.
export function createPhotoGallery({getFiles,getRequest,fileUrl,notify}){
 const cache=new Map(),pending=new Map(),queue=[];let active=0,scheduled=false,viewerFiles=[],position=0,generation=0;
 const e=escapeHtml;
 const revoke=url=>{if(url?.startsWith('blob:'))URL.revokeObjectURL(url)};
 function pump(){while(active<2&&queue.length){const task=queue.shift();active++;Promise.resolve().then(task.run).then(task.resolve,task.reject).finally(()=>{active--;pump()})}}
 function urlFor(a){
  if(cache.has(a.id)){const url=cache.get(a.id);cache.delete(a.id);cache.set(a.id,url);return Promise.resolve(url)}
  if(pending.has(a.id))return pending.get(a.id);
  const promise=new Promise((resolve,reject)=>{queue.push({resolve,reject,run:async()=>{const url=await fileUrl(a);if(!url)throw Error('Arquivo não encontrado');cache.set(a.id,url);while(cache.size>24){const key=cache.keys().next().value;revoke(cache.get(key));cache.delete(key)}return url}});pump()}).finally(()=>pending.delete(a.id));pending.set(a.id,promise);return promise;
 }
 async function preview(button){
  if(!button.isConnected||button.dataset.loading||button.disabled)return;button.dataset.loading='true';
  const a=getFiles().find(x=>x.id===button.dataset.photoId);if(!a)return;
  const img=button.querySelector('img'),message=button.querySelector('.photo-message');
  try{const url=await urlFor(a);if(!button.isConnected)return;img.onload=()=>{img.hidden=false;message.hidden=true};img.onerror=()=>{cache.delete(a.id);revoke(url);message.hidden=false;message.textContent='Não foi possível exibir. Toque para tentar novamente.';button.dataset.failed='true'};img.src=url}
  catch{if(button.isConnected){message.textContent='Não foi possível carregar. Toque para tentar novamente.';button.dataset.failed='true'}}
 }
 const observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){observer.unobserve(entry.target);preview(entry.target)}},{rootMargin:'120px'});
 const scan=()=>{scheduled=false;document.querySelectorAll('[data-photo-id]:not([data-observed])').forEach(b=>{b.dataset.observed='true';observer.observe(b)})};
 const mutations=new MutationObserver(()=>{if(!scheduled){scheduled=true;requestAnimationFrame(scan)}});mutations.observe(document.body,{childList:true,subtree:true});
 const dialog=document.createElement('dialog');dialog.className='photo-viewer';dialog.setAttribute('aria-label','Fotos da carga');dialog.innerHTML='<div class="photo-viewer-heading"><div><b data-photo-context></b><small data-photo-counter></small></div><button type="button" data-gallery="close" aria-label="Fechar fotos">×</button></div><div class="photo-viewer-image"><img alt="" hidden><p role="status"></p></div><p data-photo-name></p><div class="photo-viewer-actions"><button type="button" data-gallery="prev">← Anterior</button><button type="button" data-gallery="download">Baixar foto</button><button type="button" data-gallery="next">Próxima →</button></div>';document.body.append(dialog);
 const status=dialog.querySelector('[role=status]'),image=dialog.querySelector('img');
 async function show(){
  const token=++generation,a=viewerFiles[position],r=getRequest(a.solicitacao_id);image.hidden=true;image.removeAttribute('src');status.hidden=false;status.textContent='Carregando foto…';
  dialog.querySelector('[data-photo-context]').textContent=r?`Nota ${(r.notas||[]).join(', ')||'não informada'} · ${r.cliente_original||'Cliente'} · ${[r.cidade_destino,r.uf_destino].filter(Boolean).join(' / ')}`:'Fotos da carga';
  dialog.querySelector('[data-photo-counter]').textContent=`Foto ${position+1} de ${viewerFiles.length}`;
  dialog.querySelector('[data-photo-name]').textContent=a.nome_original+(a.vinculo_inferido?' · Histórica recuperada por ID':'');
  dialog.querySelector('[data-gallery=prev]').disabled=position===0;dialog.querySelector('[data-gallery=next]').disabled=position===viewerFiles.length-1;
  try{const url=await urlFor(a);if(token!==generation||!dialog.open)return;image.onload=()=>{if(token===generation){image.hidden=false;status.hidden=true}};image.onerror=()=>{status.textContent='Não foi possível exibir esta imagem. Você pode tentar baixá-la.'};image.alt=a.nome_original;image.src=url}catch(err){if(token===generation)status.textContent=err.message||'Não foi possível carregar a foto.'}
 }
 async function open(id){const a=getFiles().find(x=>x.id===id);if(!a?.localizado||!a.caminho_vinculado)return notify('Arquivo ainda não localizado.');viewerFiles=getFiles().filter(x=>x.tipo==='foto_carga'&&x.solicitacao_id===a.solicitacao_id&&x.localizado&&x.caminho_vinculado);if(!viewerFiles.some(x=>x.id===id))viewerFiles=[a];position=viewerFiles.findIndex(x=>x.id===id);if(!dialog.open)dialog.showModal();await show()}
 function move(delta){position=Math.max(0,Math.min(viewerFiles.length-1,position+delta));show()}
 dialog.addEventListener('close',()=>{generation++;image.removeAttribute('src');image.hidden=true});
 dialog.addEventListener('keydown',ev=>{if(ev.key==='ArrowLeft'){ev.preventDefault();move(-1)}if(ev.key==='ArrowRight'){ev.preventDefault();move(1)}});
 dialog.addEventListener('click',async ev=>{const action=ev.target.closest('[data-gallery]')?.dataset.gallery;if(action==='close')dialog.close();if(action==='prev')move(-1);if(action==='next')move(1);if(action==='download'){try{const a=viewerFiles[position],link=document.createElement('a');link.href=await urlFor(a);link.download=a.nome_original||'foto';link.click()}catch(err){notify(err.message)}}});
 document.body.addEventListener('click',ev=>{const b=ev.target.closest('[data-photo-id]');if(!b)return;if(b.dataset.failed){delete b.dataset.failed;delete b.dataset.loading;preview(b)}else open(b.dataset.photoId)});
 window.addEventListener('pagehide',()=>{cache.forEach(revoke);cache.clear();observer.disconnect();mutations.disconnect()},{once:true});
 return{open};
}
