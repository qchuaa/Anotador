// Estado compartido, utilidades, guardado, navegación, diálogos y numeración de clases.
const $=s=>document.querySelector(s), days=['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];
let books=[],book=null,lesson=null,selected=null,selection=null,saveChain=Promise.resolve();
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=d=>new Date(d+'T12:00:00').toLocaleDateString('es-AR',{day:'numeric',month:'long'});
const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
function toast(t){$('#toast').textContent=t;$('#toast').style.display='block';setTimeout(()=>$('#toast').style.display='none',5000)}
function save(){const snapshot=JSON.parse(JSON.stringify(books));$('#status').textContent='Guardando…';saveChain=saveChain.catch(()=>{}).then(()=>api.save(snapshot)).then(()=>$('#status').textContent='✓ Guardado en tu notebook').catch(e=>{ $('#status').textContent='Error al guardar';toast(e.message) });return saveChain}
function nav(){document.querySelector('nav').innerHTML=books.map(b=>`<button data-id="${b.id}">▤ ${esc(b.name)}</button>`).join('');document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>openBook(books.find(x=>x.id===b.dataset.id)))}
async function modal(title,fields,submit,confirmLabel='Guardar'){$('#confirm').textContent=confirmLabel;$('#modal-title').textContent=title;$('#fields').innerHTML=fields;$('#modal').returnValue='';$('#modal').showModal();$('#modal').onclose=()=>{if($('#modal').returnValue==='ok')submit()}}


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
