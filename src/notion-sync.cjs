const fs=require('node:fs'),fsp=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const {htmlBlocks,rich,block}=require('./notion-content.cjs');
const VERSION='2026-03-11';
const hash=value=>crypto.createHash('sha256').update(typeof value==='string'?value:JSON.stringify(value)).digest('hex');
const {isCaptureName,MIME:CAPTURE_MIME}=require('./storage.cjs');
const lessonHash=c=>hash({title:c.title,number:c.number,date:c.date,html:c.html,images:c.images,files:c.files});
const isGone=e=>e?.status===404||(e?.status===400&&/archiv|trash/i.test(String(e?.data?.message||e?.message||'')));
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function parsePageId(value){const match=String(value||'').split('?')[0].match(/[a-f0-9]{8}-?[a-f0-9]{4}-?[a-f0-9]{4}-?[a-f0-9]{4}-?[a-f0-9]{12}/i);if(!match)throw Error('Pegá el enlace de una página de Notion válida.');const id=match[0].replaceAll('-','');return `${id.slice(0,8)}-${id.slice(8,12)}-${id.slice(12,16)}-${id.slice(16,20)}-${id.slice(20)}`.toLowerCase();}
class NotionSync {
 constructor({dir,readBooks,writeBooks,onRemoved,encrypt,decrypt,fetchImpl=globalThis.fetch,wait=delay,requestGap=350,debounceMs=15000,maxWaitMs=60000}){
  Object.assign(this,{dir,readBooks,writeBooks,onRemoved,encrypt,decrypt,fetch:fetchImpl,wait,requestGap,debounceMs,maxWaitMs});
  this.file=path.join(dir,'notion-sync.json');this.state={config:{automatic:true},scopes:{}};this.busy=false;this.timer=null;this.firstDirty=0;this.nextRequest=0;this.retryAt=0;
  try{this.state=JSON.parse(fs.readFileSync(this.file,'utf8'));}catch(e){if(e.code!=='ENOENT')this.storageError='No se pudo leer la configuración de Notion. Se conservó el archivo para recuperarlo.';}
 }
 persist(){if(this.storageError)throw Error(this.storageError);fs.writeFileSync(this.file+'.tmp',JSON.stringify(this.state));fs.renameSync(this.file+'.tmp',this.file);}
 scope(){const id=this.state.config.parentId;return this.state.scopes[id]||(this.state.scopes[id]={books:{},classes:{},uploads:{}});}
 status(){
  const config=this.state.config;let pending=0,warnings=[];
  if(config.parentId){const scope=this.scope(),deleting=this.deletingKeys();for(const b of this.readBooks()){if(deleting.has(b.id+':')){warnings.push('El cuaderno «'+b.name+'» quedó a medio borrar: se termina de borrar en la próxima sincronización.');continue;}if(scope.books[b.id]?.title!==b.name)pending++;for(const c of b.classes){if(c.notionLocalOnly)continue;if(deleting.has(b.id+':'+c.id)){warnings.push('La clase «'+(c.title||'Clase')+'» quedó a medio borrar: se termina de borrar en la próxima sincronización.');continue;}const r=scope.classes[c.id];if(!r || r.hash!==lessonHash(c)||r.pending)pending++;if(r?.warnings)warnings.push(...r.warnings);}}}
  warnings.push(...(this.state.notices||[]).filter(n=>Date.now()-n.at<864e5).map(n=>n.text));
  return {configured:!!config.encryptedToken,parentId:config.parentId||'',destinationUrl:config.parentId?'https://www.notion.so/'+config.parentId.replaceAll('-',''):'',automatic:config.automatic!==false,workspace:config.workspace||'',busy:this.busy,pulling:!!this.pulling,pending,lastPull:this.state.lastPull||null,lastSuccess:this.state.lastSuccess||null,error:this.storageError||this.state.error||'',warnings:[...new Set(warnings)],retryAt:this.retryAt};
 }
 token(){return this.decrypt(Buffer.from(this.state.config.encryptedToken,'base64'));}
 async request(method,route,body,token=this.token()){
  const form=body instanceof FormData;
  for(let attempt=0;attempt<4;attempt++){
   await this.wait(Math.max(0,this.nextRequest-Date.now()));this.nextRequest=Date.now()+this.requestGap;
   let response;
   try{response=await this.fetch('https://api.notion.com/v1'+route,{method,headers:{Authorization:'Bearer '+token,'Notion-Version':VERSION,...(!form&&body?{'Content-Type':'application/json'}:{})},body:body?(form?body:JSON.stringify(body)):undefined,signal:AbortSignal.timeout(45000)});}catch{const error=Error('Sin conexión con Notion. Tus cambios siguen guardados en esta PC.');error.retryable=true;throw error;}
   const data=await response.json().catch(()=>({}));
   if(response.ok)return data;
   const retryable=[429,529].includes(response.status)&&data.additional_data?.rate_limit_reason!=='public_api_request_blocked';
   if(retryable && attempt<3){const seconds=Number(response.headers.get('retry-after'));const waitMs=Math.max(Number.isFinite(seconds)?seconds*1000:0,1000*2**attempt);this.retryAt=Date.now()+waitMs;await this.wait(waitMs);continue;}
   const friendly=response.status===401?'La clave de Notion venció o no es válida. Actualizala en Conectar Notion.':response.status===403?'Notion no permite esta operación. Revisá los permisos de la conexión o los límites del espacio.':response.status===404?'No se encuentra una página de Notion. Revisá el destino, sus permisos y que no esté en la papelera.':data.message||'Notion no pudo completar la operación.';
   const error=Error(String(friendly).replaceAll(token,'[clave oculta]'));error.status=response.status;error.retryable=retryable||response.status>=500;error.data=data;throw error;
  }
 }
 async children(id,token){let result=[],cursor;do{const page=await this.request('GET',`/blocks/${id}/children?page_size=100${cursor?'&start_cursor='+encodeURIComponent(cursor):''}`,undefined,token);result.push(...page.results);cursor=page.has_more?page.next_cursor:null;}while(cursor);return result;}
 async configure({token,parent,automatic=true}){
  if(this.busy||this.configuring)throw Error('Esperá a que termine la sincronización antes de cambiar la conexión.');
  if(this.storageError)throw Error(this.storageError);
  const parentId=parsePageId(parent),key=String(token||'').trim()||(this.state.config.encryptedToken?this.token():'');
  if(!key)throw Error('Ingresá tu token de Notion en este campo.');
  this.configuring=true;
  try {
  const user=await this.request('GET','/users/me',undefined,key);
  const page=await this.request('GET','/pages/'+parentId,undefined,key);
  if(page.in_trash||page.archived)throw Error('La página de destino está en la papelera.');
  const sealed=this.encrypt(key).toString('base64');
  this.state.config={encryptedToken:sealed,parentId,automatic:!!automatic,workspace:user.bot?.workspace_name||user.name||'Notion',maxFileSize:user.bot?.workspace_limits?.max_file_upload_size_in_bytes||5*1024*1024};
  this.state.error='';this.state.fatal=false;this.persist();clearTimeout(this.timer);this.timer=null;
  if(automatic)this.schedule(1000);return this.status();
  }finally{this.configuring=false;}
 }
 setAutomatic(value){this.state.config.automatic=!!value;this.persist();clearTimeout(this.timer);this.timer=null;if(value)this.schedule(1000);return this.status();}
 disconnect(){if(this.busy||this.configuring)throw Error('Esperá a que termine la sincronización.');clearTimeout(this.timer);this.timer=null;delete this.state.config.encryptedToken;this.state.error='';this.persist();return this.status();}
 onSaved(){if(!this.firstDirty)this.firstDirty=Date.now();this.schedule();}
 start(){if(this.state.config.encryptedToken&&this.state.config.automatic!==false)this.schedule(3000);}
 schedule(ms){
  if(this.storageError||!this.state.config.encryptedToken||this.state.config.automatic===false||this.state.fatal)return;
  clearTimeout(this.timer);
  const waitMs=ms??Math.min(this.debounceMs,Math.max(0,this.maxWaitMs-(Date.now()-(this.firstDirty||Date.now()))));
  this.timer=setTimeout(()=>{this.timer=null;this.run().catch(()=>{});},Math.max(waitMs,this.retryAt-Date.now()));this.timer.unref?.();
 }
 async ensurePage(records,key,parent,title){
  let record=records[key];
  if(!record){record=records[key]={creationTitle:'Anotador · '+crypto.randomUUID()};this.persist();}
  if(!record.id){
   const children=await this.children(parent);
   const existing=children.find(c=>c.type==='child_page'&&c.child_page.title===record.creationTitle);
   if(existing)record.id=existing.id;
   else {
    try{const created=await this.request('POST','/pages',{parent:{type:'page_id',page_id:parent},properties:{title:{type:'title',title:rich(record.creationTitle)}},notifications:{mode:'silent'}});record.id=created.id;}
    catch(e){if(e.data?.additional_data?.committed_resource_id)record.id=e.data.additional_data.committed_resource_id;else throw e;}
   }
   this.persist();
  }
  if(record.title!==title){await this.request('PATCH','/pages/'+record.id,{properties:{title:{type:'title',title:rich(String(title).slice(0,1900))}},notifications:{mode:'silent'}});record.title=title;this.persist();}
  return record;
 }
 async archive(id){try{await this.request('DELETE','/blocks/'+id);}catch(e){if(e.status!==404)throw e;}}
 async getPending(record,digest){
  if(record.pending && record.pending.hash!==digest){
   const abandoned=record.pending.id||(await this.children(record.id)).find(b=>b.type==='toggle'&&b.toggle.rich_text.map(r=>r.plain_text??r.text?.content??'').join('')===record.pending.title)?.id;
   if(abandoned)await this.archive(abandoned);delete record.pending;this.persist();
  }
  if(!record.pending){record.pending={hash:digest,title:'Actualizando apuntes · '+crypto.randomUUID()};this.persist();}
  const pending=record.pending;
  if(!pending.id){
   const children=await this.children(record.id);
   pending.id=children.find(b=>b.type==='toggle'&&b.toggle.rich_text.map(r=>r.plain_text??r.text?.content??'').join('')===pending.title)?.id;
   if(!pending.id){const created=await this.request('PATCH',`/blocks/${record.id}/children`,{children:[block('toggle',pending.title)]});pending.id=created.results[0].id;}
   this.persist();
  }
  return pending;
 }
 async upload({buffer,filePath,name,mime},scope){
  const size=buffer?buffer.length:(await fsp.stat(filePath)).size;
  if(size>this.state.config.maxFileSize){const e=Error(`${name}: supera el límite de archivos de tu espacio de Notion.`);e.fileWarning=true;throw e;}
  const sha=crypto.createHash('sha256');if(buffer)sha.update(buffer);else for await(const chunk of fs.createReadStream(filePath))sha.update(chunk);
  const key=sha.digest('hex')+':'+mime;
  const existing=scope.uploads[key];if(existing&&(existing.attached||Date.now()-existing.createdAt<45*60000))return {id:existing.id,key};
  const partSize=10*1024*1024,multi=size>20*1024*1024;
  const created=await this.request('POST','/file_uploads',{mode:multi?'multi_part':'single_part',filename:name.slice(0,180),content_type:mime,...(multi?{number_of_parts:Math.ceil(size/partSize)}:{})});
  const handle=filePath?await fsp.open(filePath,'r'):null;
  try{
   const total=multi?Math.ceil(size/partSize):1;
   for(let i=0;i<total;i++){
    const start=multi?i*partSize:0,length=multi?Math.min(partSize,size-start):size;
    let data=buffer?.subarray(start,start+length);
    if(!data){data=Buffer.alloc(length);let read=0;while(read<length){const result=await handle.read(data,read,length-read,start+read);if(!result.bytesRead)throw Error('El archivo cambió durante la lectura.');read+=result.bytesRead;}}
    const form=new FormData();form.append('file',new Blob([data],{type:mime}),name.slice(0,180));if(multi)form.append('part_number',String(i+1));
    await this.request('POST',`/file_uploads/${created.id}/send`,form);
   }
   if(multi)await this.request('POST',`/file_uploads/${created.id}/complete`,{});
  }finally{await handle?.close();}
  scope.uploads[key]={id:created.id,createdAt:Date.now(),attached:false};this.persist();return {id:created.id,key};
 }
 async content(item,scope){
  const blocks=[block('paragraph',`Clase ${item.number||''} · ${item.date||''}`),...htmlBlocks(item.html)];const warnings=[],uploads=[];
  if(blocks.length===1)blocks.push(block('paragraph','Esta clase todavía no tiene apuntes.'));
  const media=[];
  const imported=[...require('linkedom').parseHTML('<html><body>'+String(item.html||'')+'</body></html>').document.querySelectorAll('.docx-import img,.notion-import img')].map((im,i)=>({id:'word-'+i,src:im.getAttribute('src'),x:0,y:i}));
  for(const im of [...(item.images||[]),...imported].sort((a,b)=>a.y-b.y||a.x-b.x)){
   if(im.file!==undefined){if(!isCaptureName(im.file)){warnings.push('Una captura tiene un identificador inválido.');continue;}const ext=path.extname(im.file);media.push({filePath:path.join(this.dir,'captures',im.file),name:'Captura-'+im.id+ext,mime:CAPTURE_MIME[ext],type:'image'});continue;}
   const match=String(im.src).match(/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([a-zA-Z0-9+/=\r\n]+)$/);
   if(!match){warnings.push('Una captura tiene un formato que no se pudo subir.');continue;}
   media.push({buffer:Buffer.from(match[2],'base64'),name:'Captura-'+im.id+'.'+match[1].split('/')[1],mime:match[1],type:'image'});
  }
  const mime={'.docx':'application/vnd.openxmlformats-officedocument.wordprocessingml.document','.pdf':'application/pdf','.ppt':'application/vnd.ms-powerpoint','.pptx':'application/vnd.openxmlformats-officedocument.presentationml.presentation'};
  for(const f of item.files||[]){if(typeof f.id!=='string'||path.basename(f.id)!==f.id){warnings.push('Un adjunto tiene un identificador inválido.');continue;}media.push({filePath:path.join(this.dir,'attachments',f.id),name:f.name,mime:mime[path.extname(f.id).toLowerCase()]||'application/octet-stream',type:path.extname(f.id).toLowerCase()==='.pdf'?'pdf':'file'});}
  if(media.length)blocks.push(block('heading_2','Capturas y material de clase'));
  for(const file of media){
   try{const uploaded=await this.upload(file,scope);uploads.push(uploaded.key);blocks.push({object:'block',type:file.type,[file.type]:{type:'file_upload',file_upload:{id:uploaded.id},caption:rich(file.name.slice(0,1000))}});}
   catch(e){if(e.fileWarning||e.code==='ENOENT'){const warning=e.fileWarning?e.message:file.name+': no se encontró el archivo en esta PC.';warnings.push(warning);blocks.push(block('paragraph',warning));}else throw e;}
  }
  return {blocks,warnings,uploads};
 }
 async syncClass(record,item,scope){
  const digest=lessonHash(item),pending=await this.getPending(record,digest);
  if(!pending.complete){
   const {blocks,warnings,uploads}=await this.content(item,scope);
   const existing=await this.children(pending.id);let offset=existing.length;
   if(offset>blocks.length)throw Error('La copia temporal de Notion cambió. Reintentá después de revisar esa página.');
   while(offset<blocks.length){
    let batch=[],bytes=0;while(offset+batch.length<blocks.length&&batch.length<80){const next=blocks[offset+batch.length],size=Buffer.byteLength(JSON.stringify(next));if(batch.length&&bytes+size>350000)break;batch.push(next);bytes+=size;}
    await this.request('PATCH',`/blocks/${pending.id}/children`,{children:batch});offset+=batch.length;
   }
   for(const key of uploads)scope.uploads[key].attached=true;
   pending.complete=true;pending.warnings=warnings;this.persist();
  }
  await this.request('PATCH','/blocks/'+pending.id,{toggle:{rich_text:rich('Apuntes sincronizados desde Anotador')}});
  if(record.containerId && record.containerId!==pending.id)await this.archive(record.containerId);
  record.remoteDigest=null;record.pulled=false;record.containerId=pending.id;record.hash=digest;record.warnings=pending.warnings||[];delete record.pending;this.persist();
 }
 async run({force=false}={}){
  if(this.busy||this.configuring)return this.status();
  if(!this.state.config.encryptedToken)throw Error('Primero conectá Notion.');
  clearTimeout(this.timer);this.timer=null;this.busy=true;this.firstDirty=0;this.retryAt=0;this.state.error='';this.state.fatal=false;
  try{
   this.restoreImportedMappings();await this.retryDeletions();await this.removeTrashed();await require('./notion-dictionary.cjs').syncDictionary(this);
   const books=JSON.parse(JSON.stringify(this.readBooks())),scope=this.scope(),deleting=this.deletingKeys();
   for(const b of books){
    if(deleting.has(b.id+':'))continue;
    await this.retryIfGone(()=>this.pushBook(b,scope,force,deleting),()=>this.heal(b,scope));
   }
   this.state.lastSuccess=new Date().toISOString();this.state.failures=0;this.state.error='';this.persist();
  }catch(e){
   this.state.error=e.message;this.state.failures=(this.state.failures||0)+1;this.state.fatal=!e.retryable;this.persist();
   if(e.retryable){const ms=Math.min(300000,30000*2**Math.min(4,this.state.failures-1));this.retryAt=Date.now()+ms;this.schedule(ms);}
  }finally{this.busy=false;}
  const status=this.status();if(!status.error)this.schedule(status.pending?1000:60000);return status;
 }
 async pushBook(b,scope,force,deleting){
  if(this.state.tombstones?.[b.id])return;
  if(force)await this.revive(scope.books,b.id,b);
  const notebook=await this.ensurePage(scope.books,b.id,this.state.config.parentId,b.name);
  for(const item of [...b.classes].filter(c=>!c.notionLocalOnly&&!deleting.has(b.id+':'+c.id)).sort((a,b)=>String(a.date).localeCompare(String(b.date))||(a.number||0)-(b.number||0))){
   await this.retryIfGone(async()=>{
    if(this.state.tombstones?.[b.id]||this.state.tombstones?.[item.id])return;
    if(force)await this.revive(scope.classes,item.id);
    const title=`${item.date||''} · Clase ${item.number||''}${item.title && item.title!=='Clase '+item.number?' · '+item.title:''}`;
    const record=await this.ensurePage(scope.classes,item.id,notebook.id,title);
    if(record.pullIncomplete)return;
    if(record.hash!==lessonHash(item)||record.pending||(force&&!record.pulled))await this.syncClass(record,item,scope);
   },async()=>{await this.heal(b,scope);await this.revive(scope.classes,item.id);});
  }
 }
 // An edit failed because a page is in Notion's trash or no longer exists: apply deletions made from
 // another PC or from Notion, recreate what Notion deleted for good, and try once more.
 async retryIfGone(task,heal){try{return await task();}catch(e){if(!isGone(e))throw e;await heal();return task();}}
 async heal(b,scope){await this.removeTrashed();if(!this.state.tombstones?.[b.id])await this.revive(scope.books,b.id,b);}
 async remotePage(id){try{const page=await this.request('GET','/pages/'+id);return page.in_trash||page.archived?'trash':'ok';}catch(e){if(e.status===404)return 'missing';throw e;}}
 // Only for pages Notion deleted for good (not in the trash): the copy here is recreated in Notion.
 async revive(records,key,book){
  const record=records[key];if(!record?.id||await this.remotePage(record.id)!=='missing')return false;
  records[key]={creationTitle:'Anotador · '+crypto.randomUUID()};
  // A new notebook page has no classes yet: create them again under it.
  if(book)for(const c of book.classes)if(this.scope().classes[c.id])this.scope().classes[c.id]={creationTitle:'Anotador · '+crypto.randomUUID()};
  this.persist();return true;
 }
 // A notebook or class sent to Notion's trash (with «En esta PC y en Notion» from another PC, or from Notion)
 // is deleted from this PC too, so every PC ends up with the same notebooks.
 async removeTrashed(){
  if(!this.writeBooks||!this.state.config.parentId)return;
  const scope=this.scope(),books=this.readBooks(),removed=[];
  const state=async(id,listed)=>{const child=listed.get(id);if(child)return child.in_trash||child.archived?'trash':'ok';return this.remotePage(id);};
  const listing=async id=>new Map((await this.children(id)).filter(c=>c.type==='child_page').map(c=>[c.id,c]));
  const roots=await listing(this.state.config.parentId);
  for(const b of books){
   const record=scope.books[b.id];if(!record?.id)continue;
   const remote=await state(record.id,roots);
   if(remote==='trash'){removed.push({book:b});continue;}
   if(remote==='missing')continue;
   const linked=b.classes.filter(c=>!c.notionLocalOnly&&scope.classes[c.id]?.id);if(!linked.length)continue;
   const pages=await listing(record.id);
   for(const c of linked)if(await state(scope.classes[c.id].id,pages)==='trash')removed.push({book:b,item:c});
  }
  if(!removed.length)return;
  const now=Date.now(),ids=[];this.state.tombstones=Object.fromEntries(Object.entries(this.state.tombstones||{}).filter(([,at])=>now-at<30*864e5));
  for(const {book,item} of removed){
   for(const c of item?[item]:book.classes){this.state.tombstones[c.id]=now;ids.push(c.id);delete scope.classes[c.id];}
   if(!item){this.state.tombstones[book.id]=now;ids.push(book.id);delete scope.books[book.id];}
   this.notice((item?'La clase «'+(item.title||'Clase')+'» de «'+book.name+'»':'El cuaderno «'+book.name+'»')+' se borró de Notion, así que también se quitó de esta PC.');
  }
  this.persist();
  await this.writeBooks(this.withoutDeleted(this.readBooks()));this.onRemoved?.(ids,removed.length===1?this.state.notices.at(-1).text:removed.length+' cuadernos o clases se borraron de Notion, así que también se quitaron de esta PC.');
 }
 // Never let an older copy (for example a save that was on its way) bring back what was deleted.
 withoutDeleted(books){const t=this.state.tombstones||{};return books.filter(b=>!t[b.id]).map(b=>b.classes.some(c=>t[c.id])?{...b,classes:b.classes.filter(c=>!t[c.id])}:b);}
 notice(text){const now=Date.now();this.state.notices=[...(this.state.notices||[]).filter(n=>now-n.at<864e5&&n.text!==text),{text,at:now}].slice(-10);}
 deletingKeys(){const parent=this.state.config.parentId;return new Set(Object.entries(this.state.deletions||{}).filter(([,d])=>d.parentId===parent).map(([key])=>key));}
 // A deletion chosen with «En esta PC y en Notion» that did not finish: send the page to the trash again
 // without blocking the rest of the sync. The copy still here is then removed like any page in the trash.
 async retryDeletions(){
  const parent=this.state.config.parentId,scope=this.scope();
  for(const [key,pending] of Object.entries(this.state.deletions||{})){
   if(pending.parentId!==parent||!this.writeBooks)continue;
   let gone=false;
   try{const page=await this.request('GET','/pages/'+pending.pageId);if(!page.in_trash&&!page.archived)await this.request('PATCH','/pages/'+pending.pageId,{in_trash:true});}
   catch(e){if(e.status!==404)throw e;gone=true;}
   const [bookId,classId]=key.split(':'),record=classId?scope.classes[classId]:scope.books[bookId];
   // Make sure removeTrashed finds the page that this deletion refers to.
   if(!gone&&record)record.id=pending.pageId;
   if(gone){const t=this.state.tombstones??={};t[classId||bookId]=Date.now();await this.writeBooks(this.withoutDeleted(this.readBooks()));this.onRemoved?.([classId||bookId],'Se terminó un borrado que había quedado pendiente.');}
   delete this.state.deletions[key];this.persist();
  }
 }
 async deleteItem(data,writeBooks){return require('./notion-delete.cjs').deleteItem(this,data,writeBooks);}
 restoreImportedMappings(){
  if(!this.state.config.parentId)return;
  const scope=this.scope(),parent=this.state.config.parentId;
  for(const b of this.readBooks()){
   if(b.notionSource?.parentId===parent&&!scope.books[b.id])scope.books[b.id]={id:b.notionSource.pageId,title:b.name};
   for(const c of b.classes)if(!c.notionLocalOnly&&c.notionSource?.parentId===parent&&!scope.classes[c.id])scope.classes[c.id]={id:c.notionSource.pageId,title:c.notionSource.title,containerId:c.notionSource.containerId,hash:c.notionSource.baseline,remoteDigest:c.notionSource.digest,pulled:true,pullIncomplete:!!c.notionSource.incomplete};
  }
 }
 async pull(writeBooks){this.restoreImportedMappings();return require('./notion-pull.cjs').pull(this,writeBooks,lessonHash);}
 stop(){clearTimeout(this.timer);this.timer=null;}
}
module.exports={NotionSync,parsePageId,lessonHash};
