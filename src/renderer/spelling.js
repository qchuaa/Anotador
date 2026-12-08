// Corrección automática, autocompletado de palabras y deshacer correcciones.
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
