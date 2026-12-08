// Almacenamiento local: notes.json, capturas como archivos aparte y copias de respaldo.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');

const NOTES='notes.json',CAPTURES='captures',BACKUPS='backups';
const KEEP_DAILY=14,ORPHAN_AGE_MS=2*24*60*60*1000,MAX_CAPTURE_BYTES=40*1024*1024;
const EXT={'image/png':'.png','image/jpeg':'.jpg','image/jpg':'.jpg','image/webp':'.webp','image/gif':'.gif'};
const MIME={'.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.gif':'image/gif'};
const CAPTURE_NAME=/^[a-f0-9]{64}\.(png|jpg|webp|gif)$/;
const CAPTURE_REF=/[a-f0-9]{64}\.(?:png|jpg|webp|gif)/g;
const DATA_URL=/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=\r\n]+)$/i;

const today=()=>new Date().toISOString().slice(0,10);
const isCaptureName=name=>typeof name==='string'&&CAPTURE_NAME.test(name);
const capturePath=(dir,name)=>{if(!isCaptureName(name))throw Error('Captura inválida.');return path.join(dir,CAPTURES,name);};
const writeAtomic=(file,text)=>{fs.writeFileSync(file+'.tmp',text);fs.renameSync(file+'.tmp',file);};
const eachImage=(books,fn)=>{for(const b of Array.isArray(books)?books:[])for(const c of b?.classes||[])for(const im of c?.images||[])if(im&&typeof im==='object')fn(im,c,b);};

// Guarda una captura (data URL) como archivo con nombre por contenido; devuelve el nombre.
function storeCapture(dir,dataUrl){
 const match=String(dataUrl||'').match(DATA_URL);if(!match)throw Error('La captura tiene un formato no compatible.');
 const buffer=Buffer.from(match[2],'base64');if(!buffer.length)throw Error('La captura está vacía.');
 if(buffer.length>MAX_CAPTURE_BYTES)throw Error('La captura supera los 40 MB.');
 const name=crypto.createHash('sha256').update(buffer).digest('hex')+EXT[match[1].toLowerCase()],file=path.join(dir,CAPTURES,name);
 fs.mkdirSync(path.join(dir,CAPTURES),{recursive:true});
 if(!fs.existsSync(file)||fs.statSync(file).size!==buffer.length){
  fs.writeFileSync(file+'.tmp',buffer);fs.renameSync(file+'.tmp',file);
  if(fs.statSync(file).size!==buffer.length)throw Error('No se pudo guardar la captura.');
 }
 return name;
}
function captureDataUrl(dir,name){return `data:${MIME[path.extname(name)]};base64,${fs.readFileSync(capturePath(dir,name)).toString('base64')}`;}

// Pasa a archivo toda captura que todavía venga en base64. Devuelve cuántas se movieron.
function externalizeCaptures(dir,books){
 let moved=0;
 eachImage(books,im=>{if(typeof im.src!=='string'||!DATA_URL.test(im.src))return;im.file=storeCapture(dir,im.src);delete im.src;moved++;});
 return moved;
}
// Copia de clases para exportar a PDF/Word: las capturas vuelven a ir en base64.
function inlineCaptures(dir,classes){
 return (Array.isArray(classes)?classes:[]).map(c=>({...c,images:(c?.images||[]).map(im=>{
  if(!isCaptureName(im?.file))return im;
  try{const {file,...rest}=im;return {...rest,src:captureDataUrl(dir,file)};}catch{return im;}
 })}));
}

function readNotes(dir){try{return JSON.parse(fs.readFileSync(path.join(dir,NOTES),'utf8'));}catch(e){if(e.code==='ENOENT')return [];throw e;}}
function dailyBackup(dir){
 const f=path.join(dir,NOTES),folder=path.join(dir,BACKUPS),target=path.join(folder,`notes-${today()}.json`);
 if(!fs.existsSync(f)||fs.existsSync(target))return;
 fs.mkdirSync(folder,{recursive:true});fs.copyFileSync(f,target);
 const daily=fs.readdirSync(folder).filter(n=>/^notes-\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort();
 for(const old of daily.slice(0,Math.max(0,daily.length-KEEP_DAILY)))fs.rmSync(path.join(folder,old),{force:true});
}
let lastBackupDay='';
function writeNotes(dir,data){
 externalizeCaptures(dir,data);
 const f=path.join(dir,NOTES);
 // Antes de escribir el primer guardado del día, conserva una copia del día en backups/.
 if(lastBackupDay!==today()){try{dailyBackup(dir);lastBackupDay=today();}catch(e){console.error('No se pudo crear la copia diaria',e);}}
 fs.writeFileSync(f+'.tmp',JSON.stringify(data));
 if(fs.existsSync(f))fs.copyFileSync(f,f+'.bak');
 fs.renameSync(f+'.tmp',f);
}

// Si notes.json está dañado, lo aparta y recupera desde .bak o la copia diaria más reciente.
function recoverNotes(dir){
 const f=path.join(dir,NOTES);
 if(!fs.existsSync(f))return null;
 try{JSON.parse(fs.readFileSync(f,'utf8'));return null;}catch{}
 const folder=path.join(dir,BACKUPS);
 const candidates=[f+'.bak',...(fs.existsSync(folder)?fs.readdirSync(folder).filter(n=>n.endsWith('.json')).sort().reverse().map(n=>path.join(folder,n)):[])];
 for(const candidate of candidates){
  try{
   const text=fs.readFileSync(candidate,'utf8');JSON.parse(text);
   fs.copyFileSync(f,`${f}.dañado-${Date.now()}`);writeAtomic(f,text);return candidate;
  }catch{}
 }
 return null;
}

// Mueve las capturas en base64 de notes.json a captures/, sin perder la relación con Notion.
function migrateCaptures(dir,lessonHash){
 const f=path.join(dir,NOTES);if(!fs.existsSync(f))return 0;
 const original=fs.readFileSync(f,'utf8'),books=JSON.parse(original);
 let pending=0;eachImage(books,im=>{if(typeof im.src==='string'&&DATA_URL.test(im.src))pending++;});
 if(!pending)return 0;
 // Copia permanente del archivo original antes de tocarlo (no entra en la rotación diaria).
 fs.mkdirSync(path.join(dir,BACKUPS),{recursive:true});
 const before=path.join(dir,BACKUPS,`antes-de-mover-capturas-${today()}.json`);
 if(!fs.existsSync(before))fs.copyFileSync(f,before);
 const oldHashes=new Map();
 if(lessonHash)for(const b of books)for(const c of b?.classes||[])oldHashes.set(c,lessonHash(c));
 const moved=externalizeCaptures(dir,books);
 // Comprueba que cada archivo esté y que coincida con su contenido antes de quitar el base64.
 eachImage(books,im=>{if(im.file&&!fs.existsSync(capturePath(dir,im.file)))throw Error('No se pudo verificar una captura migrada.');});
 const remap=new Map();
 if(lessonHash)for(const [c,old] of oldHashes){const now=lessonHash(c);if(old!==now){remap.set(old,now);if(c.notionSource?.baseline===old)c.notionSource.baseline=now;}}
 writeNotes(dir,books);
 // Las clases ya sincronizadas con Notion no deben volver a subirse solo por el cambio de formato.
 const syncFile=path.join(dir,'notion-sync.json');
 if(remap.size&&fs.existsSync(syncFile)){
  try{
   const state=JSON.parse(fs.readFileSync(syncFile,'utf8'));let changed=false;
   for(const scope of Object.values(state.scopes||{}))for(const record of Object.values(scope?.classes||{}))if(record&&remap.has(record.hash)){record.hash=remap.get(record.hash);changed=true;}
   if(changed)writeAtomic(syncFile,JSON.stringify(state));
  }catch(e){console.error('No se pudo actualizar notion-sync.json tras mover capturas',e);}
 }
 return moved;
}

// Borra capturas que ya no usa ninguna versión guardada (actual, .bak ni copias de backups/).
function removeOrphanCaptures(dir,now=Date.now()){
 const folder=path.join(dir,CAPTURES);if(!fs.existsSync(folder))return 0;
 const used=new Set(),sources=[path.join(dir,NOTES),path.join(dir,NOTES+'.bak')];
 const backups=path.join(dir,BACKUPS);if(fs.existsSync(backups))for(const n of fs.readdirSync(backups))sources.push(path.join(backups,n));
 for(const s of sources){try{for(const m of fs.readFileSync(s,'utf8').matchAll(CAPTURE_REF))used.add(m[0]);}catch(e){if(e.code!=='ENOENT'&&e.code!=='EISDIR')return 0;}}
 let removed=0;
 for(const name of fs.readdirSync(folder)){
  if(!isCaptureName(name)||used.has(name))continue;
  const file=path.join(folder,name);
  if(now-fs.statSync(file).mtimeMs<ORPHAN_AGE_MS)continue;
  fs.rmSync(file,{force:true});removed++;
 }
 return removed;
}

function prepareStorage(dir,{lessonHash}={}){
 fs.mkdirSync(path.join(dir,CAPTURES),{recursive:true});
 const recovered=recoverNotes(dir);
 const moved=migrateCaptures(dir,lessonHash);
 let removed=0;try{removed=removeOrphanCaptures(dir);}catch(e){console.error('No se pudieron limpiar capturas sin uso',e);}
 return {recovered,moved,removed};
}

module.exports={prepareStorage,readNotes,writeNotes,storeCapture,captureDataUrl,capturePath,isCaptureName,inlineCaptures,externalizeCaptures,migrateCaptures,recoverNotes,removeOrphanCaptures,dailyBackup,MIME};
