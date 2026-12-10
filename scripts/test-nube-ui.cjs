// Prueba con Electron: node scripts/test-nube-ui.cjs [Anotador.exe]
// Activa la copia en Mi nube desde Ajustes y comprueba .md, PDF real y adjuntos, sin tocar la nube real.
const {_electron}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
(async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'anotador-nube-ui-'));
 const profile=path.join(tmp,'perfil'),appData=path.join(tmp,'appdata'),nube=path.join(tmp,'Mi nube');
 for(const d of [profile,path.join(profile,'attachments'),path.join(appData,'Nextcloud'),nube])fs.mkdirSync(d,{recursive:true});
 // Configuración falsa del cliente de Nextcloud que apunta a una carpeta temporal.
 fs.writeFileSync(path.join(appData,'Nextcloud','nextcloud.cfg'),'[Accounts]\n0\\FoldersWithPlaceholders\\1\\localPath='+nube.replace(/\\/g,'/')+'/\n');
 fs.writeFileSync(path.join(profile,'attachments','p1.pdf'),'%PDF-1.4 material del profe');
 fs.writeFileSync(path.join(profile,'notes.json'),JSON.stringify([{id:'b',name:'Tecnología e Innovación',day:2,classes:[
  {id:'c1',number:1,title:'Clase 1',date:'2026-12-02',html:'<h2>Innovación abierta</h2><p>Apunte de <b>prueba</b>.</p><ul><li>Modelo de Chesbrough</li></ul>',images:[],files:[{id:'p1.pdf',name:'Teórico 1.pdf'}]}]}]));
 const env={...process.env,APPDATA:appData};
 const app=await _electron.launch(process.argv[2]?{executablePath:path.resolve(process.argv[2]),args:['--user-data-dir='+profile],env}:{args:[path.resolve('.'),'--user-data-dir='+profile],env});
 try{
  const page=await app.firstWindow(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.locator('.card').waitFor();
  await page.waitForFunction(()=>document.querySelector('#nube-settings').textContent.includes('apagado'));
  await page.locator('#nube-settings').click();await page.locator('#nube-dialog').waitFor({state:'visible'});
  assert.equal(path.normalize(await page.locator('#nube-folder').inputValue()),path.normalize(nube));
  assert.match(await page.locator('#nube-folder-hint').textContent(),/Nextcloud/);
  assert.ok(!fs.existsSync(path.join(nube,'Facultad')),'apagado por defecto: no copia nada');
  await page.locator('#nube-enabled').check();
  const materia=path.join(nube,'Facultad','Tecnología e Innovación'),base=path.join(materia,'2026-12-02 - Clase 1');
  for(let i=0;i<100&&!fs.existsSync(base+'.pdf');i++)await page.waitForTimeout(200);
  const md=fs.readFileSync(base+'.md','utf8');
  assert.match(md,/materia: "Tecnología e Innovación"/);assert.match(md,/^### Innovación abierta$/m);assert.match(md,/Apunte de \*\*prueba\*\*\./);
  assert.match(md,/- "Adjuntos\/2026-12-02 - Clase 1\/Teórico 1\.pdf"/);
  assert.equal(fs.readFileSync(path.join(materia,'Adjuntos','2026-12-02 - Clase 1','Teórico 1.pdf'),'utf8'),'%PDF-1.4 material del profe');
  const pdf=fs.readFileSync(base+'.pdf');assert.equal(pdf.subarray(0,5).toString(),'%PDF-');assert.ok(pdf.length>3000,'PDF real generado por la app');
  await page.waitForFunction(()=>document.querySelector('#nube-settings').textContent.includes('al día'));
  await page.screenshot({path:path.join(tmp,'nube-ajustes.png')});
  // Al editar la clase y copiar de nuevo, la copia refleja el cambio.
  await page.locator('#nube-close').click();await page.locator('.card').click();await page.locator('.open-class').click();
  await page.locator('.editor').fill('Apunte editado. Texto agregado al final.');
  await page.evaluate(()=>{capture();return saveChain;});
  await page.locator('#nube-settings').click();await page.locator('#nube-run').click();
  for(let i=0;i<50&&!fs.readFileSync(base+'.md','utf8').includes('Texto agregado al final');i++)await page.waitForTimeout(200);
  assert.match(fs.readFileSync(base+'.md','utf8'),/Texto agregado al final/);
  assert.deepEqual(errors,[]);
  console.log('PASS copia en Mi nube desde la app ('+path.join(tmp,'nube-ajustes.png')+')');
 }finally{await app.close();}
})().catch(e=>{console.error(e);process.exit(1);});
