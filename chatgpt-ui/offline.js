'use strict'
const filmVault='gymup-motion-v1'
const offlineReady=()=>isSecureContext&&'caches' in window&&'serviceWorker' in navigator
function rememberActiveTab(){
 try{
  if(hub.signed&&state.session){
   sessionStorage.setItem('gymup:active',JSON.stringify({scope,time:Date.now()}))
  }else sessionStorage.removeItem('gymup:active')
 }catch{}
}
function restoreActiveTab(){
 try{
  const active=JSON.parse(sessionStorage.getItem('gymup:active'))
  if(!offline){if(active?.scope!==hub.scope)sessionStorage.removeItem('gymup:active');return}
  if(!active?.scope?.startsWith('user_')||Date.now()-active.time>3*3600000||+localStorage.getItem('gymup:ended:'+active.scope)>=active.time)return
  if(!JSON.parse(localStorage.getItem('gymup:'+active.scope+':logs'))?.session)return
  hub={...hub,scope:active.scope,signed:true,userName:'Athlete',userEmail:'Offline',userRole:'MEMBER'}
  replaceRoute('Workouts')
 }catch{}
}
function networkLabel(){
 let bar=$('#connectionBar')
 if(!bar){bar=document.createElement('div');bar.id='connectionBar';bar.setAttribute('role','status');document.body.append(bar)}
 bar.hidden=navigator.onLine
 bar.textContent='Offline · Changes stay on this device'
}
addEventListener('offline',networkLabel)
addEventListener('online',()=>{networkLabel();if(offline)refreshSharedPages()})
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
 }else await cache.delete(path)
 toast(add?'Demo saved offline':'Download removed')
 if($('#filmSave'))await downloadButton(i)
 else if($('#downloadList'))await openDownloads()
}
async function openDownloads(){
 const cache=offlineReady()?await caches.open(filmVault).catch(()=>null):null
 const paths=cache?(await cache.keys()).map(r=>new URL(r.url).pathname):[]
 const saved=exercises.filter(m=>paths.includes(filmPath(m.id)))
 dialog('Offline workouts',accountAlert(navigator.onLine?'Connected':'Working offline',hub.signed?(pending.length?labelCount(pending.length,'change')+' waiting to sync':'Activity and saved plans sync to your account.'):'Guest activity stays on this device.')+
 toggleOption('dataSaver','Data saver','Play demos on tap and avoid preloading video.')+
 note('Keep this tab open to continue training offline. Saved demos are available to anyone using this browser until you remove them or the browser clears storage.')+
 '<div id="downloadList"><h3>Saved demos · '+saved.length+'</h3>'+
 (saved.map(m=>btn('movement:'+m.id,demoThumb(m.name)+'<span><b>'+E(m.name)+'</b><small>Available offline</small></span>'+I('Play',16),'movement filmRow')).join('')||
 empty(cache?'Open an exercise and tap Save demo offline.':'Offline storage unavailable.'))+'</div>'+
 btn('nav:Workouts','Browse workouts','primary wide'))
}
