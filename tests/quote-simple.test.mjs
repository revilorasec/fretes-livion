import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createQuoteBatch} from '../js/quote-v130.js';
import {rankProposals} from '../js/proposal-ranking.mjs';
import {createHandler} from '../api/handler.mjs';
import {deleteRecord} from '../api/policy.mjs';
import {ApiRepository} from '../js/repository.js';
import {romaneioFixture} from './romaneio-fixture.mjs';
const src=fs.readFileSync(new URL('./security.test.mjs',import.meta.url),'utf8');
const {fixture,context}=Function(src.slice(src.indexOf('export const fixture='),src.indexOf('function harness(')).replaceAll('export const ','const ')+';return {fixture,context}')();
const fields={cnpj:'11222333000181',client:'Cliente fictício',uf:'SP',city:'São Paulo',address:'Rua fictícia 10',noteValue:800,weight:2.5,volumes:1,pieces:4,cargoObservations:'Agendar antes.'};
const values={intent:'submit',companyId:'e1',clientId:'c1',addressId:'a1',weight:10,volumes:2,pieces:8,noteValue:500,notes:'987',modality:'Terrestre',freightPayer:'nossa_conta'};
const makeId=()=>{let serial=0;return prefix=>prefix+'-'+ ++serial};
test('multiple carrier offers share exactly one request and cargo; original DB stays untouched',()=>{
 const db=fixture();db.transportadoras.push({id:'t2',nome_exibicao:'Outra transportadora',ativo:true});const before=JSON.stringify(db);
 const result=createQuoteBatch(db,values,[{carrierId:'t1',freight:150,deadline:4,proposalStatus:'Cotação recebida'},{carrierId:'t2',freight:100,deadline:5,proposalStatus:'Cotação recebida'}],context(),makeId());
 assert.equal(result.proposals.length,2);assert.equal(new Set(result.proposals.map(p=>p.solicitacao_id)).size,1);assert.ok(result.proposals.every(p=>p.solicitacao_id===result.request.id));assert.equal(result.cargo.quantidade_pecas,8);assert.equal(result.request.status,'Cotações recebidas');assert.equal(JSON.stringify(db),before);
});
test('load can be saved before any carrier responds, without inventing a proposal',()=>{const result=createQuoteBatch(fixture(),values,[],context(),makeId());assert.equal(result.proposals.length,0);assert.equal(result.request.status,'Aguardando cotações')});
test('a selected offer controls delivery state and freight per piece; two choices are rejected',()=>{
 const offers=[{carrierId:'t1',freight:160,proposalStatus:'Cotação recebida'},{carrierId:'t1',freight:80,proposalStatus:'Fechada'}],result=createQuoteBatch(fixture(),values,offers,context(),makeId());assert.equal(result.proposals.filter(p=>p.escolhida).length,1);assert.equal(result.request.status,'Cotação escolhida');assert.equal(result.cargo.indicadores.valor_frete_por_peca,10);assert.throws(()=>createQuoteBatch(fixture(),values,offers.map(p=>({...p,proposalStatus:'Fechada'})),context(),makeId()));
});
test('recommendations handle ties, missing price, canceled offers and different deadline units',()=>{
 const offers=[{freight:'100,00',deadline:3,deadlineType:'uteis'},{freight:100,deadline:4,deadlineType:'corridos'},{freight:50,deadline:1,proposalStatus:'Cancelada'},{freight:'',deadline:''}];const r=rankProposals(offers);assert.equal(r.cheapest.length,2);assert.equal(r.lowest,100);assert.equal(r.fastest.length,2);assert.equal(r.comparableDeadlines,false);
});
function harness(ctx=context(),db=fixture()){const events=[];let data=structuredClone(db),etag='v1',saves=0;const handler=createHandler({authenticate:async()=>ctx,repository:()=>({load:async()=>({data,etag}),save:async(next)=>{data=next;saves++;etag='v'+(saves+1);events.push('SAVE');return etag},upload:async()=>events.push('UPLOAD'),remove:async()=>events.push('REMOVE')}),audit:async(_,action)=>events.push(action)});return{events,call:async(path,body)=>handler(new Request('https://test/freight-api'+path,{method:'POST',headers:{origin:'https://revilorasec.github.io','content-type':'application/json'},body:JSON.stringify(body)})),get data(){return data},get saves(){return saves}}}
test('any scoped user with deletion permission can delete an ongoing quote without reason or typed confirmation',async()=>{
 const h=harness();const r=await h.call('/delete',{id:'TESTE-1',etag:'v1',confirmed:true});assert.equal(r.status,200);assert.equal(h.data.solicitacoes_cotacao.length,1);assert.equal(h.events[0],'FREIGHT_DELETE_INTENT');assert.equal(h.events[1],'SAVE');assert.ok(h.data.historico_alteracoes.some(x=>x.id==='h1'));
});
test('direct delete refuses read-only, forged identity, terminal records, other companies, missing intent and stale version',async()=>{
 for(const [ctx,id,body,expected]of[[context({actions:[]}), 'TESTE-1',{confirmed:true},403],[context(),'TESTE-2',{confirmed:true},404],[context(),'TESTE-1',{},400],[context(),'TESTE-1',{confirmed:true,etag:'old'},412]]){const h=harness(ctx);assert.equal((await h.call('/delete',{id,etag:'v1',...body})).status,expected);assert.equal(h.saves,0)}
 const db=fixture();db.solicitacoes_cotacao[0].status='Entregue';const h=harness(context(),db);assert.equal((await h.call('/delete',{id:'TESTE-1',etag:'v1',confirmed:true,email:'cesar.oliver@livionsolutions.com.br'})).status,403);assert.equal(h.saves,0);
});
test('ongoing deletion retains payment and external-integrity blocks',()=>{for(const change of[db=>db.cargas[0].pagamento={status:'concluido'},db=>db.external=[{request:'TESTE-1'}]]){const db=fixture();change(db);assert.throws(()=>deleteRecord(db,context(),'TESTE-1'),/bloqueada/)}});
test('Excel registration accepts JSON transport, preserves original file, counts and rules',async()=>{
 const h=harness();const r=await h.call('/catalog/romaneio',{data:{companyId:'e1',fields,etag:'v1'},file:{name:'Romaneio fictício.xlsx',base64:romaneioFixture().toString('base64')}});assert.equal(r.status,200,await r.clone().text());const payload=await r.json();assert.equal(payload.fields.pieces,4);assert.equal(payload.fields.volumes,1);assert.equal(payload.fields.cargoObservations,'Agendar antes.');assert.equal(h.data.anexos.at(-1).tipo,'romaneio_cadastro');assert.equal(h.events.filter(x=>x==='UPLOAD').length,1);assert.ok(h.events.indexOf('FREIGHT_ROMANEIO_REGISTER_INTENT')<h.events.indexOf('UPLOAD'));
});
test('Excel JSON validation rejects invalid bytes and unauthorized user with no writes',async()=>{for(const ctx of[context(),context({actions:[]})]){const h=harness(ctx);const r=await h.call('/catalog/romaneio',{data:{companyId:'e1',fields,etag:'v1'},file:{name:'fake.xlsx',base64:'not-an-excel'}});assert.ok(r.status>=400);assert.equal(h.saves,0)}});
test('network errors give a useful message and never automatically repeat POST',async()=>{
 const previous=globalThis.fetch;let calls=0;globalThis.fetch=async()=>{calls++;throw new TypeError('Failed to fetch')};try{const repo=new ApiRepository({api:{url:'https://api.test'}},{getAccessToken:async()=>'fictional-token'});await assert.rejects(repo.req('/catalog/romaneio',{method:'POST',body:'fictional'}),/campos continuam preenchidos/);assert.equal(calls,1)}finally{globalThis.fetch=previous}
});
