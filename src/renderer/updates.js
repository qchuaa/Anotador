// Muestra la versión instalada y avisa cuando hay una actualización lista.
(()=>{
 const version=$('#app-version'),check=$('#update-check'),ready=$('#update-ready');
 let last=null,manual=false;
 function show(state){
  const previous=last;last=state;
  version.textContent='Versión '+state.version;
  const busy=state.status==='checking'||state.status==='downloading';
  check.disabled=busy||state.status==='disabled'||state.status==='ready';
  check.textContent=state.status==='disabled'?'Actualización automática desactivada':state.status==='checking'?'Buscando…':state.status==='downloading'?`Descargando ${state.available||''} (${state.progress||0}%)`:state.status==='current'?'Estás al día':state.status==='error'?'Reintentar búsqueda':state.status==='ready'?'Actualización descargada':'Buscar actualizaciones';
  check.title=state.status==='error'?state.error:state.status==='disabled'?'Solo disponible en la versión instalada de Anotador.':'';
  ready.hidden=state.status!=='ready';
  ready.textContent=`⟳ Reiniciar para actualizar a ${state.available}`;
  if(state.status==='ready'&&previous?.status!=='ready')toast(`Anotador ${state.available} está listo. Se instala al reiniciar o al cerrar la app.`);
  if(state.status==='current'&&previous?.status==='checking'&&manual)toast('Tenés la última versión de Anotador.');
  if(state.status==='error'&&manual)toast(state.error);
  if(state.status!=='checking')manual=false;
 }
 check.onclick=async()=>{manual=true;try{show(await api.updateCheck());}catch(e){manual=false;toast(e.message);}};
 ready.onclick=async()=>{
  ready.disabled=true;ready.textContent='Guardando y reiniciando…';
  try{if(typeof capture==='function')capture();await saveChain;await api.updateInstall();}
  catch(e){ready.disabled=false;toast('No se pudo reiniciar para actualizar. '+e.message);show(last);}
 };
 api.onUpdateState(show);
 api.updateStatus().then(show).catch(()=>{});
})();
