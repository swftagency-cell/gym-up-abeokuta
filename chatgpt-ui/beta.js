'use strict'
// Fixed categories only. Never pass Error objects, member text or URLs to diagnostics.
const betaMetrics={ready:'App loads',slow:'Loads over 5 seconds',train:'Train',food:'Food',discover:'Discover',shop:'Marketplace',progress:'Progress',script:'Page errors',promise:'Unhandled actions',media:'Media failures',service:'Service errors'}
let betaStartupTime=0
const betaSeen=new Set()
const betaEnabled=()=>hub.signed&&localRead('shareBeta',false)===true
const betaPlatform=()=>androidPort?'Android':bridge()?'iPhone':'Web'
function betaSignal(metric){
 try{
  if(!appReady||offline||!Object.hasOwn(betaMetrics,metric)||!betaEnabled())return
  const k=scope+'/'+metric
  if(betaSeen.has(k))return
  betaSeen.add(k)
  fetch('/api/update',{method:'POST',headers:controlHeaders(),body:JSON.stringify({op:'desk',intent:'signal',platform:betaPlatform(),metric})}).catch(()=>{})
 }catch{}
}
function betaPage(){
 if(offline||!betaEnabled())return
 if(!betaSeen.has(scope+'/ready')){
  betaSignal('ready')
  if(betaStartupTime>5000)betaSignal('slow')
 }
 const metric=({Workouts:'train',Nutrition:'food',Community:'discover',Discover:'discover',Marketplace:'shop',Dashboard:'progress'})[page]
 if(metric)betaSignal(metric)
}
window.addEventListener('error',event=>{
 if(event instanceof ErrorEvent)betaSignal('script')
 else if(['VIDEO','IMG','AUDIO'].includes(event.target?.tagName))betaSignal('media')
},true)
window.addEventListener('unhandledrejection',()=>betaSignal('promise'))
function betaOpt(){
 const enabled=betaEnabled()
 dialog('Share diagnostics',deskBack('acctBeta','Gym Up beta')+
  accountAlert(enabled?'Sharing on':'Sharing off','Optional for this account on this device. Your choice does not change your features.')+
  note('When signed in, Gym Up counts app loads, slow loads, sections opened and broad error types once per page load. Your request is authenticated. The totals keep only the day, platform and category.')+
  note('No messages, health records, photos, error details or page addresses are included. Turning this off stops future counts. Totals older than 28 days are cleared when new counts arrive.')+
  btn('bsToggle',enabled?'Stop sharing':'Share on this device','primary wide')+btn('acctBeta','Back','text wide'))
}
let betaTotals=[]
function betaOverview(platform='All'){
 const rows=betaTotals.filter(x=>platform==='All'||x.platform===platform)
 const total=k=>sum(rows.filter(x=>x.metric===k),'total')
 const errors=['script','promise','media','service']
 const list=keys=>keys.map(k=>'<div class="dsLine"><span>'+E(betaMetrics[k])+'</span><b>'+number(total(k))+'</b></div>').join('')
 dialog('Beta overview','<section class="dsPanel">'+deskBack('acctBeta','Gym Up beta')+
  deskTabs('bsPlatform',['All','Web','iPhone','Android'].map(k=>[k,k]),platform)+
  pgTag('Last 7 days · Lagos time')+
  deskMetrics([[total('ready'),'App loads'],[total('slow'),'Over 5 seconds']])+
  (rows.length?'':note('No opt-in counts for this selection.'))+
  '<h3>Sections opened</h3>'+list(['train','food','discover','shop','progress'])+
  '<h3>Reliability</h3>'+list(errors)+
  note('Opted-in page loads only. Each category counts at most once per load. Native crashes and failures before startup are outside this report.')+
  btn('acctDesk','Feedback inbox','pill wide')+'</section>')
}
async function betaList(desk=false,bucket='pending',before){
 const {items,more}=await control(desk?'betaInbox':'betaMine',{bucket,before})
 betaRows=items
 const labels={OPEN:'New',REVIEWING:'In review',ANSWERED:'Answered'}
 dialog(desk?'Feedback inbox':'My feedback','<div class="dsPanel">'+deskBack('acctBeta','Gym Up beta')+
  (desk?deskTabs('bsBucket',[['pending','Pending'],['reviewing','In review'],['answered','Answered']],bucket):'')+
  (items.length?'<label class="dsSearch">Search this page<input id="bsSearch" type="search" placeholder="Topic, platform or message"></label><small id="bsCount" aria-live="polite"></small>':empty('No reports here yet.'))+
  items.map((r,i)=>`<article class="dsMessage">
   <div class="between"><b>${E(r.topic)}</b>${pgTag(labels[r.status]||'New')}</div>
   <small>${E(r.impact||'Feedback')} · ${E(r.platform)} · ${safetyDate(r.sent)}</small>
   <p>${E(r.message)}</p>
   ${r.reply?'<div><b>Gym Up</b><p>'+E(r.reply)+'</p></div>':desk?'<div class="dsTools">'+(r.status==='OPEN'?btn('bsReview:'+i,'Start review','pill'):'')+btn('acctReply:'+i,'Reply','pill accent')+'</div>':''}
   ${desk?'':btn('acctDiscard:'+i,'Delete report','text')}</article>`).join('')+
  (more?btn('bsEarlier:'+(desk?bucket:'mine')+'.'+items.at(-1).ticket,'Older reports','pill wide'):'')+
  (before?btn(desk?'bsBucket:'+bucket:'acctMine','Most recent','text wide'):'')+
  (desk?'':btn('acctFeedback','Send feedback','pill wide'))+'</div>')
 const filter=$('#bsSearch')
 if(filter)filter.oninput=()=>{
  let count=0
  modal.querySelectorAll('.dsMessage').forEach(el=>{
   el.hidden=!norm(el.textContent).includes(norm(filter.value))
   if(!el.hidden)count++
  })
  $('#bsCount').textContent=count+(count===1?' match':' matches')+(count===0?' · Try a different word':'')
 }
}
function betaAction(a,id){
 switch(a){
 case 'bsOpt':return betaOpt()
 case 'bsToggle':
  localStorage.setItem(deviceKey('shareBeta'),JSON.stringify(!betaEnabled()))
  if(betaEnabled())betaPage()
  return betaOpt()
 case 'bsOverview':return task(async()=>{betaTotals=(await deskRequest('signals')).signals;betaOverview()})
 case 'bsPlatform':return betaOverview(id)
 case 'bsBucket':return task(()=>betaList(true,id))
 case 'bsEarlier':{
  const [mode,before]=id.split('.')
  return task(()=>betaList(mode!=='mine',mode==='mine'?'pending':mode,before))
 }
 case 'bsReview':return task(async()=>{await control('betaTriage',{ticket:betaRows[id].ticket});await betaList(true,'reviewing')})
 }
}
