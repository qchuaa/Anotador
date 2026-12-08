// Ejecuta todas las pruebas de scripts/ una por una.
// Uso: node scripts/run-tests.cjs [ruta/a/Anotador.exe]
// Sin argumento prueba el código fuente con Electron. Con la ruta del .exe
// empaquetado prueba esa compilación y además verifica el app.asar.
const {spawnSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),exe=process.argv[2]&&path.resolve(process.argv[2]);
if(exe&&!fs.existsSync(exe)){console.error('No existe el ejecutable: '+exe);process.exit(1);}
const runs=fs.readdirSync(__dirname).filter(f=>/^test-.*\.cjs$/.test(f)).sort().map(f=>[f,exe?[exe]:[]]);
const asar=exe&&path.join(path.dirname(exe),'resources','app.asar');
if(asar)runs.push(['check-package.cjs',[asar]]);
const failed=[];let skipped=0;
for(const [file,args] of runs){
  const start=Date.now();console.log('\n▶ '+file);
  const r=spawnSync(process.execPath,[path.join(__dirname,file),...args],{cwd:root,stdio:'inherit',timeout:5*60*1000});
  const ok=r.status===0&&!r.signal;console.log((ok?'✔ ':'✘ ')+file+' ('+((Date.now()-start)/1000).toFixed(1)+' s)');
  if(!ok)failed.push(file);
}
if(!asar){skipped=1;console.log('\n(check-package.cjs se omite: necesita el .exe compilado; usá npm run test:packaged)');}
console.log('\n'+(runs.length-failed.length)+' de '+runs.length+' pruebas pasaron'+(skipped?', '+skipped+' omitida':'')+'.');
if(failed.length){console.error('Fallaron: '+failed.join(', '));process.exit(1);}
