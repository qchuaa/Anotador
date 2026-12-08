// Editor de la clase: selección, normalización, atajos y explicaciones de IA.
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
