// Ajustes de la copia en Mi nube (carpeta sincronizada por Nextcloud).
let nubeState=null,nubeBusy=false;
function nubeLabel(s){
 if(!s.enabled)return '☁ Mi nube: apagado';
 if(s.busy)return '☁ Copiando a Mi nube…';
 if(s.error)return '☁ Mi nube: revisar';
 if(s.pending)return `☁ Mi nube: ${s.pending} pendientes`;
 return '☁ Mi nube al día';
}
function showNube(s){
 nubeState=s;
 $('#nube-settings').textContent=nubeLabel(s);
 $('#nube-settings').title=s.error||(s.lastSuccess?'Última copia: '+new Date(s.lastSuccess).toLocaleString('es-AR'):'');
 if(!$('#nube-dialog').open)return;
 $('#nube-folder').value=s.root||'';
 $('#nube-folder-hint').textContent=s.root?(s.custom?'Carpeta elegida a mano.':'Encontrada en la configuración de Nextcloud.'):'No encontré Nextcloud en esta PC. Elegí la carpeta de Mi nube.';
 $('#nube-destino').textContent=s.destino?'Las clases van a '+s.destino+'\\<Materia>\\<Clase>':'';
 $('#nube-pdf').checked=!!s.pdf;
 $('#nube-detail').textContent=[nubeLabel(s).replace('☁ ',''),s.lastSuccess?'Última copia: '+new Date(s.lastSuccess).toLocaleString('es-AR'):'',s.error,...(s.warnings||[])].filter(Boolean).join('\n');
 $('#nube-run').disabled=s.busy||!s.root;$('#nube-open').disabled=!s.root;
}
async function refreshNube(){if(nubeBusy)return;nubeBusy=true;try{showNube(await api.nubeStatus());}catch(e){$('#nube-settings').textContent='☁ Mi nube: '+e.message;}finally{nubeBusy=false;}}
$('#nube-settings').onclick=async()=>{await refreshNube();$('#nube-enabled').checked=!!nubeState?.enabled;$('#nube-error').textContent='';$('#nube-dialog').showModal();showNube(nubeState);};
$('#nube-close').onclick=()=>$('#nube-dialog').close();
$('#nube-choose').onclick=async()=>{
 try{const carpeta=await api.nubeChooseFolder();if(!carpeta)return;showNube(await api.nubeConfigure({root:carpeta}));}catch(e){$('#nube-error').textContent=e.message;}
};
$('#nube-enabled').onchange=async e=>{
 $('#nube-error').textContent='';
 try{
  if(e.target.checked){capture();await saveChain;}
  showNube(await api.nubeConfigure({enabled:e.target.checked}));
  toast(e.target.checked?'Listo: tus clases se copian a Mi nube\\Facultad.':'Copia en Mi nube apagada. Lo que ya se copió queda en la nube.');
 }catch(err){e.target.checked=false;$('#nube-error').textContent=err.message;}
};
$('#nube-pdf').onchange=async e=>{
 $('#nube-error').textContent='';
 try{showNube(await api.nubeConfigure({pdf:e.target.checked}));toast(e.target.checked?'Cada clase va a tener también su PDF.':'Listo: solo el apunte en texto. Los PDF ya copiados se quitan.');}
 catch(err){e.target.checked=!e.target.checked;$('#nube-error').textContent=err.message;}
};
$('#nube-run').onclick=async()=>{
 $('#nube-run').disabled=true;$('#nube-error').textContent='';
 try{capture();await saveChain;const s=await api.nubeRun();showNube(s);toast(s.error||(s.warnings.length?'Copiado con avisos.':'Todas tus clases están en Mi nube.'));}
 catch(e){$('#nube-error').textContent=e.message;}finally{refreshNube();}
};
$('#nube-open').onclick=()=>api.nubeOpen().catch(e=>{$('#nube-error').textContent=e.message;});
refreshNube();setInterval(refreshNube,5000);
