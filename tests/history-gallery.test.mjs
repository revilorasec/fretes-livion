import test from 'node:test';
import assert from 'node:assert/strict';
import {sortHistory,photoGroups} from '../js/history-gallery.mjs';
test('history sorts valid dates, keeps missing or invalid dates last and does not mutate input',()=>{
 const items=[{id:'old',data_solicitacao:'2020-01-01'},{id:'missing'},{id:'new',data_solicitacao:'2026-12-09'},{id:'invalid',data_solicitacao:'2026-02-30'}];
 assert.deepEqual(sortHistory(items).map(x=>x.id),['new','old','invalid','missing']);
 assert.deepEqual(sortHistory(items,'oldest').map(x=>x.id),['old','new','invalid','missing']);
 assert.equal(items[0].id,'old');
});
test('note order is numeric and stable; photo markup separates inferred links and escapes filenames',()=>{
 assert.deepEqual(sortHistory([{id:'a',notas:['10']},{id:'b',notas:['2']}],'note').map(x=>x.id),['b','a']);
 const html=photoGroups([{id:'x',nome_original:'<img onerror=bad>',localizado:true,caminho_vinculado:'p'},{id:'y',nome_original:'old.jpg',vinculo_inferido:'ID',localizado:true,caminho_vinculado:'p2'}]);
 assert.ok(html.includes('&lt;img onerror=bad&gt;'));assert.ok(html.includes('recovered-photos'));assert.equal((html.match(/data-photo-id=/g)||[]).length,2);assert.ok(!html.includes('src="p'));
});
