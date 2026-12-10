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

// 4. Copia completa, sin reescribir lo que no cambió, renombres y borrados.
{
 const dir=fresh('datos'),root=fresh('mi-nube');
 fs.mkdirSync(path.join(dir,'attachments'));
 fs.writeFileSync(path.join(dir,'attachments','a1.pptx'),'PPT de la clase');
 fs.writeFileSync(path.join(dir,'attachments','a2.pdf'),'PDF del profe');
 let books=[{id:'b1',name:'Tecnología e Innovación',day:2,classes:[
  {id:'c1',number:1,date:'2026-12-02',title:'Clase 1',html:'<p>Apunte de la clase 1.</p>',images:[{file:'x.png',x:0,y:0}],files:[]},
  {id:'c2',number:2,date:'2026-12-09',title:'Clase 2',html:'',images:[],files:[{id:'a1.pptx',name:'Presentación.pptx'},{id:'a2.pdf',name:'Guía.pdf'},{id:'falta.pdf',name:'Perdido.pdf'}]},
 ]}];
 let pdfs=0;const pedidos=[];
 const nube=new NubeExport({dir,readBooks:()=>books,detect:()=>root,inline:c=>c.map(x=>({...x,inlined:true})),renderPdf:async payload=>{pdfs++;pedidos.push(payload);return Buffer.from('%PDF '+payload.classes[0].title+' '+payload.classes[0].html);}});
 assert.equal(nube.status().enabled,false);
 await nube.run();assert.ok(!fs.existsSync(path.join(root,'Facultad')),'apagado no copia nada');
 nube.configure({enabled:true});nube.stop();
 assert.equal(nube.status().pending,2);
 let s=await nube.run();
 assert.equal(s.error,'');assert.equal(s.pending,0);
 const materia=path.join(root,'Facultad','Tecnología e Innovación');
 assert.deepEqual(fs.readdirSync(materia).sort(),['2026-12-02 - Clase 1.md','2026-12-02 - Clase 1.pdf','2026-12-09 - Clase 2.md','2026-12-09 - Clase 2.pdf','Adjuntos']);
 const md1=leer(materia,'2026-12-02 - Clase 1.md');
 assert.match(md1,/^---\nmateria: "Tecnología e Innovación"\nclase: 1\n/);
 assert.match(md1,/fecha: "2026-12-02"/);assert.match(md1,/adjuntos: \[\]/);assert.match(md1,/capturas: 1/);
 assert.match(md1,/Apunte de la clase 1\./);assert.match(md1,/1 captura; se ven en el PDF/);
 const md2=leer(materia,'2026-12-09 - Clase 2.md');
 assert.match(md2,/adjuntos:\n  - "Adjuntos\/2026-12-09 - Clase 2\/Presentación\.pptx"\n  - "Adjuntos\/2026-12-09 - Clase 2\/Guía\.pdf"/);
 assert.match(md2,/Sin apuntes escritos en esta clase/,'una clase solo con PPT igual se copia');
 assert.equal(leer(materia,'Adjuntos','2026-12-09 - Clase 2','Presentación.pptx'),'PPT de la clase');
 assert.equal(leer(materia,'Adjuntos','2026-12-09 - Clase 2','Guía.pdf'),'PDF del profe');
 assert.ok(s.warnings.some(w=>w.includes('Perdido.pdf')),'avisa del adjunto que falta');
 assert.ok(pedidos.every(p=>p.name==='Tecnología e Innovación'&&p.classes[0].inlined),'el PDF recibe capturas en línea');
 assert.equal(pdfs,2);

 // Sin cambios: no vuelve a generar ni a escribir.
 const antes=fs.statSync(path.join(materia,'2026-12-02 - Clase 1.md')).mtimeMs;
 s=await nube.run();assert.equal(pdfs,2);assert.equal(fs.statSync(path.join(materia,'2026-12-02 - Clase 1.md')).mtimeMs,antes);

 // Cambia el título: se reemplazan solo los archivos de esa clase.
 fs.writeFileSync(path.join(materia,'Mis notas aparte.txt'),'no tocar');
 books[0].classes[1].title='Inteligencia artificial';
 await nube.run();
 const nuevo='2026-12-09 - Clase 2 - Inteligencia artificial';
 assert.ok(fs.existsSync(path.join(materia,nuevo+'.md'))&&fs.existsSync(path.join(materia,nuevo+'.pdf')));
 assert.ok(!fs.existsSync(path.join(materia,'2026-12-09 - Clase 2.md'))&&!fs.existsSync(path.join(materia,'2026-12-09 - Clase 2.pdf')));
 assert.ok(!fs.existsSync(path.join(materia,'Adjuntos','2026-12-09 - Clase 2')),'quita la carpeta vieja de adjuntos vacía');
 assert.equal(leer(materia,'Adjuntos',nuevo,'Guía.pdf'),'PDF del profe');
 assert.equal(leer(materia,'Mis notas aparte.txt'),'no tocar');
 assert.equal(pdfs,3);

 // Borrar una clase o un cuaderno en Anotador no borra su copia.
 books[0].classes=books[0].classes.slice(1);
 await nube.run();assert.ok(fs.existsSync(path.join(materia,'2026-12-02 - Clase 1.md')));

 // Si alguien borra un archivo de la nube, se vuelve a copiar.
 fs.unlinkSync(path.join(materia,nuevo+'.pdf'));
 assert.equal(nube.status().pending,1);await nube.run();assert.ok(fs.existsSync(path.join(materia,nuevo+'.pdf')));

 // El estado se conserva al reabrir.
 const otra=new NubeExport({dir,readBooks:()=>books,detect:()=>root,renderPdf:async()=>Buffer.from('x')});
 assert.equal(otra.status().enabled,true);assert.equal(otra.status().pending,0);otra.stop();

 // Carpeta elegida que no existe.
 assert.throws(()=>nube.configure({root:path.join(root,'no-existe')}),/no existe/);
 console.log('PASS copia');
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
 nube.configure({enabled:true});nube.stop();
 const s=await nube.run();
 assert.ok(s.warnings.some(w=>w.includes('falló el PDF')));
 assert.ok(fs.existsSync(path.join(root,'Facultad','Física','2026-01-08 - Clase 2 - Buena.pdf')));
 assert.equal(s.pending,1,'la clase con error queda pendiente para reintentar');
 console.log('PASS errores');
}
})().catch(e=>{console.error(e);process.exit(1);});
