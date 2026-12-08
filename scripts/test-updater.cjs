// Prueba del módulo de actualización con un autoUpdater simulado (sin red ni Electron).
const assert=require('node:assert/strict'),{EventEmitter}=require('node:events');
const {createUpdater,friendly}=require('../src/updater.cjs');
const tick=()=>new Promise(r=>setImmediate(r));

function fakeUpdater(){const u=new EventEmitter();u.checks=0;u.installs=[];u.checkForUpdates=async()=>{u.checks++;u.emit('checking-for-update');return {};};u.quitAndInstall=(...a)=>u.installs.push(a);return u;}
const app=(packaged=true)=>({isPackaged:packaged,getVersion:()=>'1.1.7'});

(async()=>{
 // En desarrollo queda desactivada y no consulta GitHub.
 {const u=fakeUpdater(),sent=[];const up=createUpdater({app:app(false),send:s=>sent.push(s),autoUpdater:u,log:null});
  up.start();assert.equal(up.status().status,'disabled');await up.check();assert.equal(u.checks,0);up.stop();}

 // Ejecutable portátil: no se puede reemplazar a sí mismo.
 {process.env.PORTABLE_EXECUTABLE_FILE='C:\\Anotador.exe';const u=fakeUpdater();const up=createUpdater({app:app(),send:()=>{},autoUpdater:u,log:null});
  assert.equal(up.status().status,'disabled');await up.check();assert.equal(u.checks,0);delete process.env.PORTABLE_EXECUTABLE_FILE;}

 // Instalada: busca, descarga, avisa y reinstala.
 {const u=fakeUpdater(),sent=[];const up=createUpdater({app:app(),send:s=>sent.push(s),autoUpdater:u,log:null});
  up.start();assert.equal(u.autoDownload,true);assert.equal(u.autoInstallOnAppQuit,true);
  assert.throws(()=>up.install(),/no hay una actualización lista/);
  await up.check();assert.equal(u.checks,1);assert.equal(up.status().status,'checking');
  await up.check();assert.equal(u.checks,1,'no repite la búsqueda mientras está en curso');
  u.emit('update-available',{version:'1.1.9'});assert.equal(up.status().status,'downloading');
  u.emit('download-progress',{percent:42.4});assert.equal(up.status().progress,42);
  u.emit('update-downloaded',{version:'1.1.9'});assert.deepEqual([up.status().status,up.status().available],['ready','1.1.9']);
  assert.equal(sent.at(-1).status,'ready');assert.equal(sent.at(-1).version,'1.1.7');
  up.install();await tick();assert.deepEqual(u.installs,[[true,true]]);up.stop();}

 // Sin novedades y errores de red.
 {const u=fakeUpdater();const up=createUpdater({app:app(),send:()=>{},autoUpdater:u,log:null});up.start();
  await up.check();u.emit('update-not-available',{});assert.equal(up.status().status,'current');
  u.emit('error',Error('getaddrinfo ENOTFOUND github.com'));assert.equal(up.status().status,'error');assert.match(up.status().error,/Sin conexión/);
  await up.check();assert.equal(u.checks,2,'después de un error se puede reintentar');
  u.checkForUpdates=async()=>{throw Error('HttpError: 404\nmore');};u.emit('update-not-available',{});await up.check();assert.match(up.status().error,/404$/);up.stop();}

 // Si electron-updater se declara inactivo (devuelve null), se informa desactivada.
 {const u=fakeUpdater();u.checkForUpdates=async()=>null;const up=createUpdater({app:app(),send:()=>{},autoUpdater:u,log:null});up.start();await up.check();assert.equal(up.status().status,'disabled');up.stop();}

 assert.match(friendly('net::ERR_INTERNET_DISCONNECTED'),/Sin conexión/);
 console.log('PASS: actualización automática (desactivada en desarrollo y portátil, descarga, aviso, reinstalación y errores).');
})().catch(e=>{console.error(e);process.exit(1);});
