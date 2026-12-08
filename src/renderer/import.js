// Importación de Word y carga de archivos arrastrados sobre la hoja.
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
