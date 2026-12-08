// Descarga de cuadernos y clases en PDF o Word.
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
