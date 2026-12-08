// Actualización automática desde las Releases de GitHub (electron-updater).
// Solo funciona en la versión instalada (NSIS); en desarrollo informa "desactivada".
const CHECK_EVERY_MS=4*60*60*1000;

function createUpdater({app,send,autoUpdater=null,log=console}){
 let state={version:app.getVersion(),status:app.isPackaged?'idle':'disabled',available:null,progress:0,error:null};
 let timer=null,first=null,updater=autoUpdater;
 const set=patch=>{state={...state,...patch};send(state);};
 const enabled=()=>app.isPackaged&&!process.env.PORTABLE_EXECUTABLE_FILE;
 if(!enabled())state.status='disabled';

 function wire(){
  if(!updater)updater=require('electron-updater').autoUpdater;
  updater.autoDownload=true;
  updater.autoInstallOnAppQuit=true;
  updater.logger=log;
  updater.on('checking-for-update',()=>set({status:'checking',error:null}));
  updater.on('update-available',info=>set({status:'downloading',available:info.version,progress:0}));
  updater.on('update-not-available',()=>set({status:'current'}));
  updater.on('download-progress',p=>set({status:'downloading',progress:Math.round(p.percent||0)}));
  updater.on('update-downloaded',info=>set({status:'ready',available:info.version,progress:100}));
  updater.on('error',e=>set({status:'error',error:friendly(e)}));
 }

 async function check(){
  if(!enabled())return state;
  if(state.status==='downloading'||state.status==='ready'||state.status==='checking')return state;
  try{const result=await updater.checkForUpdates();if(result==null&&state.status!=='error')set({status:'disabled'});}catch(e){set({status:'error',error:friendly(e)});}
  return state;
 }

 return {
  status:()=>state,
  start(){if(!enabled())return;wire();first=setTimeout(check,10000);timer=setInterval(check,CHECK_EVERY_MS);},
  check,
  install(){if(state.status!=='ready')throw Error('Todavía no hay una actualización lista para instalar.');setImmediate(()=>updater.quitAndInstall(true,true));},
  stop(){clearTimeout(first);clearInterval(timer);first=timer=null;}
 };
}

function friendly(e){
 const text=String(e?.message||e||'');
 if(/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|net::|network/i.test(text))return 'Sin conexión. Se vuelve a intentar más tarde.';
 return 'No se pudo buscar actualizaciones. '+text.split('\n')[0].slice(0,160);
}

module.exports={createUpdater,friendly};
