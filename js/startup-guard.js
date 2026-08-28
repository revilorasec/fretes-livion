(function(){
  const state={stage:'carregando_modulos',startedAt:Date.now(),done:false};
  const safe=e=>({stage:state.stage,name:e?.name||'Error',message:String(e?.message||e||'Falha desconhecida').slice(0,500),stack:String(e?.stack||'').split('\n').slice(0,6).join('\n')});
  function gate(){let g=document.getElementById('gate');if(!g){g=document.createElement('div');g.id='gate';g.className='gate';document.body.prepend(g)}return g}
  function fail(error){if(state.done)return;state.done=true;clearTimeout(state.timer);const d=safe(error);console.error('[Fretes] Falha na inicialização',d);const g=gate();g.innerHTML='<div class="card startup-error" style="color:#102235;max-width:560px"><h2>Não foi possível iniciar</h2><p><b>Etapa:</b> '+d.stage.replaceAll('_',' ')+'</p><p>'+d.message.replace(/[&<>"\']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))+'</p><div class="toolbar"><button class="primary" id="startupRetry">Tentar novamente</button><button class="ghost" id="startupCopy">Copiar detalhes técnicos</button></div></div>';document.getElementById('startupRetry').onclick=()=>location.reload();document.getElementById('startupCopy').onclick=async()=>{await navigator.clipboard?.writeText(JSON.stringify(d,null,2));document.getElementById('startupCopy').textContent='Detalhes copiados'};document.getElementById('shell')?.classList.add('hidden')}
  state.setStage=s=>{state.stage=s;const p=document.querySelector('#gate p');if(p)p.textContent='Preparando cotações · '+s.replaceAll('_','… ')};
  state.complete=()=>{state.done=true;clearTimeout(state.timer)};state.fail=fail;
  state.timer=setTimeout(()=>fail(new Error('A etapa não respondeu dentro de 30 segundos.')),30000);
  addEventListener('error',e=>fail(e.error||new Error(e.message||'Falha ao carregar módulo')));
  addEventListener('unhandledrejection',e=>fail(e.reason||new Error('Promise rejeitada')));
  window.__FRETES_STARTUP__=state;
})();
