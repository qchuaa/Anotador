// Páginas en la papelera de Notion y borrados a medio terminar: la sincronización nunca se traba.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {NotionSync}=require('../src/notion-sync.cjs');
const ARCHIVED="Can't edit block that is archived. You must unarchive the block before editing.";
class FakeNotion {
 constructor(root){this.nodes=new Map([[root,{id:root,kind:'page',title:'Destino',children:[],in_trash:false}]]);this.requests=[];}
 json(data,status=200){return new Response(JSON.stringify(data),{status});}
 trashed(id){for(let n=this.nodes.get(id);n;n=this.nodes.get(n.parent))if(n.in_trash)return true;return false;}
 add(parent,node){node.id=crypto.randomUUID();node.parent=parent;node.children=[];node.in_trash=false;this.nodes.set(node.id,node);this.nodes.get(parent).children.push(node.id);return node;}
 view(n){return n.kind==='page'?{id:n.id,type:'child_page',child_page:{title:n.title},in_trash:this.trashed(n.id),has_children:true}:{...n.block,id:n.id,in_trash:this.trashed(n.id),has_children:n.children.length>0};}
 purge(id){const n=this.nodes.get(id);for(const c of n.children)this.purge(c);this.nodes.delete(id);const p=this.nodes.get(n.parent);if(p)p.children=p.children.filter(c=>c!==id);}
 pages(parent){return this.nodes.get(parent).children.map(id=>this.nodes.get(id)).filter(n=>n.kind==='page');}
 async fetch(url,options){
  const u=new URL(url),route=u.pathname.replace('/v1',''),method=options.method,body=typeof options.body==='string'?JSON.parse(options.body):options.body;
  this.requests.push({method,route,body});
  const parts=route.split('/'),id=parts[2],node=this.nodes.get(id);
  if(route==='/pages'&&method==='POST'){
   const parent=body.parent.page_id;if(!this.nodes.has(parent))return this.json({message:'not found'},404);if(this.trashed(parent))return this.json({message:ARCHIVED},400);
   const n=this.add(parent,{kind:'page',title:body.properties.title.title.map(r=>r.text.content).join('')});return this.json({id:n.id,in_trash:false});
  }
  if(!node)return this.json({message:'Could not find page'},404);
  if(parts[1]==='pages'){
   if(method==='GET')return this.json({id,in_trash:this.trashed(id),archived:this.trashed(id)});
   if('in_trash' in body){node.in_trash=body.in_trash;return this.json({id,in_trash:this.trashed(id)});}
   if(this.trashed(id))return this.json({message:ARCHIVED},400);
   node.title=body.properties.title.title.map(r=>r.text.content).join('');return this.json({id});
  }
  if(parts[3]==='children'){
   if(method==='GET')return this.json({results:node.children.map(c=>this.view(this.nodes.get(c))).filter(b=>!b.archived),has_more:false,next_cursor:null});
   if(this.trashed(id))return this.json({message:ARCHIVED},400);
   return this.json({results:body.children.map(b=>({...b,id:this.add(id,{kind:'block',block:b}).id}))});
  }
  if(method==='DELETE'){node.block.archived=true;return this.json({id,archived:true});}
  if(this.trashed(id))return this.json({message:ARCHIVED},400);
  Object.assign(node.block,body);return this.json({id});
 }
}
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'notion-trash-')),root=crypto.randomUUID(),remote=new FakeNotion(root);
 let books=[{id:'book',name:'Medio ambiente',day:1,classes:[{id:'c1',title:'Clase 1',number:1,date:'2026-12-01',html:'<p>Uno</p>',images:[],files:[]}]}];
 const sync=new NotionSync({dir,readBooks:()=>structuredClone(books),encrypt:s=>Buffer.from(s),decrypt:b=>b.toString(),fetchImpl:remote.fetch.bind(remote),requestGap:0,wait:async()=>{}});
 sync.state={config:{parentId:root,encryptedToken:Buffer.from('token').toString('base64'),automatic:false,maxFileSize:5e6},scopes:{}};
 const write=data=>{books=data;};
 const notebookId=()=>sync.scope().books.book.id,classId=()=>sync.scope().classes.c1.id;
 let state=await sync.run();assert.equal(state.error,'');assert.equal(state.pending,0);
 const firstNotebook=notebookId();

 // 1. The notebook went to Notion's trash (from another PC or from Notion) but is still here:
 //    the automatic sync restores it instead of failing on every edit.
 remote.nodes.get(firstNotebook).in_trash=true;books[0].classes[0].html='<p>Uno editado</p>';
 state=await sync.run();assert.equal(state.error,'');assert.equal(state.pending,0);
 assert.equal(remote.trashed(firstNotebook),false);assert.equal(notebookId(),firstNotebook);
 assert.ok(state.warnings.some(w=>w.includes('«Medio ambiente»')&&w.includes('restauró')));

 // 2. «Sincronizar ahora» used to stop with «Un cuaderno está en la papelera de Notion. Restauralo para sincronizar.»
 remote.nodes.get(firstNotebook).in_trash=true;
 state=await sync.run({force:true});assert.equal(state.error,'');assert.equal(remote.trashed(firstNotebook),false);

 // 3. Only the class page is in the trash.
 remote.nodes.get(classId()).in_trash=true;
 state=await sync.run({force:true});assert.equal(state.error,'');assert.equal(remote.trashed(classId()),false);
 remote.nodes.get(classId()).in_trash=true;books[0].classes[0].html='<p>Uno otra vez</p>';
 state=await sync.run();assert.equal(state.error,'');assert.equal(remote.trashed(classId()),false);assert.equal(state.pending,0);

 // 4. Deleted for good in Notion: the notebook and its classes are created again.
 remote.purge(firstNotebook);books[0].classes[0].html='<p>Después del borrado definitivo</p>';
 state=await sync.run();assert.equal(state.error,'');assert.equal(state.pending,0);
 assert.notEqual(notebookId(),firstNotebook);assert.equal(remote.pages(root).length,1);
 assert.equal(remote.pages(notebookId()).length,1);assert.equal(remote.pages(notebookId())[0].id,classId());
 assert.ok(state.warnings.some(w=>w.includes('se volvió a crear')));

 // 5. A deletion «En esta PC y en Notion» that failed half way (no connection) no longer blocks the sync:
 //    the page goes to the trash on the next sync and the copy that is still here is not uploaded again.
 books[0].classes.push({id:'c2',title:'Clase 2',number:2,date:'2026-12-08',html:'<p>Dos</p>',images:[],files:[]});
 state=await sync.run();assert.equal(state.error,'');const second=sync.scope().classes.c2.id;
 const realFetch=sync.fetch;sync.fetch=async()=>{throw Error('offline');};
 await assert.rejects(sync.deleteItem({bookId:'book',classId:'c2',location:'both'},write),/Sin conexión/);
 sync.fetch=realFetch;assert.equal(books[0].classes.length,2);
 books[0].classes[0].html='<p>Edición mientras quedó pendiente el borrado</p>';
 state=await sync.run({force:true});assert.equal(state.error,'');assert.equal(state.pending,0);
 assert.equal(remote.trashed(second),true,'the half-deleted class goes to the trash, it is not restored');
 assert.ok(state.warnings.some(w=>w.includes('«Clase 2»')&&w.includes('Volvé a borrarlo')));
 await sync.deleteItem({bookId:'book',classId:'c2',location:'both'},write);
 assert.equal(books[0].classes.length,1);assert.equal(sync.deletingKeys().size,0);assert.equal(sync.scope().classes.c2,undefined);
 state=await sync.run({force:true});assert.equal(state.error,'');assert.equal(remote.trashed(second),true);

 // 6. A half-finished deletion whose copy was later removed «Solo en esta PC» is cleaned up, and pull works.
 books[0].classes.push({id:'c3',title:'Clase 3',number:3,date:'2026-12-15',html:'<p>Tres</p>',images:[],files:[]});
 state=await sync.run();const third=sync.scope().classes.c3.id;
 sync.state.deletions={'book:c3':{pageId:third,parentId:root}};books[0].classes=books[0].classes.filter(c=>c.id!=='c3');sync.persist();
 await sync.pull(write);assert.equal(remote.trashed(third),true);assert.deepEqual(sync.state.deletions,{});
 assert.ok(!books[0].classes.some(c=>c.title==='Clase 3'),'pull never brings back what was deleted');

 // 7. Deleting a notebook whose page Notion already removed for good works and forgets its links.
 remote.purge(notebookId());
 await sync.deleteItem({bookId:'book',location:'both'},write);
 assert.equal(books.length,0);assert.deepEqual(sync.scope().books,{});assert.equal(sync.scope().classes.c1,undefined);
 state=await sync.run({force:true});assert.equal(state.error,'');

 sync.stop();console.log('PASS: trashed or deleted notebooks/classes are restored or recreated, half-finished deletions never block sync or pull, and deletions forget their links.');
})().catch(e=>{console.error(e);process.exitCode=1;});
