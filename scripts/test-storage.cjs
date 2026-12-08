// Prueba sin Electron: node scripts/test-storage.cjs
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const storage=require('../src/storage.cjs'),{lessonHash}=require('../src/notion-sync.cjs');
const PNG='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';
const dataUrl='data:image/png;base64,'+PNG;
const fresh=()=>fs.mkdtempSync(path.join(os.tmpdir(),'anotador-storage-'));
const lessonWith=images=>({id:'c',title:'Clase',number:1,date:'2026-12-01',html:'<p>Hola</p>',images,files:[]});

// 1. Migración de capturas en base64, con relación de Notion conservada.
{
 const dir=fresh(),c=lessonWith([{id:'i1',src:dataUrl,x:1,y:2,w:100,h:70},{id:'i2',src:dataUrl,x:5,y:200,w:100,h:70}]);
 const books=[{id:'b',name:'Materia',day:1,classes:[c]}];
 fs.writeFileSync(path.join(dir,'notes.json'),JSON.stringify(books));
 fs.writeFileSync(path.join(dir,'notion-sync.json'),JSON.stringify({config:{},scopes:{p:{books:{},classes:{c:{id:'n',hash:lessonHash(c)}},uploads:{}}}}));
 const result=storage.prepareStorage(dir,{lessonHash});
 assert.equal(result.moved,2);
 const after=JSON.parse(fs.readFileSync(path.join(dir,'notes.json'),'utf8'));
 const images=after[0].classes[0].images;
 assert.ok(!JSON.stringify(after).includes('base64'),'notes.json ya no tiene base64');
 assert.ok(images.every(im=>storage.isCaptureName(im.file)&&im.src===undefined));
 assert.equal(images[0].file,images[1].file,'capturas iguales comparten archivo');
 assert.deepEqual(fs.readFileSync(path.join(dir,'captures',images[0].file)),Buffer.from(PNG,'base64'));
 assert.equal(images[0].x,1);assert.equal(images[1].y,200);
 const sync=JSON.parse(fs.readFileSync(path.join(dir,'notion-sync.json'),'utf8'));
 assert.equal(sync.scopes.p.classes.c.hash,lessonHash(after[0].classes[0]),'Notion no vuelve a subir la clase');
 const before=fs.readdirSync(path.join(dir,'backups')).find(n=>n.startsWith('antes-de-mover-capturas-'));
 assert.ok(before,'copia previa a la migración');
 assert.ok(fs.readFileSync(path.join(dir,'backups',before),'utf8').includes(PNG));
 assert.ok(fs.existsSync(path.join(dir,'notes.json.bak')));
 // Repetir no cambia nada.
 const again=storage.prepareStorage(dir,{lessonHash});assert.equal(again.moved,0);assert.equal(again.removed,0);
 // Exportar vuelve a poner las capturas en base64 sin tocar los datos guardados.
 const exported=storage.inlineCaptures(dir,after[0].classes);
 assert.equal(exported[0].images[0].src,dataUrl);assert.equal(exported[0].images[0].file,undefined);
 assert.equal(after[0].classes[0].images[0].src,undefined);
 assert.equal(storage.captureDataUrl(dir,images[0].file),dataUrl);
 console.log('PASS migración');
}

// 2. Guardado: capturas nuevas, base64 que llegue por error, copias diarias y .bak.
{
 const dir=fresh();
 const file=storage.storeCapture(dir,dataUrl);assert.ok(storage.isCaptureName(file));
 storage.writeNotes(dir,[{id:'b',name:'M',day:1,classes:[lessonWith([{id:'a',file,x:0,y:0,w:100,h:70}])]}]);
 storage.writeNotes(dir,[{id:'b',name:'M',day:1,classes:[lessonWith([{id:'a',file,x:0,y:0,w:100,h:70},{id:'z',src:dataUrl,x:0,y:0,w:100,h:70}])]}]);
 const saved=fs.readFileSync(path.join(dir,'notes.json'),'utf8');assert.ok(!saved.includes('base64'));
 assert.ok(fs.readFileSync(path.join(dir,'notes.json.bak'),'utf8').includes('"id":"a"'));
 assert.throws(()=>storage.storeCapture(dir,'data:text/html;base64,PGI+'));
 assert.throws(()=>storage.capturePath(dir,'../notes.json'));
 assert.throws(()=>storage.captureDataUrl(dir,'..\\..\\x.png'));
 // Rotación: no se guardan más de 14 copias diarias; la copia previa a la migración se conserva.
 const folder=path.join(dir,'backups');fs.mkdirSync(folder,{recursive:true});
 for(let d=1;d<=20;d++)fs.writeFileSync(path.join(folder,`notes-2025-01-${String(d).padStart(2,'0')}.json`),'[]');
 fs.writeFileSync(path.join(folder,'antes-de-mover-capturas-2025-01-01.json'),'[]');
 storage.dailyBackup(dir);
 const daily=fs.readdirSync(folder).filter(n=>/^notes-\d/.test(n));
 assert.equal(daily.length,14);assert.ok(daily.includes(`notes-${new Date().toISOString().slice(0,10)}.json`));
 assert.ok(fs.existsSync(path.join(folder,'antes-de-mover-capturas-2025-01-01.json')));
 console.log('PASS guardado y copias');
}

// 3. notes.json dañado: se aparta y se recupera desde la última copia buena.
{
 const dir=fresh(),good=JSON.stringify([{id:'b',name:'Buena',day:1,classes:[]}]);
 fs.writeFileSync(path.join(dir,'notes.json'),'[{"id":');
 fs.writeFileSync(path.join(dir,'notes.json.bak'),'tampoco');
 fs.mkdirSync(path.join(dir,'backups'));fs.writeFileSync(path.join(dir,'backups','notes-2026-12-01.json'),good);
 const result=storage.prepareStorage(dir,{lessonHash});
 assert.match(result.recovered,/notes-2026-12-01\.json$/);
 assert.equal(storage.readNotes(dir)[0].name,'Buena');
 assert.ok(fs.readdirSync(dir).some(n=>n.startsWith('notes.json.dañado-')),'se conserva el archivo dañado');
 console.log('PASS recuperación');
}

// 4. Limpieza: solo se borran capturas viejas que no aparecen en ninguna versión guardada.
{
 const dir=fresh(),used=storage.storeCapture(dir,dataUrl);
 const other='data:image/gif;base64,R0lGODlhAQABAAAAACw=',inBackup=storage.storeCapture(dir,other);
 const orphan=storage.storeCapture(dir,'data:image/png;base64,'+Buffer.from('otra').toString('base64'));
 const recent=storage.storeCapture(dir,'data:image/png;base64,'+Buffer.from('reciente').toString('base64'));
 storage.writeNotes(dir,[{id:'b',name:'M',day:1,classes:[lessonWith([{id:'a',file:used,x:0,y:0,w:1,h:1}])]}]);
 fs.mkdirSync(path.join(dir,'backups'),{recursive:true});fs.writeFileSync(path.join(dir,'backups','notes-2026-01-01.json'),JSON.stringify({file:inBackup}));
 const old=new Date(Date.now()-5*24*3600e3);
 for(const n of [used,inBackup,orphan])fs.utimesSync(path.join(dir,'captures',n),old,old);
 assert.equal(storage.removeOrphanCaptures(dir),1);
 assert.deepEqual(fs.readdirSync(path.join(dir,'captures')).sort(),[used,inBackup,recent].sort());
 console.log('PASS limpieza');
}
// 5. Notion sube las capturas guardadas como archivo.
(async()=>{
 const {NotionSync}=require('../src/notion-sync.cjs'),dir=fresh(),file=storage.storeCapture(dir,dataUrl),sent=[];
 const sync=new NotionSync({dir,readBooks:()=>[],encrypt:x=>Buffer.from(x),decrypt:b=>b.toString()});
 sync.upload=async f=>{sent.push(f);return {id:'u'+sent.length,key:'k'+sent.length};};
 const {warnings}=await sync.content(lessonWith([{id:'a',file,x:0,y:0,w:1,h:1},{id:'b',file:'../x.png',x:0,y:1,w:1,h:1}]),{});
 assert.equal(sent.length,1);assert.equal(sent[0].filePath,path.join(dir,'captures',file));assert.equal(sent[0].mime,'image/png');assert.equal(sent[0].type,'image');
 assert.deepEqual(warnings,['Una captura tiene un identificador inválido.']);
 console.log('PASS Notion');
 console.log('PASS: almacenamiento de capturas y copias de respaldo.');
})().catch(e=>{console.error(e);process.exit(1);});
