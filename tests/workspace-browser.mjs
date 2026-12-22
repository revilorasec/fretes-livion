import fs from'node:fs';import path from'node:path';import http from'node:http';import{spawn}from'node:child_process';import assert from'node:assert/strict';

import{createHandler}from'../api/handler.mjs';import{scopedData}from'../api/policy.mjs';

import{romaneioFixture}from'./romaneio-fixture.mjs';

const root=path.resolve(import.meta.dirname,'..'),output=path.join(root,'verification');fs.mkdirSync(output,{recursive:true});

// Shared fixture functions are extracted without executing the unit test suite.

const fixtureSource=fs.readFileSync(path.join(root,'tests/security.test.mjs'),'utf8');

const fixture=Function(fixtureSource.slice(fixtureSource.indexOf('export const fixture='),fixtureSource.indexOf('function harness(')).replaceAll('export const ','const ')+';return {fixture,context}')();

let db=fixture.fixture(),etag='r1',saves=0,exports=0,uploads=0;
db.opcoes_frete[0].transportadora_original='Braspress Terrestre';db.transportadoras[0].nome_exibicao='Braspress Terrestre';

for(const [i,price]of[[1,150],[2,120]]){db.solicitacoes_cotacao.push({id:'COMPARE-'+i,empresa_id:'e1',cliente_id:'c1',empresa_original:'LIVION',cliente_original:'Cliente fictício',notas:['987'],uf_destino:'SP',cidade_destino:'São Paulo',destino_original:'Rua Alfa, 10',data_solicitacao:'2026-12-02',status:'Não fechado',criado_por:'Importação Excel'});db.opcoes_frete.push({id:'COM-P'+i,solicitacao_id:'COMPARE-'+i,transportadora_original:'Transportadora '+i,valor:price,status:'Não fechada',escolhida:false});db.coletas.push({id:'COM-C'+i,solicitacao_id:'COMPARE-'+i,status:'aguardando_solicitacao',data_coleta:'2026-12-03',data_hora_efetiva:'2026-12-03'})}

db.anexos.push({id:'photo-source',solicitacao_id:'TESTE-1',tipo:'foto_carga',etapa:'coleta',localizado:true,caminho_vinculado:'Anexos/source.png',nome_original:'source.png'},{id:'photo-recovered',solicitacao_id:'TESTE-1',tipo:'foto_carga',etapa:'coleta',localizado:true,caminho_vinculado:'Anexos/recovered.png',nome_original:'recovered.png',vinculo_inferido:'ID original no nome'});

db.enderecos[0].cnpj='11222333000181';db.transportadoras.push({id:'disposable',nome_exibicao:'Descartável fictícia',ativo:true});

for(const r of db.solicitacoes_cotacao.filter(r=>r.id.startsWith('COMPARE-')))r.status='Aguardando cotações';db.solicitacoes_cotacao.find(r=>r.id==='TESTE-1').status='Em transporte';for(const c of db.coletas.filter(c=>c.solicitacao_id.startsWith('COMPARE-'))){c.data_coleta=null;c.data_hora_efetiva=null}for(const id of ['COMPARE-1','COMPARE-2']){db.entregas.push({id:'DE-'+id,solicitacao_id:id,status:'aguardando_transporte'});db.cargas.push({id:'CA-'+id,solicitacao_id:id,peso_total:2,quantidade_volumes:3,quantidade_pecas:4,valor_nota:1000})}for(let i=1;i<=4;i++)db.anexos.push({id:'CP-'+i,solicitacao_id:'COMPARE-1',etapa:'coleta',tipo:'foto_carga',nome_original:'Carga '+i+'.jpg',caminho_vinculado:'Anexos/comparison/'+i+'.jpg',localizado:true});

const fixturePath=path.join(output,'romaneio-ficticio.xlsx');fs.writeFileSync(fixturePath,romaneioFixture());

const baseContext=profile=>fixture.context({administrator:!['readonly','operator'].includes(profile),actions:profile==='readonly'?[]:fixture.context().actions,companies:['*'],user:{email:profile==='owner'?'cesar.oliver@livionsolutions.com.br':profile==='marcelo'?'marcelo.vilela@livionsolutions.com.br':'other@example.test',name:'Usuário fictício'}});

const handler=createHandler({authenticate:async req=>baseContext(req.headers.get('authorization')?.replace('Bearer ','')),repository:()=>({load:async()=>({data:structuredClone(db),etag}),save:async(data,expected)=>{assert.equal(expected,etag);db=data;saves++;etag='r'+(saves+1);return etag},upload:async()=>uploads++,file:async()=>new Response(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a1ioAAAAASUVORK5CYII=','base64'),{headers:{'content-type':'image/png'}})}),audit:async()=>{}});

const server=http.createServer(async(req,res)=>{try{const url=new URL(req.url,'http://localhost');if(url.pathname==='/reference-romaneio.xlsx'&&process.env.ROMANEIO_REFERENCE_FILE){res.setHeader('content-type','application/octet-stream');return res.end(fs.readFileSync(process.env.ROMANEIO_REFERENCE_FILE))}if(url.pathname.startsWith('/functions/v1/freight-api')){if(url.pathname.endsWith('/export'))exports++;const chunks=[];for await(const chunk of req)chunks.push(chunk);const body=Buffer.concat(chunks),result=await handler(new Request('https://example.test'+req.url,{method:req.method,headers:req.headers,...(body.length?{body}: {})}));res.writeHead(result.status,Object.fromEntries(result.headers));return res.end(Buffer.from(await result.arrayBuffer()))}if(url.pathname==='/config.local.json'){const config=JSON.parse(fs.readFileSync(path.join(root,'config.local.json')));config.api.url='http://127.0.0.1:'+server.address().port+'/functions/v1/freight-api';res.setHeader('content-type','application/json');return res.end(JSON.stringify(config))}const file=path.resolve(root,'.'+url.pathname+(url.pathname==='/'?'index.html':''));if(!file.startsWith(root+path.sep))throw Error('outside root');res.setHeader('content-type',({'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file))}catch(error){res.writeHead(404);res.end(error.message)}});

await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;

const chrome=spawn(process.env.FRETES_CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe',[...(process.platform==='linux'?['--no-sandbox','--disable-dev-shm-usage']:[]),'--headless=new','--disable-gpu','--no-first-run','--disable-extensions','--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+path.join(output,'chrome-profile-'+Date.now()),'about:blank'],{windowsHide:true,stdio:['ignore','ignore','pipe']});

const sleep=ms=>new Promise(r=>setTimeout(r,ms));let logs='',socket;chrome.stderr.on('data',x=>logs+=x);const errors=[];

try{

 const end=Date.now()+15000;while(!/DevTools listening on (ws:\/\/[^\s]+)/.test(logs)){if(Date.now()>end)throw Error('Chrome startup failed');await sleep(100)}const debug=new URL(/DevTools listening on (ws:\/\/[^\s]+)/.exec(logs)[1]),target=await(await fetch('http://127.0.0.1:'+debug.port+'/json/new?about:blank',{method:'PUT'})).json();socket=new WebSocket(target.webSocketDebuggerUrl);await new Promise(r=>socket.onopen=r);

 let serial=0;const pending=new Map();socket.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);if(p)m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result)}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text)};

 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++serial;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));setTimeout(()=>{if(pending.has(id)){pending.delete(id);reject(Error('Timeout '+method))}},15000).unref()});

 const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value};

 const until=async expression=>{const deadline=Date.now()+12000;while(!await evaluate(expression)){if(Date.now()>deadline)throw Error('Timeout '+expression+' '+errors.join('\n'));await sleep(100)}};

 await send('Runtime.enable');await send('Page.enable');

 await send('Page.addScriptToEvaluateOnNewDocument',{source:`window.PortalLivionAccessProvider={getAccessContext:async()=>({name:'Usuário fictício',permissions:['fretes.acessar'],mode:'graph',getAccessToken:async()=>new URL(location.href).searchParams.get('profile')||'owner'})};window.__downloadNames=[];HTMLAnchorElement.prototype.click=function(){window.__downloadNames.push(this.download)};window.__exportBlobs=[];window.__createObjectURL=URL.createObjectURL.bind(URL);URL.createObjectURL=blob=>{if(blob.type==='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')window.__exportBlobs.push(blob);return window.__createObjectURL(blob)};`});

 const screenshot=async name=>{const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});fs.writeFileSync(path.join(output,name+'.png'),Buffer.from(shot.data,'base64'))};



 const click=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').click()');

 const input=async(selector,value,event='input')=>{await evaluate('document.querySelector('+JSON.stringify(selector)+').focus();document.querySelector('+JSON.stringify(selector)+').value='+JSON.stringify(value)+';document.querySelector('+JSON.stringify(selector)+').dispatchEvent(new Event('+JSON.stringify(event)+',{bubbles:true}))')};

 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});await send('Page.navigate',{url:origin+'/?profile=owner'});await until("document.querySelector('#shell:not(.hidden)')");

 await input('#globalCompany','e2','change');assert.match(await evaluate("document.querySelector('.result-count').textContent"),/1 cotação/);await click('[data-view=historico]');assert.match(await evaluate("document.querySelector('.result-count').textContent"),/1 cotação/);assert.equal(await evaluate("document.querySelector('#main').textContent.includes('COMPARE-1')"),false);await click('[data-ws=clear-global]');assert.match(await evaluate("document.querySelector('.result-count').textContent"),/4 cotação/);

 assert.equal(await evaluate("document.querySelector('#workspaceFilters').textContent.includes('Aplicar')"),false);
 await input('#filterCarrier','braspress terrestre','change');assert.match(await evaluate("document.querySelector('.result-count').textContent"),/1 cotação/);assert.match(await evaluate("document.querySelector('.shipment-list').textContent"),/Vencedora: Braspress Terrestre/);
 await input('#filterCarrierSelection','chosen','change');assert.match(await evaluate("document.querySelector('.result-count').textContent"),/1 cotação/);
 await click('#exportWorkspace');await until("window.__downloadNames.some(n=>n.endsWith('.xlsx'))");assert.equal(exports,1);assert.equal(await evaluate("window.__exportBlobs.length"),1);assert.equal(await evaluate("window.__exportBlobs[0].type"),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');assert.equal(await evaluate("window.__exportBlobs[0].arrayBuffer().then(b=>new TextDecoder().decode(b).includes('COMPARE-1'))"),false);assert.equal(await evaluate("window.__exportBlobs[0].arrayBuffer().then(b=>new DataView(b).getUint32(0,true))"),0x04034b50);
 await input('#filterCarrier','transportadora 1','change');assert.match(await evaluate("document.querySelector('.result-count').textContent"),/0 cotação/);
 await input('#filterCarrierSelection','','change');assert.match(await evaluate("document.querySelector('.result-count').textContent"),/1 cotação/);
 await click('#clearWorkspaceFilters');await input('#workspaceSearch','BRASPRESS');await until("document.querySelector('.result-count').textContent.includes('1 cotação')");
 await click('#main [data-action=open]');assert.match(await evaluate("document.querySelector('.freight-summary').textContent"),/Transportadora vencedoraBraspress Terrestre/);await click('[data-action=close-modal]');await click('#clearWorkspaceFilters');
 await input('#filterNote','987');await until("document.querySelector('.result-count').textContent.includes('2 cotação')");assert.equal(await evaluate("document.activeElement.id==='filterNote'"),true);await input('#filterClient','c2','change');assert.match(await evaluate("document.querySelector('.result-count').textContent"),/0 cotação/);await input('#filterClient','','change');

 await click('[data-view=andamento]');assert.match(await evaluate("document.querySelector('.result-count').textContent"),/1 carga/);assert.equal(await evaluate("document.querySelectorAll('.shipment-row').length"),1);await screenshot('grouped-ongoing-desktop');await click('#main [data-action=open]');assert.equal(await evaluate("document.querySelectorAll('#detailCompare .proposal').length"),2);assert.match(await evaluate("document.querySelector('#detailCompare .cargo-summary').textContent"),/Volumes3/);await click('#detailCompare [data-ws=choose][data-id=COM-P2]');await until("document.querySelector('#modalBody .summary-reference')?.textContent==='Cotação COMPARE-2'");assert.equal(db.opcoes_frete.filter(p=>p.solicitacao_id.startsWith('COMPARE-')&&p.escolhida).length,1);assert.equal(db.solicitacoes_cotacao.find(r=>r.id==='COMPARE-2').status,'Cotação escolhida');await click('[data-action=close-modal]');assert.match(await evaluate("document.querySelector('.result-count').textContent"),/0 carga/);

 await click('[data-view=comparacao]');assert.match(await evaluate("document.querySelector('.result-count').textContent"),/0 carga/);await input('#filterDecision','closed','change');assert.match(await evaluate("document.querySelector('.result-count').textContent"),/2 carga/);await input('#filterNote','987');await until("document.querySelector('.result-count').textContent.includes('1 carga')");await click('.shipment-comparison summary');await screenshot('comparison-status-desktop');

 await click('[data-view=documentos]');await input('#filterNote','987');await until("document.querySelectorAll('.document-group').length===1");await click('.document-group summary');assert.equal(await evaluate("document.querySelectorAll('.document-file').length"),4);assert.match(await evaluate("document.querySelector('.document-group summary').textContent"),/4 foto/);await screenshot('documents-by-note-desktop');await input('#filterFrom','2026-12-03','change');assert.equal(await evaluate("document.querySelectorAll('.document-group').length"),0);await click('#clearWorkspaceFilters');

 await click('[data-view=entregas]');assert.equal(await evaluate("document.querySelectorAll('[data-ws=deliver]').length"),1);await click('[data-ws=deliver]');await input('#quickDelivery [name=reason]','Cliente confirmou o recebimento');await evaluate("document.querySelector('#quickDelivery').requestSubmit()");await until("!document.querySelector('#modal[open]')");assert.equal(db.solicitacoes_cotacao.find(r=>r.id==='TESTE-1').status,'Entregue');assert.equal(await evaluate("document.querySelectorAll('[data-ws=deliver]').length"),0);

 await click('[data-view=historico]');await click('#clearWorkspaceFilters');await input('#filterNote','123');await until("document.querySelectorAll('.shipment-row').length===1");await click('#main [data-action=open]');await click('[data-ws=edit-cargo]');await input('#editCargo [name=peso_total]','4');await input('#editCargo [name=quantidade_volumes]','2');await input('#editCargo [name=quantidade_pecas]','8');await evaluate("document.querySelector('#editCargo').requestSubmit()");await until("document.querySelector('#modalBody .cargo-summary')?.textContent.includes('Quantidade de peças8')");assert.equal(db.cargas.find(r=>r.solicitacao_id==='TESTE-1').quantidade_pecas,8);assert.equal(db.cargas.find(r=>r.solicitacao_id==='TESTE-1').indicadores.valor_frete_por_peca,15);await click('[data-action=close-modal]');

 for(const width of [320,390,768,1440]){await send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:width<500});for(const view of ['dashboard','historico','andamento','comparacao','documentos']){await click('[data-view='+view+']');assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,view+' overflow '+width);await screenshot('workspace-'+view+'-'+width)}}

 await click('[data-view=dashboard]');await input('#globalCompany','e1','change');await input('#globalClient','c1','change');await input('#globalLocation','sao paulo / sp','change');await click('[data-view=nova]');assert.equal(await evaluate("document.querySelector('[name=empresa_id]').value"),'e1');assert.equal(await evaluate("document.querySelector('[name=cliente_id]').value"),'c1');await click('[data-step-target="2"]');await until("document.querySelector('[data-step-target=\"2\"]').classList.contains('active')");assert.equal(await evaluate("document.querySelector('[data-step-target=\"2\"]').getAttribute('aria-current')"),'step');await screenshot('wizard-active-step');



 await click('[data-view=dashboard]');await click('[data-ws=clear-global]');await click('[data-view=nova]');

 await input('[name=empresa_id]','e1','change');await click('[data-quote-action=romaneio]');

 const doc=await send('DOM.getDocument'),fileNode=await send('DOM.querySelector',{nodeId:doc.root.nodeId,selector:'#romaneioFile'});await send('DOM.setFileInputFiles',{nodeId:fileNode.nodeId,files:[fixturePath]});await until("document.querySelector('#romaneioRegisterForm')");

 await input('#romaneioRegisterForm [name=companyId]','e1','change');

 await evaluate("window.__realFetch=window.fetch;window.__failImportOnce=true;window.fetch=(...args)=>{if(window.__failImportOnce&&String(args[0]).endsWith('/catalog/romaneio')){window.__failImportOnce=false;return Promise.reject(new TypeError('Failed to fetch'))}return window.__realFetch(...args)}");

 await evaluate("document.querySelector('#romaneioRegisterForm').requestSubmit()");await until("document.querySelector('#romaneioReadStatus').textContent.includes('campos continuam preenchidos')");assert.equal(await evaluate("document.querySelector('#romaneioFile').files.length"),1);

 await evaluate("document.querySelector('#romaneioRegisterForm').requestSubmit()");await until("!document.querySelector('#modal[open]')");assert.ok(Number(await evaluate("document.querySelector('[name=peso]').value"))>0);assert.ok(Number(await evaluate("document.querySelector('[name=volumes]').value"))>0);assert.ok(Number(await evaluate("document.querySelector('[name=pecas]').value"))>0);assert.equal(uploads,1);

 await input('[name=notas]','765432');await input('[name=modalidade]','Terrestre','change');await input('[name=responsavel_frete]','nossa_conta','change');await input('[name=transportadora_id]','t1','change');await input('[name=valor_frete]','180');await input('[name=prazo]','4');await click('[data-quote-action=another-carrier]');assert.equal(await evaluate("document.querySelectorAll('#quoteOffers .proposal').length"),1);assert.equal(await evaluate("document.querySelector('[name=notas]').value"),'765432');assert.equal(await evaluate("document.querySelector('[name=transportadora_id]').value"),'');

 await input('[name=transportadora_id]','disposable','change');await input('[name=valor_frete]','120');await input('[name=prazo]','3');assert.equal(await evaluate("document.querySelectorAll('#quoteOffers .proposal').length"),2);assert.match(await evaluate("document.querySelector('#quoteOffers .recommendation').textContent"),/Descartável/);

 await send('Emulation.setDeviceMetricsOverride',{width:390,height:1000,deviceScaleFactor:1,mobile:true});assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true);await screenshot('multi-proposal-mobile');

 const countBefore=db.solicitacoes_cotacao.length;await evaluate("document.querySelector('#quoteForm').requestSubmit(document.querySelector('[data-intent=submit]'))");await until("document.querySelector('#modal[open] .summary-reference')");assert.equal(db.solicitacoes_cotacao.length,countBefore+1);const newRequest=db.solicitacoes_cotacao.find(r=>r.notas.includes('765432'));assert.equal(db.opcoes_frete.filter(p=>p.solicitacao_id===newRequest.id).length,2);assert.equal(db.cargas.filter(p=>p.solicitacao_id===newRequest.id).length,1);

 await click('[data-tab=propostas]');await click('[data-action=add-proposal]');assert.equal(await evaluate("document.querySelector('#proposalForm').textContent.includes('Exceção')"),false);await input('#proposalForm [name=busca]','Descartável');assert.equal(await evaluate("[...document.querySelector('#proposalForm [name=transportadora_id]').options].filter(o=>!o.hidden).length"),1);

 await send('Page.navigate',{url:origin+'/?profile=operator'});await until("document.querySelector('#shell:not(.hidden)')");await click('[data-view=andamento]');await input('#filterNote','765432');await until("document.querySelectorAll('.shipment-row').length===1");assert.equal(await evaluate("document.querySelectorAll('#main [data-action=delete-record]').length"),1);await click('#main [data-action=delete-record]');await until("document.querySelector('.result-count')?.textContent.includes('0 carga')");assert.equal(db.solicitacoes_cotacao.some(r=>r.id===newRequest.id),false);assert.equal(await evaluate("!!document.querySelector('#modal[open]')"),false);

 await send('Page.navigate',{url:origin+'/?profile=readonly'});await until("document.querySelector('#shell:not(.hidden)')");await click('[data-view=comparacao]');await input('#filterDecision','','change');assert.equal(await evaluate("document.querySelectorAll('[data-ws=choose]').length"),0);assert.equal(await evaluate("document.querySelector('#main').textContent.includes('R$')"),false);await click('[data-view=entregas]');assert.equal(await evaluate("document.querySelectorAll('[data-ws=deliver]').length"),0);

 assert.equal(errors.length,0,errors.join('\n'));fs.writeFileSync(path.join(output,'workspace-result.json'),JSON.stringify({ok:true,widths:[320,390,768,1440],saves,errors,productionWrites:0},null,2));console.log('Workspace browser checks passed: global/live filters, grouped proposals/documents, real handler choice and delivery, cargo edit, mobile layouts, wizard highlight and readonly profile. All writes fictional.');

}finally{fs.writeFileSync(path.join(output,'chrome-stderr.txt'),logs);socket?.close();chrome.kill();server.close()}

