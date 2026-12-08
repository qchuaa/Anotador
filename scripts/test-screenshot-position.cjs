const {_electron}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'capture-position-'));
 const html=Array.from({length:95},(_,i)=>`<p>Línea ${i+1}: apuntes para escribir y pegar capturas en una hoja larga.</p>`).join('');
 fs.writeFileSync(path.join(dir,'notes.json'),JSON.stringify([{id:'b',name:'Prueba',day:1,classes:[{id:'c',title:'Clase',number:1,date:'2026-12-01',html,images:[],files:[]}]}]));
 const app=await _electron.launch(process.argv[2]?{executablePath:path.resolve(process.argv[2]),args:['--user-data-dir='+dir]}:{args:[path.resolve('.'),'--user-data-dir='+dir]});
 try{
  const page=await app.firstWindow();await page.locator('.card').click();await page.locator('.open-class').click();
  const paragraph=page.locator('.editor p').nth(65);await paragraph.scrollIntoViewIfNeeded();
  const expected=await paragraph.evaluate(el=>{el.closest('.editor').focus({preventScroll:true});const range=document.createRange();range.selectNodeContents(el);range.collapse(false);getSelection().removeAllRanges();getSelection().addRange(range);return el.getBoundingClientRect().bottom-document.querySelector('.paper').getBoundingClientRect().top;});
  const image=fs.readFileSync('src/assets/anotador.png').toString('base64');
  await page.locator('.editor').evaluate((ed,data)=>{const dt=new DataTransfer();dt.items.add(new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],'capture.png',{type:'image/png'}));ed.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));},image);
  await page.locator('.shot-move').waitFor();
  const initial=await page.evaluate(()=>({y:lesson.images[0].y,w:lesson.images[0].w,h:lesson.images[0].h,scroll:scrollY}));
  assert.ok(initial.y>2000);assert.ok(Math.abs(initial.y-expected)<12);assert.ok(initial.scroll>1500);assert.ok(Math.abs(initial.w-initial.h)<3,'square screenshot retains proportions');
  // The image is under full-width paragraphs, but its controls remain reachable.
  await page.locator('.shot-move').scrollIntoViewIfNeeded();const handle=await page.locator('.shot-move').boundingBox();
  await page.mouse.move(handle.x+handle.width/2,handle.y+handle.height/2);await page.mouse.down();await page.mouse.move(handle.x+handle.width/2+40,handle.y+handle.height/2+65,{steps:8});await page.mouse.up();
  const moved=await page.evaluate(()=>({...lesson.images[0]}));assert.ok(moved.y>initial.y+55);
  await page.locator('.shot-resize').scrollIntoViewIfNeeded();
  const grip=await page.locator('.shot-resize').boundingBox();await page.mouse.move(grip.x+12,grip.y+12);await page.mouse.down();await page.mouse.move(grip.x+65,grip.y+55,{steps:8});await page.mouse.up();
  await page.waitForFunction(()=>lesson.images[0].w>390);
  await page.evaluate(()=>saveChain);await page.reload();await page.locator('.card').click();await page.locator('.open-class').click();
  assert.ok(await page.locator('.shot').evaluate(el=>parseFloat(el.style.top)>2000));
  await page.locator('.shot-move').click();await page.keyboard.press('Backspace');assert.equal(await page.locator('.shot').count(),0);assert.equal(await page.locator('.shot-tools').count(),0);
  assert.equal(await page.locator('.editor p').count(),95);
  console.log('PASS: paste at scrolled caret, natural proportions, drag/resize above text, persisted coordinates, reselect and Backspace without changing text.');
 }finally{await app.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
