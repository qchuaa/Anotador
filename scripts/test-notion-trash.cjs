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
 const lesson=(id,n)=>({id,title:'Clase '+n,number:n,date:'2026-12-0'+n,html:'<p>'+n+'</p>',images:[],files:[]});
 let books=[{id:'book',name:'Medio ambiente',day:1,classes:[lesson('c1',1),lesson('c2',2)]},{id:'other',name:'Historia',day:2,classes:[lesson('h1',3)]}];
 const removedEvents=[],write=data=>{books=structuredClone(data);};
 const make=(writeBooks=write)=>new NotionSync({dir,readBooks:()=>structuredClone(books),writeBooks,onRemoved:(ids,message)=>removedEvents.push({ids,message}),encrypt:s=>Buffer.from(s),decrypt:b=>b.toString(),fetchImpl:remote.fetch.bind(remote),requestGap:0,wait:async()=>{}});
 const sync=make();
 sync.state={config:{parentId:root,encryptedToken:Buffer.from('token').toString('base64'),automatic:false,maxFileSize:5e6},scopes:{}};
 const page=(records,id)=>sync.scope()[records][id]?.id;
 let state=await sync.run();assert.equal(state.error,'');assert.equal(state.pending,0);
 const ids={book:page('books','book'),c1:page('classes','c1'),c2:page('classes','c2'),other:page('books','other'),h1:page('classes','h1')};

 // 1. A class sent to Notion's trash (from another PC with «En esta PC y en Notion», or from Notion)
 //    disappears from this PC on the next automatic sync, instead of blocking it.
 remote.nodes.get(ids.c2).in_trash=true;
 state=await sync.run();assert.equal(state.error,'');assert.equal(state.pending,0);
 assert.deepEqual(books[0].classes.map(c=>c.id),['c1']);assert.equal(remote.trashed(ids.c2),true,'never restored');
 assert.deepEqual(removedEvents.pop().ids,['c2']);assert.ok(state.warnings.some(w=>w.includes('«Clase 2»')&&w.includes('se quitó de esta PC')));

 // 2. The notebook went to the trash: «Sincronizar ahora» used to stop with
 //    «Un cuaderno está en la papelera de Notion. Restauralo para sincronizar.»
 remote.nodes.get(ids.book).in_trash=true;
 state=await sync.run({force:true});assert.equal(state.error,'');assert.deepEqual(books.map(b=>b.id),['other']);
 assert.equal(remote.trashed(ids.book),true);assert.deepEqual(removedEvents.pop().ids.sort(),['book','c1']);
 // An older copy on its way from the window cannot bring it back.
 const stale=[{id:'book',name:'Medio ambiente',classes:[lesson('c1',1)]},{...books[0],classes:[...books[0].classes,lesson('c2',2)]}];
 assert.deepEqual(sync.withoutDeleted(stale).map(b=>[b.id,b.classes.map(c=>c.id)]),[['other',['h1']]]);
 assert.equal(remote.pages(root).filter(p=>!remote.trashed(p.id)).length,1);

 // 3. Deleted for good in Notion (not through the trash): the copy here is sent again.
 remote.purge(ids.other);books[0].classes[0].html='<p>Después del borrado definitivo</p>';
 state=await sync.run();assert.equal(state.error,'');assert.equal(state.pending,0);assert.equal(books.length,1);
 assert.notEqual(page('books','other'),ids.other);assert.equal(remote.pages(page('books','other')).length,1);

 // 4. A deletion «En esta PC y en Notion» that failed half way (no connection) no longer blocks the sync:
 //    it finishes on the next sync, in Notion and in this PC.
 books[0].classes.push(lesson('h2',4));state=await sync.run();const h2=page('classes','h2');
 const realFetch=sync.fetch;sync.fetch=async()=>{throw Error('offline');};
 await assert.rejects(sync.deleteItem({bookId:'other',classId:'h2',location:'both'},write),/Sin conexión/);
 sync.fetch=realFetch;assert.equal(books[0].classes.length,2);
 state=sync.status();assert.equal(state.pending,0);assert.ok(state.warnings.some(w=>w.includes('a medio borrar')));
 books[0].classes[0].html='<p>Edición mientras quedó pendiente el borrado</p>';
 state=await sync.run({force:true});assert.equal(state.error,'');assert.equal(state.pending,0);
 assert.equal(remote.trashed(h2),true);assert.deepEqual(books[0].classes.map(c=>c.id),['h1']);assert.deepEqual(sync.state.deletions,{});

 // 5. A pending deletion whose page Notion already removed for good also finishes; pull is not blocked.
 books[0].classes.push(lesson('h3',5));state=await sync.run();const h3=page('classes','h3');
 sync.state.deletions={'other:h3':{pageId:h3,parentId:root}};sync.persist();remote.purge(h3);
 const pulled=await sync.pull(write);assert.deepEqual(sync.state.deletions,{});assert.deepEqual(books[0].classes.map(c=>c.id),['h1']);
 assert.ok(!pulled.books.some(b=>b.name==='Medio ambiente'),'pull never brings back what is in the trash');

 // 6. Restoring the page in Notion and pulling brings it back as a new copy.
 remote.nodes.get(ids.book).in_trash=false;await sync.pull(write);
 assert.ok(books.some(b=>b.name==='Medio ambiente'&&b.classes.length===1));
 state=await sync.run();assert.equal(state.error,'');assert.equal(books.length,2);

 // 7. Deleting a notebook whose page Notion already removed for good works and forgets its links.
 remote.purge(page('books','other'));
 await sync.deleteItem({bookId:'other',location:'both'},write);
 assert.equal(books.length,1);assert.equal(sync.scope().books.other,undefined);assert.equal(sync.scope().classes.h1,undefined);
 state=await sync.run({force:true});assert.equal(state.error,'');

 sync.stop();console.log('PASS: notebooks/classes in Notion\'s trash are removed from this PC, stale saves cannot resurrect them, pages deleted for good are recreated, and half-finished deletions finish without blocking sync or pull.');
})().catch(e=>{console.error(e);process.exitCode=1;});
