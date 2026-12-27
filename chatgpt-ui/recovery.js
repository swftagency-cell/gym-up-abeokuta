'use strict'
// On-device training preferences. Never combine imported workouts with Gym Up logs.
const durationLabel=n=>n==null?'—':Math.floor(n/60)+'h '+Math.round(n%60)+'m'
function readiness(){
 const check=mobileCheck(),enabled=state.options?.healthCoach===true
 const records=enabled?healthData()?.days||{}:{},today=records[key()]||{}
 const logs=state.workouts.filter(w=>w.day<=key()&&w.day>=key(-13))
 const days=Array.from({length:14},(_,i)=>{
  const day=key(i-13),sessions=logs.filter(w=>w.day===day)
  return {day,minutes:sessions.reduce((n,w)=>n+(+w.mins||0),0),sleep:records[day]?.sleep}
 })
 const minutes=list=>list.reduce((n,d)=>n+d.minutes,0)
 const week=days.slice(-7),current=minutes(week),before=minutes(days.slice(0,7))
 const previous=days.slice(-8,-1).map(d=>d.sleep).filter(n=>n>0)
 const usual=previous.length>=3?Math.round(previous.reduce((a,b)=>a+b,0)/previous.length):null
 const reasons=[],issues=check?mobileQuestions.filter(([k])=>check[k]===0):[]
 const last=coachHistory()[0]
 const hard=last?.day>=key(-1)&&coachEffort(last)==='Hard'
 const trained=logs.some(w=>w.day===key()&&!['Mobility','Recovery'].includes(w.category))
 const area=check?.sore===1?({'Upper body':'Lower body','Lower body':'Upper body'})[check.region]:null
 const base=check?mobileSuggest(check).pace:'Steady'
 let pace=base
 if(issues.length)reasons.push(issues.map(([k,l,values])=>l+' · '+values[check[k]].toLowerCase()).join(' / ')+'.')
 if(area)reasons.push('You reported some soreness in your '+check.region.toLowerCase()+'. The coach will favour '+area.toLowerCase()+' exercises.')
 if(hard)reasons.push('You rated your latest session hard.')
 if(trained&&!hard)reasons.push('You already logged a workout today.')
 const elevated=before>0&&current>=before*1.35&&current-before>=45
 if(elevated)reasons.push('Your last seven days include '+(current-before)+' more training minutes than the previous seven.')
 const short=usual&&today.sleep>0&&today.sleep<=usual-60
 if(short)reasons.push('Sleep is '+(usual-today.sleep)+' minutes below your recent average of '+durationLabel(usual)+'.')
 const external=!trained&&(today.sessions>0||today.exercise>=45)
 if(external)reasons.push('Your device recorded '+(today.sessions>0?'a workout':today.exercise+' exercise minutes')+' today. We keep this separate from your log.')
 if(hard||elevated||short||external||area)pace=pace==='Recovery'?'Recovery':'Light'
 if(trained&&!hard)pace='Recovery'
 const has=!!check||!!logs.length||!!(today.sleep||today.exercise||today.sessions)
 if(!reasons.length)reasons.push(has?'No lighter adjustment suggested from the available entries.':'Check in or log a session for a personalised suggestion.')
 const title=!has?'Your daily check-in':pace==='Recovery'?'Mobility or rest':pace==='Light'?area?'Light '+area.toLowerCase():'Take it light':'Steady effort'
 return {check,enabled,today,week,current,before,usual,pace,title,has,reasons,area:pace==='Recovery'?null:area}
}
function readyTile(){
 const r=readiness()
 return `<div class="rcTile">${btn('rcReview',I('HeartPulse',22)+'<span><small>READINESS</small><b>'+r.title+'</b></span>'+I('ChevronRight',16),'rcMain')}
 ${btn('mbCheck',r.check?'Edit check-in':'Check in','pill')}</div>`
}
function reviewReadiness(){
 const r=readiness(),x=r.check
 const peak=Math.max(1,...r.week.map(d=>d.minutes))
 const copy=!r.enabled?'Device readings are off for coaching.':r.today.sleep==null?'No sleep record for today.':!r.usual?'At least three previous days of sleep are needed for comparison.':'Sleep compared with recorded days in the past week.'
 dialog('Daily readiness',`<section class="rcSummary">
 ${pgTag('Today · '+pretty(key()))}<h3>${r.title}</h3>
 <div class="rcSignals">${[['Sleep',r.today.sleep!=null?durationLabel(r.today.sleep):x?mobileQuestions[0][2][x.sleep]:'—'],['Energy',x?mobileQuestions[1][2][x.energy]:'—'],['Soreness',x?mobileQuestions[2][2][x.sore]:'—']].map(([k,v])=>'<div><small>'+k+'</small><b>'+v+'</b></div>').join('')}</div>
 </section><div class="rcLoad"><div class="between"><b>Training time</b><strong>${r.current} min</strong></div>
 ${r.current?`<div class="rcBars">${r.week.map((d,i)=>`<div><small>${d.minutes||'–'}</small><div><i style="height:${Math.max(4,d.minutes/peak*100)}%"></i></div><small>${date(i-6).toLocaleDateString('en',{weekday:'short'})}</small></div>`).join('')}</div>`:note('Log a workout to see your 7-day training pattern here.')}
 <small>Gym Up · ${r.before?'Previous 7 days · '+r.before+' min':'No logs in the previous 7 days'}</small></div>
 <div class="rcWhy"><b>${r.has?'Why this suggestion?':'Make it personal'}</b>${r.reasons.map(t=>'<p>'+E(t)+'</p>').join('')}</div>
 ${note((!x?'No check-in yet. ':'')+copy+' For training guidance only. Your saved plan stays unchanged.')}
 ${btn('coachStart',state.session?'Resume workout':'Review session settings','primary wide orange')}
 <div class="fields">${btn('mbCheck',x?'Edit answers':'Check in','pill wide')}${btn('pHealth','Health settings','pill wide')}</div>`)
}
let androidPort=null
const deviceName=()=>androidPort?'Health Connect':'Apple Health'
const nativeSelection=()=>state.healthFields||[]
const metricIcons=['Footprints','Flame','Route','Timer','Moon','HeartPulse','Scale','Dumbbell']
function healthTiles(){
 const data=dayData(key())
 return '<div class="healthTiles rcMetrics">'+healthTypes.filter(k=>Object.values(healthData()?.days||{}).some(d=>d[k]!=null)).map(k=>{
  const value=k==='weight'?inUnit(data.weight)||null:data[k]
  return btn('pMetric:'+k,`<small>${I(metricIcons[healthTypes.indexOf(k)],15)}${statsNames[k]}</small><strong>${k==='sleep'?durationLabel(value):val(value)}${value!=null&&k!=='sleep'&&k!=='sessions'?'<small>'+unit(k)+'</small>':''}</strong>`)
 }).join('')+'</div>'
}
function healthPanel(){
 const data=healthData()
 return `<section class="card myHealth"><div class="between"><div class="row">${healthIcon()}<h2>${data?nativeData?deviceName():'Apple Health':'Health connections'}</h2></div>${data?circle('pHealth','Settings2','Manage connection'):''}</div>
 ${data?`<small>Today · ${nativeData?'Read':'Imported'} ${new Date(data.updated).toLocaleDateString('en-GB',{day:'numeric',month:'short'})}</small>${healthTiles()}${btn('pHealth','Manage data','pill wide')}`:
 `<div class="healthArt"><img alt="" src="health.svg"></div><h3>Activity, sleep and workouts</h3><p>${bridge()?'Choose which readings to show from '+deviceName()+'.':'Import an Apple Health file or explore phone connections.'}</p>
 ${btn('pHealth',I('Link2',17)+'Health settings','primary wide')}`}</section>`
}
function healthSettings(){
 const native=!!bridge(),data=healthData()
 const info=androidPort?'30 days · Android 14 or later. Exercise minutes and workout counts share one permission. Weight is a daily mean. Sleep uses noon-to-noon periods.':'90 days · Manage system permissions in Apple Health.'
 dialog('Health connections',`<section class="connect" id="rcSettings">
 ${data?listItem('CalendarCheck',nativeData?deviceName():'Apple Health import',labelCount(Object.keys(data.days).length,'day')+' · '+new Date(data.updated).toLocaleDateString('en-GB')):''}
 ${data?toggleOption('healthCoach','Use for readiness','Compare recorded sleep, exercise minutes and workout counts on this device. Heart rate and weight never adjust your session.'):''}
 ${data?btn('rcReview','Review readiness','pill wide'):''}
 ${native?`<h3>${deviceName()}</h3>
 ${note('Read only · '+info+' Readings stay in memory. Missing values may mean no permission or no available data.')}
 ${healthTypes.map(k=>`<label class="opt"><input type="checkbox" name="deviceMetric" value="${k}" ${nativeSelection().includes(k)?'checked':''}><span>${statsNames[k]}</span></label>`).join('')}
 ${btn('rcConnect',nativeSelection().length?'Apply and refresh':'Allow selected readings','primary wide orange')}
 ${nativeSelection().length?btn('rcDisconnect','Disconnect this phone','wide text'):''}
 ${note('Disconnecting stops reads and clears live values. Revoke system access in your phone settings.')}`:
 `<h3>Apple Health</h3>${note('On iPhone, open Health, tap your profile and choose Export All Health Data. Select the ZIP or export.xml, then choose what to keep. The file is read on this device.')}
 <label class="primary wide filePick">${I('FileUp')}Choose Health export<input type="file" accept=".zip,.xml,application/zip,text/xml,application/xml" id="healthFile"></label>
 <h3>Health Connect</h3>${note('Direct access requires the Gym Up Android test app on Android 14 or later. A browser cannot request these permissions. Live Apple Health also requires the iPhone app.')}`}
 ${state.health?btn('pForget','Remove imported data','text wide'):''}
 ${note('Device workouts stay separate from logged sessions and calorie goals. Your personal data download includes saved imports and excludes live readings.')}
 </section>`)
}
function deviceSend(command,extra={}){
 if(!bridge()||!appReady)return
 bridge().postMessage(JSON.stringify({command,scope,fields:nativeSelection(),...extra}))
}
function recoveryAction(a,arg){
 if(a==='rcLink'){
  const [kind,id]=arg.split('.'),url=location.origin+'/#'+(kind==='challenge'?'Community':'Workouts')+'/'+kind+'/'+id
  const fallback=()=>dialog('Share link',input('Copy link','link',url,'readonly'))
  return navigator.clipboard?.writeText(url).then(()=>toast('Link copied'),fallback)??fallback()
 }
 if(a==='rcBarcode'){
  const v=$('#bcamBox video')
  if(!v?.videoWidth)return toast('Camera is still opening')
  const c=document.createElement('canvas'),scale=Math.min(1,1280/Math.max(v.videoWidth,v.videoHeight))
  c.width=v.videoWidth*scale;c.height=v.videoHeight*scale
  c.getContext('2d').drawImage(v,0,0,c.width,c.height)
  return deviceSend('barcode',{scan:scanId,jpeg:c.toDataURL('image/jpeg',.82).split(',')[1]})
 }
 if(a==='rcLock')return deviceSend('lock')
 if(a==='rcReview')return reviewReadiness()
 if(a==='rcConnect'){
  const keys=Array.from(modal.querySelectorAll('[name=deviceMetric]:checked'),x=>x.value)
  if(!keys.length)return toast('Choose at least one reading')
  state.healthFields=keys;state.options={...state.options,healthCoach:false}
  nativeData=null;save();closeModal();render();deviceSend('connect')
  return toast('Checking device access…')
 }
 if(a==='rcDisconnect'){
  state.healthFields=[];state.options={...state.options,healthCoach:false}
  clearHealthLink();commit('Device disconnected')
 }
}
function clearHealthLink(){
 nativeData=null;linkState='off';deviceSend('disconnect')
}
function healthReply({scope:owner,status,days}){
 if(!bridge()||!appReady||owner!==scope||!nativeSelection().length||isEntry())return
 const accepted={}
 for(const [day,row] of Object.entries(days||{})){
  if(!/^\d{4}-\d\d-\d\d$/.test(day)||day<key(-89)||day>key())continue
  const metrics=Object.fromEntries(healthTypes.filter(k=>nativeSelection().includes(k)&&Number.isFinite(row?.[k])&&row[k]>=0).map(k=>[k,row[k]]))
  if(Object.keys(metrics).length)accepted[day]=metrics
 }
 linkState=status
 nativeData=status==='ready'&&Object.keys(accepted).length?{days:accepted,updated:Date.now()}:null
 if(!modal.open&& !document.activeElement?.matches('input,textarea,select'))render()
 if(status==='none'||status==='error')toast(status==='none'?'No recent readings. Check phone permissions.':'Health data unavailable. Check phone settings.')
}
window.gymHealthResult=data=>{
 if(data?.barcode===undefined)return healthReply(data)
 if(!bridge()||data.scan!==scanId||!$('#bcamBox video'))return
 if(!/^\d{8,14}$/.test(data.barcode))return toast('Move closer and try again or enter the digits.')
 stopCamera();$('#bcamBox').innerHTML=''
 $('#barcodeForm input[name=code]').value=data.barcode
 lookupBarcode(data.barcode)
}
window.addEventListener('message',e=>{
 if(e.data!=='gymup-health-v1'||e.source||e.ports.length!==1||self!==top)return
 androidPort=e.ports[0]
 androidPort.onmessage=ev=>{try{window.gymHealthResult(JSON.parse(ev.data))}catch{}}
 if(appReady&&!isEntry()){deviceSend('ready');if(!modal.open)render()}
})
document.addEventListener('change',e=>{
 if(e.target.name==='sore'&&$('#rcRegion'))$('#rcRegion').hidden=e.target.value!=='1'
 if(e.target.dataset.pref==='healthCoach')queueMicrotask(()=>{if($('#rcSettings')){render();healthSettings()}})
})
