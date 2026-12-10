// Copia cada clase a la carpeta que sincroniza Nextcloud (Mi nube\Facultad\<Materia>\<Clase>).
// Cada clase es una carpeta con clase.md (texto para el asistente), sus capturas y sus adjuntos.
// El PDF es opcional y viene apagado.
// Es una copia de una sola vía: nunca lee de la nube y no borra lo que se borra en Anotador.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {parseHTML}=require('linkedom');

const STATE='nube-export.json',CARPETA='Facultad',APUNTE='clase.md',PDF='clase.pdf',FORMATO=2;
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const DIAS=['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];

// Nombre válido en Windows y en Nextcloud.
function seguro(nombre,max=120){
 const limpio=String(nombre||'').replace(/[<>:"/\\|?*\x00-\x1f]/g,'-').replace(/\s+/g,' ').trim().replace(/[. ]+$/g,'').slice(0,max).trim();
 return /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(limpio)?limpio+'_':limpio||'Sin nombre';
}
function nombreClase(c){
 const n=c.number?'Clase '+c.number:'Clase';
 const titulo=String(c.title||'').trim();
 return seguro(`${c.date||'sin fecha'} - ${n}${titulo&&titulo!==n?' - '+titulo:''}`);
}

// Carpeta que sincroniza el cliente de escritorio de Nextcloud, leída de su configuración.
function detectarCarpeta(appData=process.env.APPDATA||''){
 try{
  const cfg=fs.readFileSync(path.join(appData,'Nextcloud','nextcloud.cfg'),'utf8');
  for(const m of cfg.matchAll(/^\d+\\Folders\w*\\\d+\\localPath=(.+)$/gm)){
   const carpeta=path.normalize(m[1].trim());
   if(fs.existsSync(carpeta)&&fs.statSync(carpeta).isDirectory())return carpeta.replace(/[\\/]+$/,'');
  }
 }catch{}
 return '';
}

// ---------- HTML de la clase a Markdown ----------
function markdown(html){
 const {document}=parseHTML('<html><body>'+String(html||'')+'</body></html>');
 const inline=node=>{
  if(node.nodeType===3)return node.textContent.replace(/\s+/g,' ');
  if(node.nodeType!==1||['SCRIPT','STYLE','IMG','UL','OL'].includes(node.tagName))return '';
  if(node.tagName==='BR')return '\n';
  const texto=[...node.childNodes].map(inline).join('');
  if(!texto.trim())return texto;
  const t=node.tagName,peso=node.style?.fontWeight||'';
  if(['B','STRONG'].includes(t)||/bold|[6-9]00/.test(peso))return envolver(texto,'**');
  if(['I','EM'].includes(t)||node.style?.fontStyle==='italic')return envolver(texto,'*');
  if(['S','STRIKE','DEL'].includes(t))return envolver(texto,'~~');
  if(t==='CODE')return '`'+texto+'`';
  if(t==='A'&&/^https?:\/\//i.test(node.getAttribute('href')||''))return `[${texto}](${node.getAttribute('href')})`;
  return texto;
 };
 const envolver=(t,m)=>{const a=t.match(/^\s*/)[0],z=t.match(/\s*$/)[0];return a+m+t.trim()+m+z;};
 const bloques=[];
 const lista=(node,nivel)=>{
  let i=Number(node.getAttribute('start'))||1;
  for(const li of node.children){
   if(li.tagName!=='LI')continue;
   const marca=node.tagName==='OL'?`${i++}.`:'-';
   bloques.push('  '.repeat(nivel)+marca+' '+inline(li).trim().replace(/\n/g,' '));
   for(const hijo of li.children)if(['UL','OL'].includes(hijo.tagName))lista(hijo,nivel+1);
  }
  if(nivel===0)bloques.push('');
 };
 const visitar=node=>{
  if(node.nodeType===3){const t=node.textContent.trim();if(t)bloques.push(t,'');return;}
  if(node.nodeType!==1||['SCRIPT','STYLE'].includes(node.tagName))return;
  const t=node.tagName;
  if(['UL','OL'].includes(t))return lista(node,0);
  if(t==='TABLE'){for(const fila of node.querySelectorAll('tr'))bloques.push('| '+[...fila.children].map(c=>inline(c).trim().replace(/\|/g,'/')).join(' | ')+' |');bloques.push('');return;}
  if(node.classList.contains('ai-note')||node.classList.contains('image-explanation')){
   const texto=inline(node).trim();if(texto)bloques.push('> 💡 Explicación: '+texto.replace(/\n/g,'\n> '),'');return;
  }
  if(t==='DIV'&&[...node.children].some(el=>/^(DIV|P|H[1-6]|UL|OL|BLOCKQUOTE|TABLE)$/.test(el.tagName))){for(const hijo of node.childNodes)visitar(hijo);return;}
  const texto=inline(node).trim();if(!texto)return;
  if(/^H[1-6]$/.test(t))bloques.push('#'.repeat(Math.min(6,Number(t[1])+1))+' '+texto.replace(/\n/g,' '),'');
  else if(t==='BLOCKQUOTE')bloques.push('> '+texto.replace(/\n/g,'\n> '),'');
  else bloques.push(texto,'');
 };
 for(const node of document.body.childNodes)visitar(node);
 return bloques.join('\n').replace(/\n{3,}/g,'\n\n').trim();
}

const yaml=v=>JSON.stringify(String(v??''));
function documentoClase(libro,c,adjuntos,capturas=[]){
 const fecha=new Date((c.date||'')+'T12:00:00');
 const cuerpo=markdown(c.html);
 return ['---',
  'materia: '+yaml(libro.name),
  'clase: '+(Number(c.number)||0),
  'titulo: '+yaml(c.title||''),
  'fecha: '+yaml(c.date||''),
  'adjuntos:'+(adjuntos.length?'\n'+adjuntos.map(a=>'  - '+yaml(a)).join('\n'):' []'),
  'capturas:'+(capturas.length?'\n'+capturas.map(a=>'  - '+yaml(a)).join('\n'):' []'),
  'id: '+yaml(c.id),
  'origen: "Anotador"',
  '---','',
  `# ${libro.name} · ${c.number?'Clase '+c.number:'Clase'}${c.title&&c.title!=='Clase '+c.number?' · '+c.title:''}`,'',
  Number.isNaN(fecha.getTime())?'':`${DIAS[fecha.getDay()]} ${c.date}`,'',
  cuerpo||'_Sin apuntes escritos en esta clase._','',
  ...(capturas.length?['## Capturas','',...capturas.map(a=>`![${path.posix.basename(a,path.posix.extname(a))}](${encodeURI(a)})`),'']:[]),
  ...(adjuntos.length?['## Material adjunto','',...adjuntos.map(a=>`- [${a}](${encodeURI(a)})`),'']:[]),
 ].join('\n');
}

class NubeExport{
 constructor({dir,readBooks,renderPdf,inline=c=>c,detect=detectarCarpeta,debounceMs=15000,maxWaitMs=60000,wait=delay}){
  Object.assign(this,{dir,readBooks,renderPdf,inline,detect,debounceMs,maxWaitMs,wait});
  this.file=path.join(dir,STATE);
  try{this.state=JSON.parse(fs.readFileSync(this.file,'utf8'));}catch{this.state={};}
  this.state={enabled:false,pdf:false,root:'',classes:{},lastSuccess:null,error:'',warnings:[],...this.state};
  this.busy=false;this.again=false;this.timer=null;this.firstDirty=0;
 }
 persist(){fs.writeFileSync(this.file+'.tmp',JSON.stringify(this.state));fs.renameSync(this.file+'.tmp',this.file);}
 carpeta(){return this.state.root||this.detect();}
 status(){
  const root=this.carpeta();
  return {enabled:this.state.enabled,pdf:!!this.state.pdf,root,detected:this.detect(),custom:!!this.state.root,destino:root?path.join(root,CARPETA):'',busy:this.busy,
   pending:this.state.enabled?this.pendientes().length:0,lastSuccess:this.state.lastSuccess,error:this.state.error,warnings:this.state.warnings||[]};
 }
 configure({enabled,root,pdf}={}){
  if(root!==undefined){
   const r=String(root||'').trim();
   if(r&&!(fs.existsSync(r)&&fs.statSync(r).isDirectory()))throw Error('Esa carpeta no existe.');
   this.state.root=r;
  }
  if(enabled!==undefined)this.state.enabled=!!enabled;
  if(pdf!==undefined)this.state.pdf=!!pdf;
  if(this.state.enabled&&!this.carpeta())throw Error('No encontré la carpeta de Nextcloud. Elegila a mano.');
  this.state.error='';this.persist();
  if(this.state.enabled)this.schedule(0);
  return this.status();
 }
 start(){if(this.state.enabled)this.schedule(2000);}
 stop(){clearTimeout(this.timer);this.timer=null;}
 onSaved(){if(!this.state.enabled)return;if(!this.firstDirty)this.firstDirty=Date.now();this.schedule();}
 schedule(ms){
  clearTimeout(this.timer);
  const espera=ms??Math.min(this.debounceMs,Math.max(0,this.firstDirty+this.maxWaitMs-Date.now()));
  this.timer=setTimeout(()=>{this.timer=null;this.run().catch(()=>{});},espera);this.timer.unref?.();
 }
 huella(libro,c){
  return crypto.createHash('sha256').update(JSON.stringify({formato:FORMATO,pdf:!!this.state.pdf,materia:libro.name,title:c.title,number:c.number,date:c.date,html:c.html,images:c.images,files:c.files})).digest('hex');
 }
 pendientes(){
  const out=[];
  for(const libro of this.readBooks()||[])for(const c of libro?.classes||[]){
   const r=this.state.classes[c.id];
   if(!r||r.hash!==this.huella(libro,c)||!(r.files||[]).every(f=>fs.existsSync(path.join(this.carpeta(),f))))out.push([libro,c]);
  }
  return out;
 }
 async run({force=false}={}){
  if(!this.state.enabled&&!force)return this.status();
  if(this.busy){this.again=true;return this.status();}
  this.busy=true;this.firstDirty=0;
  try{
   const root=this.carpeta();
   if(!root||!fs.existsSync(root))throw Error('No encuentro la carpeta de Mi nube. Revisá que Nextcloud esté instalado o elegí la carpeta en Ajustes.');
   const avisos=[];
   for(const [libro,c] of this.pendientes()){
    try{await this.copiarClase(root,libro,c,avisos);}catch(e){avisos.push(`«${libro.name} · ${c.title||'Clase'}»: ${e.message}`);}
   }
   this.state.warnings=avisos;this.state.error='';this.state.lastSuccess=Date.now();
  }catch(e){this.state.error=e.message;}
  finally{this.busy=false;this.persist();}
  if(this.again){this.again=false;this.schedule(1000);}
  return this.status();
 }
 async copiarClase(root,libro,c,avisos){
  const base=nombreClase(c),clase=path.join(CARPETA,seguro(libro.name,80),base);
  const anterior=this.state.classes[c.id];
  const nuevos=[];
  fs.mkdirSync(path.join(root,clase),{recursive:true});
  const usados=new Set([APUNTE,PDF]),unico=(nombre,ext)=>{
   let n=2,final=seguro(nombre+ext,100);
   while(usados.has(final.toLowerCase()))final=seguro(`${nombre} (${n++})${ext}`,100);
   usados.add(final.toLowerCase());return final;
  };
  const copiar=(origen,nombre)=>{
   const rel=path.join(clase,nombre),destino=path.join(root,rel);
   if(!mismoArchivo(origen,destino))fs.copyFileSync(origen,destino);
   nuevos.push(rel);return nombre;
  };
  // Capturas en el orden en que aparecen en la hoja, para que el asistente las lea junto al texto.
  const capturas=[];
  [...(c.images||[])].filter(im=>im?.file).sort((a,b)=>(a.y-b.y)||(a.x-b.x)).forEach(im=>{
   const origen=path.join(this.dir,'captures',path.basename(String(im.file)));
   if(!fs.existsSync(origen)){avisos.push(`Falta una captura de ${base}.`);return;}
   capturas.push(copiar(origen,unico('Captura '+(capturas.length+1),path.extname(im.file).toLowerCase())));
  });
  // Adjuntos: PDF y PowerPoint de la clase, para que el asistente también los lea.
  const adjuntos=[];
  for(const f of c.files||[]){
   const origen=path.join(this.dir,'attachments',path.basename(String(f.id||'')));
   if(!f.id||!fs.existsSync(origen)){avisos.push(`Falta el adjunto «${f.name||f.id}» de ${base}.`);continue;}
   const ext=path.extname(f.name||origen);
   adjuntos.push(copiar(origen,unico(path.basename(f.name||origen,ext)||'Adjunto',ext)));
  }
  escribir(path.join(root,clase,APUNTE),documentoClase(libro,c,adjuntos,capturas));nuevos.push(path.join(clase,APUNTE));
  if(this.state.pdf&&this.renderPdf){
   const pdf=await this.renderPdf({name:libro.name,classes:this.inline([c])});
   escribir(path.join(root,clase,PDF),pdf);nuevos.push(path.join(clase,PDF));
  }
  // Si cambió el nombre (título, número, fecha o materia), quito solo los archivos que escribió Anotador antes.
  for(const viejo of anterior?.files||[]){
   if(nuevos.some(n=>n.toLowerCase()===viejo.toLowerCase()))continue;
   const ruta=path.join(root,viejo);
   if(!ruta.startsWith(path.join(root,CARPETA)+path.sep))continue;
   // unlinkSync y no rmSync: en Node 24 rmSync no borra en silencio rutas con tildes en Windows.
   try{borrar(ruta);quitarSiVacia(path.dirname(ruta),path.join(root,CARPETA));}catch{}
  }
  this.state.classes[c.id]={hash:this.huella(libro,c),files:nuevos};
  this.persist();
 }
}

// Escribe solo si el contenido cambió, para que Nextcloud no vuelva a subir lo mismo.
function escribir(ruta,datos){
 const buf=Buffer.isBuffer(datos)?datos:Buffer.from(datos,'utf8');
 try{if(fs.statSync(ruta).size===buf.length&&fs.readFileSync(ruta).equals(buf))return;}catch{}
 fs.writeFileSync(ruta,buf);
}
function borrar(ruta){try{fs.unlinkSync(ruta);}catch(e){if(e.code!=='ENOENT')throw e;}}
function mismoArchivo(a,b){try{const sa=fs.statSync(a),sb=fs.statSync(b);return sa.size===sb.size&&fs.readFileSync(a).equals(fs.readFileSync(b));}catch{return false;}}
function quitarSiVacia(carpeta,limite){
 while(carpeta.startsWith(limite+path.sep)&&fs.existsSync(carpeta)&&!fs.readdirSync(carpeta).length){fs.rmdirSync(carpeta);carpeta=path.dirname(carpeta);}
}

module.exports={NubeExport,markdown,documentoClase,detectarCarpeta,nombreClase,seguro};
