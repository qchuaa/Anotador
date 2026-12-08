// Capturas sobre la hoja: pegar, ubicar, mover, redimensionar y quitar.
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
function clearImageSelection() {
  selected=null;
  document.querySelectorAll('.shot,.shot-tools').forEach(el=>el.classList.remove('selected'));
}

function removeSelectedImage() {
  if(!lesson || !selected)return;
  lesson.images=lesson.images.filter(im=>im.id!==selected);
  clearImageSelection();renderImages();save();
  $('.editor')?.focus({preventScroll:true});
}
