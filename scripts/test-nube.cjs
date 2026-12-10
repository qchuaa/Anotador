// Prueba sin Electron: node scripts/test-nube.cjs
// Copia de clases a Mi nube: Markdown, PDF, adjuntos, cambios de nombre y que nunca borre de más.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {NubeExport,markdown,detectarCarpeta,nombreClase,seguro}=require('../src/nube-export.cjs');
const fresh=n=>fs.mkdtempSync(path.join(os.tmpdir(),'anotador-nube-'+n+'-'));
const leer=(...p)=>fs.readFileSync(path.join(...p),'utf8');

(async()=>{
// 1. HTML del editor a Markdown.
{
 const md=markdown('<h2>Tema <b>uno</b></h2><p>Texto con <b>negrita</b>, <i>cursiva</i> y <a href="https://ej.com">enlace</a>.</p><ul><li>Uno<ul><li>Uno.a</li></ul></li><li>Dos</li></ul><ol start="3"><li>Tres</li></ol><div class="ai-note">Una explicación</div><p>Línea<br>partida</p><script>alert(1)</script><table><tr><td>a</td><td>b|c</td></tr></table>');
 assert.match(md,/^### Tema \*\*uno\*\*$/m);
 assert.match(md,/Texto con \*\*negrita\*\*, \*cursiva\* y \[enlace\]\(https:\/\/ej\.com\)\./);
 assert.match(md,/^- Uno\n  - Uno\.a\n- Dos$/m);
 assert.match(md,/^3\. Tres$/m);
 assert.match(md,/^> 💡 Explicación: Una explicación$/m);
 assert.match(md,/Línea\npartida/);
 assert.match(md,/^\| a \| b\/c \|$/m);
 assert.ok(!md.includes('alert'),'no copia scripts');
 assert.equal(markdown(''),'');
 console.log('PASS markdown');
}

// 2. Nombres válidos en Windows.
{
 assert.equal(nombreClase({date:'2026-12-09',number:2,title:'Clase 2'}),'2026-12-09 - Clase 2');
 assert.equal(nombreClase({date:'2026-12-09',number:3,title:'IA: ¿qué es? / intro'}),'2026-12-09 - Clase 3 - IA- ¿qué es- - intro');
 assert.equal(seguro('con'),'con_');assert.equal(seguro('  fin. '),'fin');assert.equal(seguro(''),'Sin nombre');
 console.log('PASS nombres');
}

// 3. Detecta la carpeta de Nextcloud desde su configuración.
{
 const appData=fresh('cfg'),nube=fresh('raiz');
 fs.mkdirSync(path.join(appData,'Nextcloud'));
 fs.writeFileSync(path.join(appData,'Nextcloud','nextcloud.cfg'),'[Accounts]\r\n0\\FoldersWithPlaceholders\\1\\localPath='+nube.replace(/\\/g,'/')+'/\r\n');
 assert.equal(detectarCarpeta(appData),path.normalize(nube));
 assert.equal(detectarCarpeta(fresh('vacio')),'');
 console.log('PASS detección');
}

// 4. Una carpeta por clase: apunte, capturas y adjuntos; PDF opcional; renombres, migración y borrados.
{
 const dir=fresh('datos'),root=fresh('mi-nube');
 fs.mkdirSync(path.join(dir,'attachments'));fs.mkdirSync(path.join(dir,'captures'));
 fs.writeFileSync(path.join(dir,'attachments','a1.pptx'),'PPT de la clase');
 fs.writeFileSync(path.join(dir,'attachments','a2.pdf'),'PDF del profe');
 fs.writeFileSync(path.join(dir,'attachments','a3.pdf'),'Otro con el mismo nombre');
 const cap1='a'.repeat(64)+'.png',cap2='b'.repeat(64)+'.jpg';
 fs.writeFileSync(path.join(dir,'captures',cap1),'imagen de abajo');fs.writeFileSync(path.join(dir,'captures',cap2),'imagen de arriba');
 let books=[{id:'b1',name:'Cálculo',day:2,classes:[
  {id:'c1',number:1,date:'2026-12-02',title:'Clase 1',html:'<p>Apunte de la clase 1.</p>',images:[{file:cap1,x:0,y:500},{file:cap2,x:0,y:100},{file:'c'.repeat(64)+'.png',x:0,y:900}],files:[]},
  {id:'c2',number:2,date:'2026-12-09',title:'Clase 2',html:'',images:[],files:[{id:'a1.pptx',name:'Presentación.pptx'},{id:'a2.pdf',name:'Guía.pdf'},{id:'a3.pdf',name:'Guía.pdf'},{id:'x.pdf',name:'clase.md'},{id:'falta.pdf',name:'Perdido.pdf'}]},
 ]}];
 let pdfs=0;const pedidos=[];
 const nube=new NubeExport({dir,readBooks:()=>books,detect:()=>root,inline:c=>c.map(x=>({...x,inlined:true})),renderPdf:async payload=>{pdfs++;pedidos.push(payload);return Buffer.from('%PDF '+payload.classes[0].title);}});
 await nube.run();assert.ok(!fs.existsSync(path.join(root,'Facultad')),'apagado no copia nada');
 nube.configure({enabled:true});nube.stop();
 assert.equal(nube.status().pdf,false,'el PDF viene apagado');
 assert.equal(nube.status().pending,2);
 let s=await nube.run();
 assert.equal(s.error,'');assert.equal(s.pending,0);assert.equal(pdfs,0,'sin PDF por defecto');
 const materia=path.join(root,'Facultad','Cálculo'),c1=path.join(materia,'2026-12-02 - Clase 1'),c2=path.join(materia,'2026-12-09 - Clase 2');
 assert.deepEqual(fs.readdirSync(materia).sort(),['2026-12-02 - Clase 1','2026-12-09 - Clase 2'],'solo una carpeta por clase');
 assert.deepEqual(fs.readdirSync(c1).sort(),['Captura 1.jpg','Captura 2.png','clase.md']);
 assert.equal(leer(c1,'Captura 1.jpg'),'imagen de arriba','las capturas se numeran de arriba hacia abajo');
 const md1=leer(c1,'clase.md');
 assert.match(md1,/^---\nmateria: "Cálculo"\nclase: 1\n/);
 assert.match(md1,/capturas:\n  - "Captura 1\.jpg"\n  - "Captura 2\.png"/);
 assert.match(md1,/## Capturas\n\n!\[Captura 1\]\(Captura%201\.jpg\)\n!\[Captura 2\]\(Captura%202\.png\)/);
 assert.match(md1,/Apunte de la clase 1\./);
 assert.ok(s.warnings.some(w=>w.includes('Falta una captura')));
 assert.deepEqual(fs.readdirSync(c2).sort(),['Guía (2).pdf','Guía.pdf','Presentación.pptx','clase.md']);
 const md2=leer(c2,'clase.md');
 assert.match(md2,/adjuntos:\n  - "Presentación\.pptx"\n  - "Guía\.pdf"\n  - "Guía \(2\)\.pdf"/);
 assert.match(md2,/- \[Presentación\.pptx\]\(Presentaci%C3%B3n\.pptx\)/);
 assert.match(md2,/Sin apuntes escritos en esta clase/);
 assert.equal(leer(c2,'Guía (2).pdf'),'Otro con el mismo nombre');
 assert.ok(s.warnings.some(w=>w.includes('Perdido.pdf')));

 // Sin cambios: no reescribe.
 const antes=fs.statSync(path.join(c1,'clase.md')).mtimeMs;
 await nube.run();assert.equal(fs.statSync(path.join(c1,'clase.md')).mtimeMs,antes);

 // PDF opcional: al prenderlo se agrega clase.pdf en cada carpeta; al apagarlo se quita.
 nube.configure({pdf:true});nube.stop();assert.equal(nube.status().pending,2);
 await nube.run();assert.equal(pdfs,2);
 assert.equal(leer(c1,'clase.pdf'),'%PDF Clase 1');assert.ok(pedidos.every(p=>p.name==='Cálculo'&&p.classes[0].inlined));
 nube.configure({pdf:false});nube.stop();await nube.run();
 assert.ok(!fs.existsSync(path.join(c1,'clase.pdf')));assert.ok(fs.existsSync(path.join(c1,'clase.md')));

 // Cambia el título: la carpeta se renombra y no quedan restos; lo que agregaste a mano no se toca.
 fs.writeFileSync(path.join(materia,'Mis notas aparte.txt'),'no tocar');
 books[0].classes[1].title='Límites';
 await nube.run();
 const nuevo=path.join(materia,'2026-12-09 - Clase 2 - Límites');
 assert.equal(leer(nuevo,'Guía.pdf'),'PDF del profe');assert.ok(!fs.existsSync(c2),'quita la carpeta vieja vacía');
 assert.equal(leer(materia,'Mis notas aparte.txt'),'no tocar');

 // Borrar una clase en Anotador no borra su copia; si se borra en la nube, se vuelve a copiar.
 books[0].classes=books[0].classes.slice(1);await nube.run();assert.ok(fs.existsSync(path.join(c1,'clase.md')));
 fs.unlinkSync(path.join(nuevo,'Presentación.pptx'));assert.equal(nube.status().pending,1);
 await nube.run();assert.ok(fs.existsSync(path.join(nuevo,'Presentación.pptx')));

 // El estado se conserva al reabrir.
 const otra=new NubeExport({dir,readBooks:()=>books,detect:()=>root,renderPdf:async()=>Buffer.from('x')});
 assert.equal(otra.status().enabled,true);assert.equal(otra.status().pending,0);otra.stop();
 assert.throws(()=>nube.configure({root:path.join(root,'no-existe')}),/no existe/);
 console.log('PASS copia por carpeta');
}

// 4b. Las clases copiadas con el formato anterior (.md + .pdf sueltos y Adjuntos\) se pasan solas al nuevo.
{
 const dir=fresh('migra'),root=fresh('migra-raiz');
 fs.mkdirSync(path.join(dir,'attachments'));fs.writeFileSync(path.join(dir,'attachments','p.pptx'),'ppt');
 const materia=path.join(root,'Facultad','Cálculo'),viejos=['2026-12-10 - Clase 1.md','2026-12-10 - Clase 1.pdf','Adjuntos/2026-12-10 - Clase 1/Derivadas.pptx'];
 for(const f of viejos){fs.mkdirSync(path.dirname(path.join(materia,f)),{recursive:true});fs.writeFileSync(path.join(materia,f),'viejo');}
 fs.writeFileSync(path.join(dir,'nube-export.json'),JSON.stringify({enabled:true,root:'',classes:{c:{hash:'formato-viejo',files:viejos.map(f=>path.join('Facultad','Cálculo',f))}}}));
 const books=[{id:'b',name:'Cálculo',classes:[{id:'c',number:1,date:'2026-12-10',title:'Clase 1',html:'<p>Derivadas</p>',images:[],files:[{id:'p.pptx',name:'Derivadas.pptx'}]}]}];
 const nube=new NubeExport({dir,readBooks:()=>books,detect:()=>root});nube.stop();
 assert.equal(nube.status().pending,1);await nube.run();
 assert.deepEqual(fs.readdirSync(materia),['2026-12-10 - Clase 1']);
 assert.deepEqual(fs.readdirSync(path.join(materia,'2026-12-10 - Clase 1')).sort(),['Derivadas.pptx','clase.md']);
 console.log('PASS migración del formato anterior');
}

// 5. Sin carpeta de Nextcloud: no se puede activar y avisa.
{
 const dir=fresh('sin');const nube=new NubeExport({dir,readBooks:()=>[],detect:()=>''});
 assert.throws(()=>nube.configure({enabled:true}),/Nextcloud/);
 console.log('PASS sin Nextcloud');
}

// 6. Un error al generar un PDF no frena las demás clases.
{
 const dir=fresh('pdf'),root=fresh('pdf-raiz');
 const books=[{id:'b',name:'Física',classes:[{id:'x',number:1,date:'2026-01-01',title:'Mala',html:'',images:[],files:[]},{id:'y',number:2,date:'2026-01-08',title:'Buena',html:'<p>ok</p>',images:[],files:[]}]}];
 const nube=new NubeExport({dir,readBooks:()=>books,detect:()=>root,renderPdf:async p=>{if(p.classes[0].id==='x')throw Error('falló el PDF');return Buffer.from('ok');}});
 nube.configure({enabled:true,pdf:true});nube.stop();
 const s=await nube.run();
 assert.ok(s.warnings.some(w=>w.includes('falló el PDF')));
 assert.ok(fs.existsSync(path.join(root,'Facultad','Física','2026-01-08 - Clase 2 - Buena','clase.pdf')));
 assert.equal(s.pending,1,'la clase con error queda pendiente para reintentar');
 console.log('PASS errores');
}
})().catch(e=>{console.error(e);process.exit(1);});
