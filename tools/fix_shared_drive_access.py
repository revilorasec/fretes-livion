from pathlib import Path
import json

repo = Path('js/repository.js')
config = Path('config.local.json')
index = Path('index.html')

text = repo.read_text(encoding='utf-8')
old = "async resolve(){const fp=this.cfg.graph.folder.replace(/\\\\/g,'/').replace(/^\\/+|\\/+$/g,'');let hit;try{hit=await this.json(`/me/drive/root:/${this.enc(fp)}?$select=id,name,folder,remoteItem,parentReference`)}catch(e){if(e.status!==404)throw e}if(!hit){const j=await this.json('/me/drive/root/children?$select=id,name,folder,remoteItem,parentReference&$top=999');hit=j.value.find(x=>x.name===fp.split('/').at(-1))}if(!hit)throw Error('Pasta do app não encontrada. Adicione o atalho a Meus arquivos.');this.folder=hit.remoteItem?{driveId:hit.remoteItem.parentReference.driveId,id:hit.remoteItem.id}:{driveId:hit.parentReference.driveId,id:hit.id}}"
new = "async resolve(){const fp=this.cfg.graph.folder.replace(/\\\\/g,'/').replace(/^\\/+|\\/+$/g,''),configuredDrive=String(this.cfg.graph.driveId||'').trim();let hit;if(configuredDrive){try{hit=await this.json(`/drives/${encodeURIComponent(configuredDrive)}/root:/${this.enc(fp)}?$select=id,name,folder,parentReference`,undefined,'localizar a pasta corporativa da Transportadora')}catch(e){if(e.status===403)throw Error('Seu usuário não tem acesso à pasta corporativa da Transportadora. Solicite acesso ao administrador.');if(e.status!==404)throw e}if(hit)this.folder={driveId:configuredDrive,id:hit.id}}if(!this.folder){try{hit=await this.json(`/me/drive/root:/${this.enc(fp)}?$select=id,name,folder,remoteItem,parentReference`)}catch(e){if(e.status!==404)throw e}if(!hit){const j=await this.json('/me/drive/root/children?$select=id,name,folder,remoteItem,parentReference&$top=999');hit=j.value.find(x=>x.name===fp.split('/').at(-1))}if(hit)this.folder=hit.remoteItem?{driveId:hit.remoteItem.parentReference.driveId,id:hit.remoteItem.id}:{driveId:hit.parentReference.driveId,id:hit.id}}if(!this.folder)throw Error('Pasta corporativa da Transportadora não encontrada ou sem acesso para este usuário.')}"
if old not in text:
    raise SystemExit('Trecho resolve() esperado nao encontrado')
repo.write_text(text.replace(old,new,1), encoding='utf-8')

cfg = json.loads(config.read_text(encoding='utf-8'))
cfg.setdefault('graph', {})['driveId'] = 'b!VXQ56DCbpUqLpZcv20CLTu54zOQjrzhLps9TgGfWTtg3fKs9Eh_FSZl0TAmERhaR'
config.write_text(json.dumps(cfg, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

html = index.read_text(encoding='utf-8')
html = html.replace("js/app.js?v=1.3.5", "js/app.js?v=1.3.6")
index.write_text(html, encoding='utf-8')

# app.js imports repository.js with its own cache version.
app = Path('js/app.js')
a = app.read_text(encoding='utf-8')
a = a.replace("./repository.js?v=1.3.5", "./repository.js?v=1.3.6")
app.write_text(a, encoding='utf-8')
print('shared drive access patched')
