// Only cache the public shell and user-selected public exercise demos.
// Never cache API responses, account state, signed photos or checkout pages.
const shell='gymup-shell-10.0',videos='gymup-motion-v1'
const files=[
 ...'ankle barbell-bench-press bent-over-dumbbell-reverse-fly bent-over-dumbbell-row bird bodyweight-glute-bridge bodyweight-standing-calf-raise cat chair dumbbell-goblet-squat hinge hip lat-pull-down lunge press push-up roll rotation run standing-hammer-curl step thrust two-arm-dumbbell-extension walk wall'.split(' ').map(n=>'/demos/'+n+'.jpg'),
 ...'welcome upper lower warm run meal flex squad bands'.split(' ').map(n=>'/images/'+n+'.webp'),
 '/','/gymup.png','/health.svg','/gymup.webmanifest','/mark.svg','/anton.woff2','/manrope.woff2',
 ...'style hub personal finish bridge explore studio community appearance programmes circles branches personalise account discover journal partners mobile recovery rhythm season desk edge'.split(' ').map(n=>'/'+n+'.css'),
 ...'icons app scan personal hub progress explore studio community appearance programmes qrcode branches plates coach planner account offline discover circles journal partners mobile recovery rhythm health-reader regional guidance kitchen studio11 desk beta edge finish'.split(' ').map(n=>'/'+n+'.js')]
self.addEventListener('install',event=>event.waitUntil(caches.open(shell).then(c=>c.addAll(files.map(path=>new Request(path,{cache:'reload'})))).then(()=>self.skipWaiting())))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith('gymup-shell-')&&k!==shell)await caches.delete(k)
 await self.clients.claim()
})()))
async function getFilm(request){
 const saved=await (await caches.open(videos)).match(request.url)
 if(!saved)return fetch(request)
 const range=request.headers.get('Range')
 if(!range)return saved
 const m=/^bytes=(\d+)-(\d*)$/.exec(range)
 if(!m)return fetch(request)
 const bytes=await saved.arrayBuffer(),start=+m[1],end=m[2]?Math.min(+m[2],bytes.byteLength-1):bytes.byteLength-1
 if(start>end)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+bytes.byteLength}})
 return new Response(bytes.slice(start,end+1),{status:206,headers:{'Content-Type':'video/mp4','Accept-Ranges':'bytes','Content-Length':String(end-start+1),'Content-Range':`bytes ${start}-${end}/${bytes.byteLength}`}})
}
self.addEventListener('fetch',event=>{
 const r=event.request,url=new URL(r.url)
 if(r.method!=='GET'||url.origin!==self.location.origin||url.search)return
 const path=url.pathname
 if(/^\/demos\/[\w-]+\.mp4$/.test(path))return event.respondWith(getFilm(r))
 if(!files.includes(path)&&!/^\/(images\/[\w-]+\.webp|demos\/[\w-]+\.jpg)$/.test(path))return
 event.respondWith((async()=>{
  const cache=await caches.open(shell)
  if(files.includes(path)&&r.cache!=='reload'){
   const stored=await cache.match(r)
   if(stored)return stored
  }
  try{
   const response=await fetch(r)
   if(!response.ok||response.redirected)return (await cache.match(r))||response
   if(!files.includes(path))await cache.put(r,response.clone()).catch(()=>{})
   return response
  }catch{return (await cache.match(r))||Response.error()}
 })())
})

self.addEventListener('push',event=>{
 let kind
 try{kind=event.data?.json()?.kind}catch{}
 const meal=kind==='meal'
 event.waitUntil(self.registration.showNotification('Gym Up',{
  body:kind==='test'?'Your test reminder arrived.':meal?'Ready to log a meal?':'Take a look at your training plan.',
  tag:kind==='test'?'test':meal?'meal':'training',icon:'/gymup.png',data:{page:meal?'Nutrition':'Workouts'}
 }))
})
self.addEventListener('notificationclick',event=>{
 event.notification.close()
 const path=event.notification.data?.page==='Nutrition'?'/#Nutrition':'/#Workouts'
 event.waitUntil((async()=>{
  const tabs=await clients.matchAll({type:'window'})
  const tab=tabs.find(c=>new URL(c.url).pathname==='/'&&!c.url.includes('#Recover/'))
  if(!tab)return clients.openWindow(path)
  await tab.focus()
  tab.postMessage({type:'gymup-alert',page:path.slice(2)})
 })())
})
