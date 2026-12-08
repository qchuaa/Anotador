// Cuando la sincronización quita algo que se borró de Notion, la ventana lo saca de la pantalla
// y un guardado viejo de la ventana no lo vuelve a escribir.
const { _electron } = require('playwright');
const assert = require('node:assert/strict'),fs = require('node:fs'),os = require('node:os'),path = require('node:path');
(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'anotador-removed-ui-'));
  const lesson = (id, number) => ({id, number, title:'Clase '+number, date:'2026-11-1'+number,html:'<p>Apunte</p>',images:[],files:[]});
  fs.writeFileSync(path.join(profile,'notes.json'), JSON.stringify([
    {id:'a',name:'Medio ambiente',day:1,classes:[lesson('a1',1),lesson('a2',2)]},
    {id:'b',name:'Historia',day:2,classes:[lesson('b1',1)]}
  ]));
  const app = await _electron.launch(process.argv[2]
    ? {executablePath:path.resolve(process.argv[2]),args:['--user-data-dir='+profile]}
    : {args:[path.resolve('.'),'--user-data-dir='+profile]});
  try {
    const page = await app.firstWindow();
    const errors=[]; page.on('pageerror',e=>errors.push(e.message));
    await page.locator('.card[data-id="a"]').click();
    await page.locator('.open-class[data-id="a2"]').click();
    await page.locator('.editor').fill('Escribiendo en la clase que se borró en otra PC');
    // Simulate what the sync does after finding the class in Notion's trash.
    const send=(ids,message)=>app.evaluate(({BrowserWindow},data)=>{BrowserWindow.getAllWindows()[0].webContents.send('booksRemoved',data);},{ids,message});
    await send(['a2'],'La clase «Clase 2» de «Medio ambiente» se borró de Notion, así que también se quitó de esta PC.');
    await page.waitForFunction(()=>document.querySelector('h1')?.textContent==='Medio ambiente'&&document.querySelectorAll('.class-row').length===1);
    assert.match(await page.locator('#toast').innerText(),/se quitó de esta PC/);
    await send(['a','a1'],'El cuaderno «Medio ambiente» se borró de Notion, así que también se quitó de esta PC.');
    await page.waitForFunction(()=>document.querySelector('h1')?.textContent==='Mis cuadernos');
    assert.deepEqual(await page.locator('nav button').allTextContents(),['▤ Historia']);
    assert.deepEqual(errors,[]);
    console.log('PASS: removed class closes and leaves its notebook, removed notebook goes back home and leaves the sidebar.');
  } finally { await app.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
