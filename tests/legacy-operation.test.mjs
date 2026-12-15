import test from 'node:test';import assert from 'node:assert/strict';
import{operationalCounts,pendingCollectionIds,isOperationalRequest}from'../js/quote-v130.js';
import{metricRequestIds}from'../js/freight-overview.mjs';
test('imported operation is visible, closed quotes are not open and known delivery does not require an invented date',()=>{
 const request=(id,status)=>({id,status,criado_por:'Importação Excel'});
 const db={solicitacoes_cotacao:[request('pending','Cotação escolhida'),request('done','Entregue'),request('lost','Não fechado'),request('quote','Aguardando cotações')],opcoes_frete:[{id:'p',solicitacao_id:'pending',escolhida:true,status:'Fechada'}],coletas:[{solicitacao_id:'pending',status:'aguardando_solicitacao'}],entregas:[{solicitacao_id:'done',status:'entregue',data_entrega_real:null}]};
 const before=JSON.stringify(db),c=operationalCounts(db,'2026-12-15');assert.equal(c.open,2);assert.equal(c.collect,1);assert.equal(c.quote,1);assert.equal(c.done,1);assert.deepEqual([...pendingCollectionIds(db)],['pending']);assert.deepEqual([...metricRequestIds(db,'done')],['done']);assert.deepEqual([...metricRequestIds(db,'open')],['pending','quote']);assert.equal(JSON.stringify(db),before);
 assert.equal(isOperationalRequest({...db.solicitacoes_cotacao[0],ambiente_teste:true}),false);assert.equal(isOperationalRequest({...db.solicitacoes_cotacao[0],fluxo_operacional:{ativo:false}}),false);
});
