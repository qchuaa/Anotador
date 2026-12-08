const $=s=>document.querySelector(s), days=['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];
let books=[],book=null,lesson=null,selected=null,selection=null,saveChain=Promise.resolve();
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=d=>new Date(d+'T12:00:00').toLocaleDateString('es-AR',{day:'numeric',month:'long'});
const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
function toast(t){$('#toast').textContent=t;$('#toast').style.display='block';setTimeout(()=>$('#toast').style.display='none',5000)}
function save(){const snapshot=JSON.parse(JSON.stringify(books));$('#status').textContent='Guardando…';saveChain=saveChain.catch(()=>{}).then(()=>api.save(snapshot)).then(()=>$('#status').textContent='✓ Guardado en tu notebook').catch(e=>{ $('#status').textContent='Error al guardar';toast(e.message) });return saveChain}
function nav(){document.querySelector('nav').innerHTML=books.map(b=>`<button data-id="${b.id}">▤ ${esc(b.name)}</button>`).join('');document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>openBook(books.find(x=>x.id===b.dataset.id)))}
async function modal(title,fields,submit,confirmLabel='Guardar'){$('#confirm').textContent=confirmLabel;$('#modal-title').textContent=title;$('#fields').innerHTML=fields;$('#modal').returnValue='';$('#modal').showModal();$('#modal').onclose=()=>{if($('#modal').returnValue==='ok')submit()}}
function home(){document.body.classList.remove('lesson-open');book=lesson=null;nav();$('#crumb').textContent='Mi espacio / Cuadernos';$('#content').innerHTML=`<span style="font-size:42px">▧</span><h1>Mis cuadernos</h1><p class="subtitle">Un lugar para lo que aprendés, clase a clase.</p><div class="row"><h2>Tus materias</h2><button id="add">＋ Nuevo cuaderno</button></div><div class="grid">${books.map((b,i)=>`<button class="card" data-id="${b.id}"><div class="cover" style="background:${['#e8eee6','#eee8e1','#e7eaf1'][i%3]}">${['∑','↗','▥'][i%3]}</div><div class="card-body"><h3>${esc(b.name)}</h3><span class="tag">${days[b.day]}${Number(b.day)===new Date().getDay()?' · Hoy':''}</span><p><small>${b.classes.length} clases</small></p></div></button>`).join('')}</div>${books.length?'':'<p class="subtitle">Creá tu primer cuaderno y elegí el día de cursada.</p>'}`;$('#add').onclick=newBook;document.querySelectorAll('.card').forEach(c=>c.onclick=()=>openBook(books.find(b=>b.id===c.dataset.id)))}
function newBook(){modal('Nuevo cuaderno','<label>Materia</label><input id="name" placeholder="Ej. Cálculo" required maxlength="80"><label>Día de cursada</label><select id="day">'+days.map((d,i)=>`<option value="${i}" ${i===1?'selected':''}>${d}</option>`).join('')+'</select>',()=>{if(!$('#name').value.trim())return toast('Escribí el nombre de la materia');books.push({id:crypto.randomUUID(),name:$('#name').value.trim(),day:Number($('#day').value),classes:[]});save();home()})}
function openBook(b){document.body.classList.remove('lesson-open');numberClasses(b);book=b;lesson=null;nav();$('#crumb').textContent='Cuadernos / '+b.name;$('#content').innerHTML=`<span style="font-size:40px">▤</span><h1>${esc(b.name)}</h1><p class="subtitle">Todos los ${days[b.day].toLowerCase()} · ${b.classes.length} clases</p><div class="row"><h2>Clases</h2><div>${downloadControl('book')} <button id="delete-book">Borrar cuaderno</button> <button id="edit">Editar materia</button> <button class="primary" id="newclass">＋ Nueva clase</button></div></div>${b.classes.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(c=>`<div class="class-row"><button class="open-class" data-id="${c.id}">▱ &nbsp; ${esc(classLabel(c))}</button><small>${date(c.date)}</small><button class="delete-class" data-id="${c.id}" aria-label="Borrar ${esc(classLabel(c))}">Borrar</button></div>`).join('')||'<p class="subtitle">Tu próxima clase empieza con una hoja en blanco.</p>'}`;$('#newclass').onclick=()=>{const d=new Date();d.setDate(d.getDate()+((b.day-d.getDay()+7)%7));if(b.classes.length){const last=b.classes.reduce((a,c)=>a.date>c.date?a:c);const next=new Date(last.date+'T12:00:00');next.setDate(next.getDate()+7);if(next>d)d.setTime(next.getTime())}modal('Nueva clase',`<label>Fecha</label><input type="date" id="date" value="${iso(d)}"><label>Título</label><input id="name" value="Clase ${nextClassNumber(b)}">`,()=>{if(!$('#date').value)return toast('Elegí una fecha');const c={id:crypto.randomUUID(),number:nextClassNumber(b),date:$('#date').value,title:$('#name').value||'Clase',html:'',images:[],files:[]};b.classes.push(c);save();openLesson(c)})};$('#edit').onclick=()=>modal('Editar materia',`<label>Nombre</label><input id="name" value="${esc(b.name)}"><label>Día</label><select id="day">${days.map((d,i)=>`<option value="${i}" ${i===b.day?'selected':''}>${d}</option>`).join('')}</select>`,()=>{b.name=$('#name').value.trim()||b.name;b.day=Number($('#day').value);save();openBook(b)});bindDownload('book',b,null);$('#delete-book').onclick=()=>deleteBook(b);document.querySelectorAll('.delete-class').forEach(x=>x.onclick=()=>deleteLesson(b,b.classes.find(c=>c.id===x.dataset.id)));document.querySelectorAll('.open-class').forEach(x=>x.onclick=()=>openLesson(b.classes.find(c=>c.id===x.dataset.id)))}
function capture(){if(lesson&&$('.editor')){lesson.html=$('.editor').innerHTML;lesson.layoutWidth=$('.paper').clientWidth;save()}}
function openLesson(c){document.body.classList.add('lesson-open');clearTimeout(window.correctTimer);lesson=c;selected=null;selection=null;$('#crumb').textContent=book.name+' / '+date(c.date);$('#content').innerHTML=`<div class="lesson-actions"><button id="back">← Clases</button><div class="lesson-action-buttons"><button id="import-word" title="Agregar un Word editable al final de esta clase">↑ Importar Word</button>${downloadControl('lesson')}<button id="delete-lesson">Borrar clase</button></div></div><input class="title-input" value="${esc(c.title)}"><small>Clase ${c.number} · ${days[new Date(c.date+'T12:00:00').getDay()]} ${date(c.date)}</small><div class="attachments"></div><div class="toolbar" role="toolbar" aria-label="Herramientas de edición"><button data-cmd="bold"><b>N</b></button><button data-cmd="italic"><i>I</i></button><button data-cmd="insertUnorderedList">• Lista</button><button data-cmd="insertOrderedList">1. Lista</button><button id="heading">Subtítulo</button><button data-cmd="undo">↶</button><button data-cmd="redo">↷</button><button id="attach">＋ PDF / PPT</button><button id="explain" title="Explicá el texto o la captura seleccionada con Ctrl + E" aria-keyshortcuts="Control+E"><span>✧ Explicar</span><kbd>Ctrl + E</kbd></button><button id="remove">Quitar captura</button></div><div class="paper"><div class="editor" contenteditable="true" spellcheck="true"></div></div><div class="hint">Arrastrá PDF, PowerPoint o Word sobre la hoja para cargarlos. Pegá capturas con Ctrl + V. Se pegan junto al cursor. Usá «Mover captura» para arrastrarlas y la esquina ↘ para cambiar el tamaño. Ctrl + E: explicar texto o captura seleccionada. Backspace: borrar la captura seleccionada.</div>`;$('.editor').innerHTML=c.html;prepareEditor();$('#back').onclick=()=>openBook(book);$('#delete-lesson').onclick=()=>deleteLesson(book,c);$('.title-input').oninput=e=>{c.title=e.target.value;save()};document.querySelectorAll('[data-cmd]').forEach(b=>{b.onmousedown=e=>e.preventDefault();b.onclick=()=>{if(b.dataset.cmd==='undo'||b.dataset.cmd==='redo'){editorUndo(b.dataset.cmd==='redo');}else{document.execCommand(b.dataset.cmd);}capture()}});$('#heading').onmousedown=e=>e.preventDefault();$('#heading').onclick=()=>{document.execCommand('formatBlock',false,'h2');capture()};$('.editor').oninput=()=>{cleanCorrectionMarks($('.editor'));hideCorrectionPopup();normalizeEditor();capture();clearTimeout(window.correctTimer);window.correctTimer=setTimeout(correct,650)};$('.editor').onkeyup=rememberSelection;$('.editor').onmouseup=rememberSelection;
 $('.editor').onpaste=e=>{const item=[...e.clipboardData.items].find(i=>i.type.startsWith('image/'));if(item){e.preventDefault();pasteScreenshot(c,item.getAsFile());}else{e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'));capture()}};
 $('#attach').onclick=async()=>{try{c.files.push(...await api.attach());files();save()}catch(e){toast(e.message)}};$('#remove').onclick=removeSelectedImage;$('#explain').onmousedown=e=>e.preventDefault();$('#explain').onclick=explain;bindDownload('lesson',book,c);$('#import-word').onclick=()=>importWord(c);files();renderImages()}
function files(){
 const current=lesson;
 $('.attachments').innerHTML=current.files.map(f=>`<span class="attachment-chip"><button data-file="${esc(f.id)}" title="${esc(f.name)}">▱ ${esc(f.name)}</button><button data-remove-file="${esc(f.id)}" title="Quitar material" aria-label="Quitar ${esc(f.name)}">×</button></span>`).join('');
 document.querySelectorAll('[data-file]').forEach(b=>b.onclick=async()=>{try{const error=await api.open(b.dataset.file);if(error)toast(error);}catch(e){toast(e.message);}});
 document.querySelectorAll('[data-remove-file]').forEach(b=>b.onclick=()=>{
  const file=current.files.find(f=>f.id===b.dataset.removeFile);if(!file)return;
  modal('Quitar material',`<p>¿Quitar <b>${esc(file.name)}</b> de esta clase?</p><p>El texto de la clase y el archivo original en tu PC se conservan.</p>`,()=>{current.files=current.files.filter(f=>f.id!==file.id);if(lesson===current)files();save();},'Quitar');
 });
}

function screenshotPosition(){
 const paper=$('.paper'),editor=$('.editor'),bounds=paper.getBoundingClientRect(),current=getSelection();
 let rect;
 if(current.rangeCount&&editor.contains(current.anchorNode)){
  const range=current.getRangeAt(0).cloneRange();range.collapse(false);rect=range.getClientRects()[0];
  if(!rect||!rect.height){const node=range.startContainer.nodeType===3?range.startContainer.parentElement:range.startContainer;rect=node===editor?null:node.getBoundingClientRect();}
 }
 const padding=parseFloat(getComputedStyle(editor).paddingLeft)||35;
 return {x:Math.max(0,rect?rect.left-bounds.left-paper.clientLeft:padding),y:Math.max(padding,rect?rect.bottom-bounds.top-paper.clientTop+8:Math.max(padding,($('.toolbar').getBoundingClientRect().bottom+16)-bounds.top))};
}
function pasteScreenshot(current,file){
 const paper=$('.paper'),position=screenshotPosition(),maxWidth=Math.max(100,paper.clientWidth-40);
 const reader=new FileReader();reader.onerror=()=>toast('No se pudo pegar la captura.');
 reader.onload=async()=>{
  const image=new Image();image.src=reader.result;try{await image.decode();}catch{toast('No se pudo leer la captura.');return;}
  if(!books.some(b=>b.classes.includes(current)))return;
  let file;try{({file}=await api.saveCapture(reader.result));}catch(e){toast('No se pudo guardar la captura.');return;}
  if(!books.some(b=>b.classes.includes(current)))return;
  const w=Math.min(350,maxWidth),h=Math.max(70,w*image.naturalHeight/image.naturalWidth);
  const im={id:crypto.randomUUID(),file,x:Math.min(position.x,Math.max(0,maxWidth+20-w)),y:position.y,w,h};
  current.images.push(im);
  if(lesson===current){selected=im.id;renderImages();}save();
 };
 reader.readAsDataURL(file);
}

const captureURL=im=>im.file?'anotador-captura://img/'+encodeURIComponent(im.file):(im.src||'');
function renderImages() {
  const current = lesson, paper = $('.paper');
  if (!current || !paper) return;
  const resizePaper = () => { if (lesson === current) paper.style.minHeight = Math.max(650,...current.images.map(im=>im.y+im.h+40))+'px'; };
  resizePaper();
  document.querySelectorAll('.shot,.shot-tools').forEach(el=>el.remove());
  for (const im of current.images) {
    const el = document.createElement('div');
    el.className = 'shot'+(selected===im.id?' selected':'');
    el.tabIndex = 0;
    el.setAttribute('role','img');
    el.setAttribute('aria-label','Captura. Arrastrá para mover. Ctrl + E para explicar. Backspace para borrar.');
    el.style.cssText = `left:${im.x}px;top:${im.y}px;width:${im.w}px;height:${im.h}px`;
    const pic=document.createElement('img');pic.src=captureURL(im);pic.alt='';el.append(pic);
    paper.append(el);
    const tools=document.createElement('div');tools.className='shot-tools'+(selected===im.id?' selected':'');
    tools.innerHTML='<button type="button" class="shot-move" title="Arrastrar para mover la captura" aria-label="Mover captura">⠿ Mover captura</button><button type="button" class="shot-resize" title="Arrastrar para cambiar el tamaño" aria-label="Cambiar tamaño de captura">↘</button>';
    const positionTools=()=>{tools.style.cssText=`left:${im.x}px;top:${im.y}px;width:${im.w}px;height:${im.h}px`;};
    positionTools();paper.append(tools);

    const select = () => {
      selected=im.id; selection=null;
      getSelection().removeAllRanges();
      document.querySelectorAll('.shot').forEach(x=>x.classList.toggle('selected',x===el));
      document.querySelectorAll('.shot-tools').forEach(x=>x.classList.toggle('selected',x===tools));
    };
    el.onfocus = select;
    const beginMove = e => {
      if(e.button!==0)return;
      select(); el.focus({preventScroll:true});
      const r=el.getBoundingClientRect();
      if(e.clientX>r.right-22 && e.clientY>r.bottom-22)return;
      e.preventDefault();
      const x=e.clientX,y=e.clientY,ox=im.x,oy=im.y;
      const target=e.currentTarget;target.setPointerCapture(e.pointerId);
      target.onpointermove=v=>{
        im.x=Math.max(0,Math.min(Math.max(0,paper.clientWidth-im.w),ox+v.clientX-x));
        im.y=Math.max(0,oy+v.clientY-y);
        el.style.left=im.x+'px';el.style.top=im.y+'px';positionTools();
        resizePaper();
      };
    };
    el.onpointerdown=beginMove;
    const move=tools.querySelector('.shot-move'),resize=tools.querySelector('.shot-resize');
    move.onpointerdown=beginMove;
    move.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();select();el.focus({preventScroll:true});}};
    resize.onpointerdown=e=>{
      if(e.button!==0)return;e.preventDefault();select();el.focus({preventScroll:true});resize.setPointerCapture(e.pointerId);
      const x=e.clientX,y=e.clientY,w=im.w,h=im.h;
      resize.onpointermove=v=>{im.w=Math.max(100,w+v.clientX-x);im.h=Math.max(70,h+v.clientY-y);el.style.width=im.w+'px';el.style.height=im.h+'px';positionTools();resizePaper();};
    };
    for(const control of [move,resize])control.onpointerup=control.onpointercancel=()=>{control.onpointermove=null;resizePaper();save();};
    const observer=new ResizeObserver(()=>{
      if(!el.isConnected || lesson!==current){observer.disconnect();return;}
      const w=el.offsetWidth,h=el.offsetHeight;
      if(w!==im.w || h!==im.h){im.w=w;im.h=h;positionTools();resizePaper();save();}
    });
    observer.observe(el);
    el.onpointerup=el.onpointercancel=()=>{el.onpointermove=null;resizePaper();save();};
  }
}
const corrections={plasmido:'plásmido',antibiotico:'antibiótico',calculo:'cálculo',fisica:'física',tambien:'también',ademas:'además',funcion:'función',ecuacion:'ecuación',derivacion:'derivación',integracion:'integración',limite:'límite',limites:'límites',matematicas:'matemáticas',teoria:'teoría',energia:'energía',aceleracion:'aceleración',definicion:'definición',numero:'número',numeros:'números',analisis:'análisis',estadistica:'estadística',distribucion:'distribución',probavilidad:'probabilidad',resivir:'recibir',nesesario:'necesario',ejemlo:'ejemplo',porq:'porque'};
async function correct() {
  const ed=$('.editor');
  if(!ed || document.activeElement!==ed || !getSelection().isCollapsed)return;
  cleanCorrectionMarks(ed);
  const snapshot=ed.innerHTML;
  const words=[...ed.textContent.matchAll(/[a-záéíóúüñ]{3,}/gi)].map(match=>match[0].toLowerCase());
  let suggested={};
  try { suggested=await api.spelling(words); } catch { /* Known corrections remain available offline. */ }
  if(!ed.isConnected || ed.innerHTML!==snapshot || document.activeElement!==ed || !getSelection().isCollapsed)return;
  const current=getSelection();
  if(!current.rangeCount || !ed.contains(current.anchorNode))return;
  const marker=document.createElement('span');
  marker.dataset.caret='true';
  current.getRangeAt(0).cloneRange().insertNode(marker);
  const walker=document.createTreeWalker(ed,NodeFilter.SHOW_TEXT);
  const nodes=[];
  while(walker.nextNode())nodes.push(walker.currentNode);
  for(const node of nodes){
    if(node.parentElement.closest('.correction,[data-keep-original],.ai-note,.docx-import,code,pre'))continue;
    const matches=[...node.data.matchAll(/[a-záéíóúüñ]+/gi)];
    for(const match of matches.reverse()){
      const original=match[0], end=match.index+original.length;
      // A word touching the caret is still being typed. Enter completes the previous block.
      if(end===node.length && (node.nextSibling===marker || node.nextSibling?.nodeType===3 && node.nextSibling.data))continue;
      const lower=original.toLowerCase();
      if(suggested[lower]===false || rejectedSpelling.has(lower))continue;
      let replacement=suggested[lower] || corrections[lower];
      if(!replacement || replacement===lower)continue;
      if(original===original.toUpperCase())replacement=replacement.toUpperCase();
      else if(original[0]===original[0].toUpperCase())replacement=replacement[0].toUpperCase()+replacement.slice(1);
      const range=document.createRange();range.setStart(node,match.index);range.setEnd(node,end);
      const span=document.createElement('span');span.className='correction';span.dataset.original=original;span.dataset.corrected=replacement;span.title='Escribiste «'+original+'» → «'+replacement+'»';span.textContent=replacement;
      range.deleteContents();range.insertNode(span);
    }
  }
  for(const block of ed.querySelectorAll('div,p')){
    if(block.closest('.ai-note,.docx-import') || block.querySelector('div,p'))continue;
    const text=block.textContent.trim();
    if(text.length>3 && /[A-ZÁÉÍÓÚÑ]/.test(text) && text===text.toUpperCase()){
      const heading=document.createElement('h2');while(block.firstChild)heading.append(block.firstChild);block.replaceWith(heading);
    }
  }
  const range=document.createRange();range.setStartBefore(marker);range.collapse(true);marker.remove();
  current.removeAllRanges();current.addRange(range);rememberSelection();capture();showCompletion(ed);
}

const completionWords=['aceleración','aproximación','características','coeficiente','conclusión','conocimiento','consecuencia','definición','demostración','derivada','distribución','ecuación','estadística','experimento','frecuencia','función','hipótesis','integración','matemáticas','movimiento','probabilidad','procedimiento','propiedades','representación','resultado','sistema','transformación','velocidad'];
let completion=null;
function showCompletion(editor){
  document.querySelector('#word-completion')?.remove();completion=null;
  const selection=getSelection();
  if(document.activeElement!==editor || !selection.isCollapsed || selection.anchorNode?.nodeType!==3)return;
  const node=selection.anchorNode,offset=selection.anchorOffset;
  const prefix=node.data.slice(0,offset).match(/[a-záéíóúüñ]{4,}$/i)?.[0];
  if(!prefix || /[a-záéíóúüñ]/i.test(node.data[offset]||''))return;
  const normalize=text=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  let word=completionWords.find(word=>normalize(word).startsWith(normalize(prefix)) && word.length>prefix.length);
  if(!word)return;
  if(prefix===prefix.toUpperCase())word=word.toUpperCase();
  else if(prefix[0]===prefix[0].toUpperCase())word=word[0].toUpperCase()+word.slice(1);
  completion={node,offset,start:offset-prefix.length,word};
  const hint=document.createElement('div');hint.id='word-completion';hint.textContent=word+' · → para completar';hint.setAttribute('role','status');editor.after(hint);
}

async function explain() {
  const c=lesson, editor=$('.editor'), btn=$('#explain');
  if(!c || !editor || !btn || btn.disabled)return;
  const img=c.images.find(i=>i.id===selected);
  const range=selection && editor.contains(selection.commonAncestorContainer) ? selection.cloneRange() : null;
  const text=range?.toString().trim();
  if(!img && !text)return toast('Seleccioná texto o una captura primero');
  btn.disabled=true;btn.textContent='✧ Preparando explicación…';
  try {
    const result=await api.explain(img?(img.file?{capture:img.file}:{image:img.src}):{text});
    if(lesson!==c || $('.editor')!==editor)return;
    const el=document.createElement('div');
    el.className='ai-note';el.textContent=result;
    if(img){
      if(!c.images.includes(img))return toast('La captura ya no está en esta clase.');
      insertImageExplanation(editor,img,el);
    }else if(range && !range.collapsed && editor.contains(range.commonAncestorContainer)){
      insertTextExplanation(editor,range,el);
    }else return toast('La selección cambió. Seleccioná el texto y volvé a pedir la explicación.');
    // Keep the explanation in the normal document flow, then continue in plain text.
    continueAfterNote(el);
    capture();
  }catch(e){toast(e.message)}finally{btn.disabled=false;btn.innerHTML='<span>✧ Explicar</span><kbd>Ctrl + E</kbd>';}
}
$('#home').onclick=home;$('#new').onclick=newBook;$('#settings').onclick=()=>modal('IA para tus apuntes','<p>Conectá OpenAI para explicar texto y capturas. La selección se envía al servicio al pulsar Explicar. Requiere Internet y una clave de API con saldo.</p><label>Clave de API</label><input id="key" type="password" placeholder="sk-…"><p class="hint">La clave se guarda cifrada en Windows.</p>',async()=>{if($('#key').value.trim()){await api.key($('#key').value.trim());toast('IA configurada')}});
api.load().then(data=>{books=data;books.forEach(numberClasses);home()}).catch(e=>toast('No se pudieron cargar tus apuntes. '+e.message));


function numberClasses(notebook) {
  const used = new Set(notebook.classes.map(item => item.number).filter(Number.isInteger));
  let candidate = 1;
  for (const item of notebook.classes) {
    if (Number.isInteger(item.number) && item.number > 0) continue;
    while (used.has(candidate)) candidate++;
    item.number = candidate;
    used.add(candidate++);
  }
}

function nextClassNumber(notebook) {
  numberClasses(notebook);
  return Math.max(0, ...notebook.classes.map(item => item.number)) + 1;
}

function classLabel(item) {
  const prefix = 'Clase ' + item.number;
  return item.title === prefix ? prefix : prefix + ' · ' + item.title;
}

function openToday(notebook, today) {
  capture();
  numberClasses(notebook);
  let current = notebook.classes.find(item => item.date === today);
  if (!current) {
    const number = nextClassNumber(notebook);
    current = {id:crypto.randomUUID(),number,date:today,title:'Clase '+number,html:'',images:[],files:[]};
    notebook.classes.push(current);
  }
  book = notebook;
  nav();
  save();
  openLesson(current);
  $('.editor').focus();
}

$('#today').onclick = () => {
  if (!books.length) {
    toast('Creá un cuaderno y elegí tu día de cursada para empezar.');
    newBook();
    return;
  }
  const now = new Date();
  const today = iso(now);
  const scheduled = books.filter(item => Number(item.day) === now.getDay());
  if (scheduled.length === 1) {
    openToday(scheduled[0], today);
    return;
  }
  const choices = scheduled.length ? scheduled : books;
  const message = scheduled.length ? 'Elegí la materia que estás cursando.' : 'Hoy no tenés materias programadas. Podés elegir un cuaderno para una clase extra.';
  modal('Clase de hoy · '+date(today), '<p>'+message+'</p><label>Materia</label><select id="today-subject">'+choices.map(item=>'<option value="'+item.id+'">'+esc(item.name)+'</option>').join('')+'</select>', () => {
    const notebook = choices.find(item => item.id === $('#today-subject').value);
    if (notebook) openToday(notebook, today);
  }, 'Abrir clase');
};

function confirmDelete(title, message, action) {
  modal(title, '<p>'+message+'</p><p>Esta acción no se puede deshacer.</p>', action, 'Borrar');
  $('#modal button[value="cancel"]').focus();
}

let deletionBusy=false;
function chooseDelete(notebook,item){
 if(deletionBusy)return;
 const title=item?'Borrar clase':'Borrar cuaderno';
 const name=item?classLabel(item):notebook.name;
 const localOnly=!!item?.notionLocalOnly;
 modal(title,'<p>¿Querés borrar <strong>'+esc(name)+'</strong>'+(item?'':' y sus '+notebook.classes.length+' clases')+'?</p><label for="delete-location">Dónde borrar</label><select id="delete-location"><option value="local">Solo en esta PC</option>'+(localOnly?'':'<option value="both">En esta PC y en Notion</option>')+'</select><p id="delete-details"></p><p>Los apuntes borrados de esta PC no se pueden recuperar desde la aplicación.</p>',()=>performDelete(notebook,item,$('#delete-location').value),'Borrar');
 const update=()=>{$('#delete-details').textContent=localOnly?'Esta copia es solo local y únicamente se puede borrar de esta PC.':$('#delete-location').value==='both'?(item?.notionLocalOnly?'Esta copia es solo local y no tiene página en Notion. Elegí Solo en esta PC.':(item?'La página de esta clase':'El cuaderno y todas sus subpáginas')+' se enviará a la papelera de Notion. En las otras PCs las copias ya descargadas se conservan.'):'La copia de Notion se conserva y puede volver a aparecer si pulsás Traer de Notion.';};
 $('#delete-location').onchange=update;update();$('#modal button[value="cancel"]').focus();
}
function deleteBook(notebook){chooseDelete(notebook,null);}
function deleteLesson(notebook,item){chooseDelete(notebook,item);}
async function performDelete(notebook,item,location){
 if(deletionBusy)return;deletionBusy=true;capture();clearTimeout(window.correctTimer);
 $('#content').inert=true;$('#sidebar').inert=true;$('#toggle-sidebar').disabled=true;
 try{
  await saveChain;
  const result=await api.deleteItem({bookId:notebook.id,classId:item?.id,location});
  books=result.books;selected=selection=null;
  const remaining=books.find(b=>b.id===notebook.id);if(item&&remaining)openBook(remaining);else home();
  toast(location==='both'?'Borrado de esta PC y enviado a la papelera de Notion.':'Borrado solo de esta PC.');
 }catch(e){toast('No se completó el borrado. '+e.message);}
 finally{deletionBusy=false;$('#content').inert=false;$('#sidebar').inert=document.body.classList.contains('sidebar-collapsed');$('#toggle-sidebar').disabled=false;refreshNotion();}
}

function clearImageSelection() {
  selected=null;
  document.querySelectorAll('.shot,.shot-tools').forEach(el=>el.classList.remove('selected'));
}

function rememberSelection() {
  const s=getSelection(), editor=$('.editor');
  if(!editor || !s.rangeCount || !editor.contains(s.anchorNode) || !editor.contains(s.focusNode))return;
  clearImageSelection();
  selection=s.getRangeAt(0).cloneRange();
}

function normalizeEditor() {
  const editor=$('.editor');
  if(!editor)return;
  const s=getSelection(), anchor=s.anchorNode, offset=s.anchorOffset;
  for(const node of [...editor.childNodes]) {
    if(node.nodeType===3 || (node.nodeType===1 && !/^(P|DIV|H[1-6]|UL|OL|BLOCKQUOTE)$/.test(node.tagName))) {
      const p=document.createElement('p');editor.insertBefore(p,node);p.append(node);
      if(node===anchor){s.collapse(node,Math.min(offset,node.textContent.length));}
    }
  }
}

function continueAfterNote(note) {
  let p=note.nextElementSibling;
  if(!p || p.tagName!=='P' || p.className || p.textContent.trim()) {
    p=document.createElement('p');p.append(document.createElement('br'));note.after(p);
  }
  clearImageSelection();
  const editor=$('.editor');editor.focus({preventScroll:true});
  const range=document.createRange();range.setStart(p,0);range.collapse(true);
  const s=getSelection();s.removeAllRanges();s.addRange(range);selection=range.cloneRange();
}

function prepareEditor() {
  const editor=$('.editor');
  // Older explanations saved image coordinates as huge margins. Remove those
  // margins and empty green blocks without changing the explanation text.
  editor.querySelectorAll('.ai-note').forEach(note=>{
    note.style.removeProperty('margin-top');
    if(!note.textContent.trim())note.remove();
  });
  cleanCorrectionMarks(editor);
  normalizeEditor();adaptImportedInk(editor);
  if(!editor.childNodes.length)editor.innerHTML='<p><br></p>';
  setupFileDrop($('.paper'));
  $('.paper').onpointerdown=e=>{
    if(e.target!==e.currentTarget)return;
    e.preventDefault();clearImageSelection();editor.focus({preventScroll:true});
    const range=document.createRange();range.selectNodeContents(editor);range.collapse(false);
    const s=getSelection();s.removeAllRanges();s.addRange(range);rememberSelection();
  };
  editor.addEventListener('keyup',()=>showCompletion(editor));
  editor.addEventListener('blur',()=>{document.querySelector('#word-completion')?.remove();completion=null;});
  installWordHistory(editor);
  editor.onkeydown=e=>{
    if(e.key==='Tab' && !e.ctrlKey && !e.altKey && !e.metaKey){e.preventDefault();document.execCommand('insertText',false,'\t');capture();return;}
    if(e.key==='ArrowRight' && completion && !e.shiftKey && !e.ctrlKey && !e.altKey){
      const current=getSelection(), item=completion;
      if(current.isCollapsed && current.anchorNode===item.node && current.anchorOffset===item.offset){
        e.preventDefault();const range=document.createRange();range.setStart(item.node,item.start);range.setEnd(item.node,item.offset);current.removeAllRanges();current.addRange(range);document.execCommand('insertText',false,item.word);capture();
      }
      document.querySelector('#word-completion')?.remove();completion=null;return;
    }
    document.querySelector('#word-completion')?.remove();completion=null;
    if(e.key!=='Enter' || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || e.isComposing)return;
    const s=getSelection();
    const node=s.anchorNode?.nodeType===3?s.anchorNode.parentElement:s.anchorNode;
    const note=node?.closest?.('.ai-note');
    if(note && editor.contains(note)){
      e.preventDefault();continueAfterNote(note);capture();
    }
  };
}

function removeSelectedImage() {
  if(!lesson || !selected)return;
  lesson.images=lesson.images.filter(im=>im.id!==selected);
  clearImageSelection();renderImages();save();
  $('.editor')?.focus({preventScroll:true});
}

document.addEventListener('pointerdown',e=>{
  if(!e.target.closest('.shot,.shot-tools,.toolbar'))clearImageSelection();
});

document.addEventListener('keydown',e=>{
  if(!lesson || !$('.editor') || document.querySelector('dialog[open]') || e.isComposing)return;
  if(e.target.closest('input,textarea,select'))return;
  if(e.ctrlKey && !e.altKey && !e.shiftKey && e.key.toLowerCase()==='e'){
    e.preventDefault();
    if(!e.repeat){if(!selected)rememberSelection();explain();}
  }else if((e.key==='Backspace' || e.key==='Delete') && selected && !e.ctrlKey && !e.altKey && !e.metaKey){
    e.preventDefault();removeSelectedImage();
  }
});

function insertTextExplanation(editor, range, note) {
  // Split at the END of the selection, preserving the remaining text and markup.
  // A Range ending on the editor itself already represents a block boundary.
  if(range.endContainer===editor){
    const insertion=range.cloneRange();insertion.collapse(false);insertion.insertNode(note);
    return;
  }
  let block=range.endContainer.nodeType===3?range.endContainer.parentElement:range.endContainer;
  while(block.parentElement!==editor)block=block.parentElement;
  const tail=document.createRange();
  tail.setStart(range.endContainer,range.endOffset);tail.setEndAfter(block);
  const remaining=tail.extractContents();
  block.after(note);
  if(remaining.textContent.trim() || remaining.querySelector('img'))note.after(remaining);
}

function insertImageExplanation(editor, img, note) {
  const paper=$('.paper');
  const bottom=paper.getBoundingClientRect().top+paper.clientTop+img.y+img.h;
  // Use the nearby document block, not the end of the document. Reserve only
  // the missing vertical space between that block and the bottom of the image.
  const next=[...editor.children].find(child=>child.getBoundingClientRect().bottom>=bottom);
  const anchor=document.createElement('div');anchor.className='image-explanation';
  anchor.append(note);editor.insertBefore(anchor,next||null);
  while(note.getBoundingClientRect().top>bottom+12 && anchor.previousElementSibling){
    editor.insertBefore(anchor,anchor.previousElementSibling);
  }
  const gap=Math.max(0,bottom+12-note.getBoundingClientRect().top);
  if(gap)anchor.style.paddingTop=gap+'px';
}

function setSidebarCollapsed(collapsed) {
  document.body.classList.toggle('sidebar-collapsed',collapsed);
  $('#sidebar').inert=collapsed;
  const button=$('#toggle-sidebar');
  button.setAttribute('aria-expanded',String(!collapsed));
  button.title=collapsed?'Mostrar panel lateral':'Ocultar panel lateral';
  button.setAttribute('aria-label',button.title);
  localStorage.setItem('sidebar-collapsed',String(collapsed));
}
$('#toggle-sidebar').onclick=()=>setSidebarCollapsed(!document.body.classList.contains('sidebar-collapsed'));
setSidebarCollapsed(localStorage.getItem('sidebar-collapsed')==='true');

let exportingPDF=false;
async function exportPDF(notebook, current, button, format='pdf') {
  const formatLabel=format==='docx'?'Word / Docs':'PDF';
  if(exportingPDF)return;
  capture();
  const payload=JSON.parse(JSON.stringify({name:notebook.name,classes:current?[current]:notebook.classes,wholeBook:!current,layoutWidth:$('.paper')?.clientWidth||900}));
  if(!payload.classes.length)return toast('Este cuaderno todavía no tiene clases para exportar.');
  exportingPDF=true;
  const label=button.innerHTML;button.disabled=true;button.textContent='Preparando '+formatLabel+'…';
  try {
    const result=await api.exportPDF({...payload,format});
    if(!result.canceled)toast(formatLabel+' guardado: '+result.filePath);
  }catch(e){toast('No se pudo exportar el documento. '+e.message)}finally{
    exportingPDF=false;button.disabled=false;button.innerHTML=label;
  }
}

function downloadControl(scope) {
  return `<span class="download-control"><button id="download-${scope}" type="button" aria-expanded="false" aria-controls="download-${scope}-options">↓ Descargar</button><span id="download-${scope}-options" class="download-options" hidden><button id="export-${scope}" type="button">PDF</button><button id="export-${scope}-docx" type="button">Word / Docs (.docx)</button></span></span>`;
}
function closeDownload(control,restoreFocus=false) {
  const button=control.querySelector(':scope > button');
  control.querySelector('.download-options').hidden=true;
  button.setAttribute('aria-expanded','false');
  if(restoreFocus)button.focus();
}
function bindDownload(scope,notebook,current) {
  const button=$('#download-'+scope),control=button.parentElement,options=control.querySelector('.download-options');
  button.onclick=()=>{options.hidden=!options.hidden;button.setAttribute('aria-expanded',String(!options.hidden));};
  for(const [suffix,format] of [['','pdf'],['-docx','docx']])$('#export-'+scope+suffix).onclick=()=>{
    closeDownload(control,true);exportPDF(notebook,current,button,format);
  };
  control.addEventListener('keydown',event=>{if(event.key==='Escape'){closeDownload(control,true);event.stopPropagation();}});
  control.addEventListener('focusout',event=>{if(!control.contains(event.relatedTarget))closeDownload(control);});
}
document.addEventListener('click',event=>{for(const control of document.querySelectorAll('.download-control'))if(!control.contains(event.target))closeDownload(control);});

let importingWord=false;
async function importWord(current){
  if(importingWord||receivingFiles)return;
  capture();clearTimeout(window.correctTimer);
  const button=$('#import-word');importingWord=true;button.disabled=true;button.textContent='Importando…';
  try{
    const result=await api.importDocx();if(result.canceled)return;
    // The captured class stays the target even if the user navigates while conversion runs.
    if(!books.some(b=>b.classes.includes(current))){toast('La clase ya no existe. No se importó el documento.');return;}
    await appendImportedWord(current,result);
    toast('Word importado. Podés editarlo y seguir escribiendo.');
  }catch(error){toast('No se pudo importar: '+error.message);}finally{importingWord=false;if(button.isConnected){button.disabled=false;button.textContent='↑ Importar Word';}}
}
async function appendImportedWord(current,result){
    const container=document.createElement('div');container.className='docx-import';container.innerHTML=result.html;
    current.html+=(container.outerHTML+'<p><br></p>');current.files.push(result.file);
    if(lesson===current){
      const ed=$('.editor');ed.innerHTML=current.html;normalizeEditor();adaptImportedInk(ed);files();clearImageSelection();
      ed.focus({preventScroll:true});const r=document.createRange();r.setStart(ed.lastElementChild,0);r.collapse(true);const selection=getSelection();selection.removeAllRanges();selection.addRange(r);rememberSelection();
    }
    await save();
    if(result.warnings.length)modal('Documento importado', '<p>Se agregó al final de la clase. El Word original está en los adjuntos.</p><ul>'+result.warnings.map(w=>'<li>'+esc(w)+'</li>').join('')+'</ul>',()=>{},'Entendido');

}

function adaptImportedInk(editor){
 const rgb=value=>value.match(/[\d.]+/g)?.slice(0,3).map(Number);
 const luminance=c=>c[0]*.2126+c[1]*.7152+c[2]*.0722;
 const elements=[...editor.querySelectorAll('.docx-import [style]')];
 for(const el of elements){
  el.classList.remove('word-dark-ink','word-paper-fill','word-highlight-ink');
  const bg=rgb(el.style.backgroundColor);
  if(bg&&bg.every(v=>v>=210)&&Math.max(...bg)-Math.min(...bg)<20)el.classList.add('word-paper-fill');
  else if(bg&&luminance(bg)>160)el.classList.add('word-highlight-ink');
 }
 for(const el of elements){
  if(!el.style.color)continue;
  const ink=rgb(el.style.color);
  if(ink&&luminance(ink)<120&&!el.closest('.word-highlight-ink'))el.classList.add('word-dark-ink');
 }
}

let receivingFiles=false;
function setupFileDrop(paper){
 const isFile=e=>[...(e.dataTransfer?.types||[])].includes('Files');
 paper.ondragover=e=>{if(!isFile(e))return;e.preventDefault();e.dataTransfer.dropEffect='copy';paper.classList.add('file-drag-over');};
 paper.ondragleave=e=>{if(!paper.contains(e.relatedTarget))paper.classList.remove('file-drag-over');};
 paper.ondrop=async e=>{
  if(!isFile(e))return;e.preventDefault();e.stopPropagation();paper.classList.remove('file-drag-over');
  if(receivingFiles||importingWord){toast('Esperá a que termine la importación.');return;}
  const current=lesson;if(!current)return;const dropped=[...e.dataTransfer.files];if(!dropped.length)return;
  receivingFiles=true;capture();clearTimeout(window.correctTimer);toast('Cargando archivos…');
  try{
   const results=await api.dropFiles(dropped),errors=[];
   for(const result of results){
    if(result.error){errors.push(result.error);continue;}
    if(!books.some(b=>b.classes.includes(current))){errors.push('La clase ya no existe.');break;}
    if(result.html)await appendImportedWord(current,result);
    else {current.files.push(result.file);if(lesson===current)files();await save();const error=await api.open(result.file.id);if(error)errors.push('Se adjuntó '+result.file.name+', pero no se pudo abrir: '+error);}
   }
   if(errors.length)modal('Resultado de la carga','<p>Los archivos válidos ya se agregaron.</p><ul>'+errors.map(e=>'<li>'+esc(e)+'</li>').join('')+'</ul>',()=>{},'Entendido');
   else toast('Archivos cargados.');
  }catch(error){toast('No se pudieron cargar los archivos: '+error.message);}finally{receivingFiles=false;}
 };
}
document.addEventListener('dragover',e=>{if([...(e.dataTransfer?.types||[])].includes('Files'))e.preventDefault();});
document.addEventListener('drop',e=>{if([...(e.dataTransfer?.types||[])].includes('Files'))e.preventDefault();});

const rejectedSpelling=new Set();
let correctionPopup;
function hideCorrectionPopup(){correctionPopup?.remove();correctionPopup=null;}
document.addEventListener('pointerover',event=>{
  const word=event.target.closest?.('.editor .correction');
  if(!word)return;
  cleanCorrectionMarks(word.closest('.editor'));
  if(!word.classList.contains('correction') || correctionPopup?.word===word)return;
  const original=word.dataset.original || word.title.match(/^Escribiste «(.*?)» →/s)?.[1];
  if(!original)return;
  hideCorrectionPopup();
  const popup=document.createElement('div');popup.id='correction-popup';popup.word=word;
  const label=document.createElement('div');label.textContent='«'+original+'» → «'+word.textContent+'»';
  const button=document.createElement('button');button.type='button';button.textContent='Volver a «'+original+'»';
  button.onmousedown=e=>e.preventDefault();
  button.onclick=async()=>{
    if(!word.isConnected){hideCorrectionPopup();return;}
    word.textContent=original;word.classList.remove('correction');word.dataset.keepOriginal=original;word.removeAttribute('title');word.removeAttribute('data-original');
    rejectedSpelling.add(original.toLowerCase());
    hideCorrectionPopup();capture();
    try{await api.rememberSpelling(original);}catch(error){toast('Se restauró la palabra, pero no se pudo guardar la preferencia: '+error.message);}
  };
  popup.append(label,button);document.body.append(popup);correctionPopup=popup;
  const bounds=word.getBoundingClientRect();popup.style.left=Math.max(8,Math.min(bounds.left,innerWidth-popup.offsetWidth-8))+'px';popup.style.top=Math.max(8,Math.min(bounds.bottom,innerHeight-popup.offsetHeight-8))+'px';
});
document.addEventListener('pointerdown',event=>{if(!event.target.closest('#correction-popup,.correction'))hideCorrectionPopup();});
document.addEventListener('keydown',event=>{if(event.key==='Escape'||event.target.closest('.editor'))hideCorrectionPopup();});
document.addEventListener('scroll',hideCorrectionPopup,true);

function cleanCorrectionMarks(editor) {
  if(!editor)return;
  for(const span of editor.querySelectorAll('.correction,[data-keep-original]')){
    const previous=span.title.match(/^Escribiste «(.*?)» → «(.*?)»$/s);
    const expected=span.classList.contains('correction') ? span.dataset.corrected || previous?.[2] : span.dataset.keepOriginal==='true' ? span.textContent : span.dataset.keepOriginal;
    if(expected && /^[a-záéíóúüñ]+$/i.test(expected) && span.textContent===expected)continue;
    // Clear stale metadata without changing text nodes, selection or formatting.
    span.classList.remove('correction');
    span.removeAttribute('title');span.removeAttribute('data-original');span.removeAttribute('data-corrected');span.removeAttribute('data-keep-original');
  }
}
