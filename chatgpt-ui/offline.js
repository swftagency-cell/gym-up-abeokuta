'use strict'
const filmVault='gymup-motion-v1'
const offlineReady=()=>isSecureContext&&'caches' in window&&'serviceWorker' in navigator
function rememberActiveTab(){mobileRemember()}
function restoreActiveTab(){mobileRestore()}
function networkLabel(){
 let bar=$('#connectionBar')
 if(!bar){bar=document.createElement('div');bar.id='connectionBar';bar.setAttribute('role','status');document.body.append(bar)}
 bar.hidden=navigator.onLine
 bar.textContent='Offline · Changes stay on this device'
}
addEventListener('offline',networkLabel)
addEventListener('online',()=>{networkLabel();if(appReady&&offline)sync().then(()=>{if(!modal.open&&!isEntry())render()})})
addEventListener('load',()=>{
 networkLabel()
 if(offlineReady())navigator.serviceWorker.register('/workout-worker.js',{updateViaCache:'none'}).catch(()=>{})
})
const filmPath=i=>'/demos/'+techniques[exercises[i].name][0]+'.mp4'
async function downloadButton(i){
 const panel=$('#filmSave')
 if(!panel||!offlineReady())return
 const saved=await caches.open(filmVault).then(c=>c.match(filmPath(i))).catch(()=>null)
 if(panel.isConnected)panel.innerHTML=btn((saved?'acctForget:':'acctDownload:')+i,I(saved?'Check':'Download',15)+(saved?'Saved offline · Remove':'Save demo offline'),'text')
}
async function storeFilm(i,add){
 if(!offlineReady())throw Error('Offline storage is unavailable in this browser.')
 const cache=await caches.open(filmVault),path=filmPath(i)
 if(add){
  const response=await gymFetch(path)
  if(response.status!==200||!response.headers.get('Content-Type')?.includes('video'))throw Error('Could not save the demo. Try again online.')
  await cache.put(path,response)
  state.keepFilms=[...new Set([...(state.keepFilms||[]),path])]
 }else{
  if(packList().some(p=>mobilePackPaths(p).includes(path)))return toast('Remove this demo’s plan in Offline library first')
  if(!mobileSharedFilms().has(path))await cache.delete(path)
  state.keepFilms=(state.keepFilms||[]).filter(f=>f!==path)
 }
 mobileIndexFilms();save()
 toast(add?'Demo saved offline':'Download removed')
 if($('#filmSave'))await downloadButton(i)
 else if($('#downloadList'))await openDownloads()
}
async function openDownloads(){return mobileLibrary()}
