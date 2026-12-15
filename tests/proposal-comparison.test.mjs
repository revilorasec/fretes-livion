import test from 'node:test';import assert from 'node:assert/strict';
import{comparisonGroups,comparisonKey,comparisonSearch,dateInputType}from'../js/proposal-comparison.mjs';
const request=(id,extra={})=>({id,empresa_id:'e',cliente_id:'c',cliente_original:'Cliente fictício',uf_destino:'SP',cidade_destino:'São Paulo',destino_original:'Rua Alfa, 10',notas:['12','13'],data_solicitacao:'2026-12-01',...extra});
test('related proposals retain original ownership, selection and attachments; grouping is read-only',()=>{
 const db={solicitacoes_cotacao:[request('a'),request('b',{notas:['13','12']})],opcoes_frete:[{id:'p1',solicitacao_id:'a',valor:100,escolhida:true,transportadora_original:'Transportadora Alfa'},{id:'p2',solicitacao_id:'b',valor:200,escolhida:false}],anexos:[{id:'f',solicitacao_id:'a'}]};const before=JSON.stringify(db),groups=comparisonGroups(db);assert.equal(groups.length,1);assert.equal(groups[0].offers.length,2);assert.equal(groups[0].requests.length,2);assert.equal(comparisonSearch(groups[0],'alfa'),true);assert.equal(comparisonSearch(groups[0],'sao paulo'),true);assert.equal(JSON.stringify(db),before);
});
test('same note is not enough to relate companies, clients, years or different destinations',()=>{
 const base=request('a'),changes=[{empresa_id:'other'},{cliente_id:'other'},{data_solicitacao:'2025-12-01'},{uf_destino:'RJ'},{cidade_destino:'Campinas'},{destino_original:'Rua Beta'},{notas:['12']},{destino_original:null},{data_solicitacao:null}];
 for(const change of changes){const db={solicitacoes_cotacao:[base,request('b',change)],opcoes_frete:[{id:'p1',solicitacao_id:'a'},{id:'p2',solicitacao_id:'b'}]};assert.equal(comparisonGroups(db).length,0,JSON.stringify(change))}
 assert.equal(comparisonKey(request('x',{destino_original:''})),null);
});
test('existing multi-proposal request works with incomplete legacy details and only scoped records are included',()=>{
 const db={solicitacoes_cotacao:[{id:'a'}],opcoes_frete:[{id:'1',solicitacao_id:'a'},{id:'2',solicitacao_id:'a'},{id:'foreign',solicitacao_id:'hidden'}]};assert.equal(comparisonGroups(db)[0].offers.length,2);
});
test('date-only legacy fields use date input; actual timestamps retain date and time',()=>{assert.equal(dateInputType('2026-12-10'),'date');assert.equal(dateInputType('2026-12-10T13:45'),'datetime-local');assert.equal(dateInputType(null),'datetime-local')});
