// Arranque: botones del panel lateral, carga de apuntes y estado del panel.
$('#home').onclick=home;$('#new').onclick=newBook;$('#settings').onclick=()=>modal('IA para tus apuntes','<p>Conectá OpenAI para explicar texto y capturas. La selección se envía al servicio al pulsar Explicar. Requiere Internet y una clave de API con saldo.</p><label>Clave de API</label><input id="key" type="password" placeholder="sk-…"><p class="hint">La clave se guarda cifrada en Windows.</p>',async()=>{if($('#key').value.trim()){await api.key($('#key').value.trim());toast('IA configurada')}});
// Lo que se borró de Notion (desde otra PC o desde Notion) también desaparece de esta pantalla.
api.onBooksRemoved(({ids,message})=>{
 clearTimeout(window.correctTimer);const gone=new Set(ids),openBookGone=book&&gone.has(book.id),openLessonGone=lesson&&gone.has(lesson.id);
 books=books.filter(b=>!gone.has(b.id));for(const b of books)b.classes=b.classes.filter(c=>!gone.has(c.id));
 if(openBookGone)home();else if(openLessonGone)openBook(book);else if(book&&!lesson)openBook(book);else if(!book)home();else nav();
 toast(message);
});
api.load().then(data=>{books=data;books.forEach(numberClasses);home()}).catch(e=>toast('No se pudieron cargar tus apuntes. '+e.message));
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
