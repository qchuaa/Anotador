// Pantallas: inicio, cuaderno, clase, materiales adjuntos, «Clase de hoy» y borrado.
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
 const update=()=>{$('#delete-details').textContent=localOnly?'Esta copia es solo local y únicamente se puede borrar de esta PC.':$('#delete-location').value==='both'?(item?.notionLocalOnly?'Esta copia es solo local y no tiene página en Notion. Elegí Solo en esta PC.':(item?'La página de esta clase':'El cuaderno y todas sus subpáginas')+' se enviará a la papelera de Notion y tus otras PCs la quitarán al sincronizar. Si te arrepentís, restaurala en Notion y pulsá Traer de Notion.'):'La copia de Notion se conserva y puede volver a aparecer si pulsás Traer de Notion.';};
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
