'use strict'
const defaultPreferences={focus:'General fitness',experience:'New to training',location:'',steps:8000,p:150,c:270,f:80,unit:'kg',weights:{},height:'',goalWeight:''}
const prefs=()=>({...defaultPreferences,...state.personal})
const privateName=()=>prefs().fullName||(hub.me&&state.name==='Tobi'?member(hub.me).name:state.name)
function privateAvatar(){const p=prefs();return p.image?visual({image:p.image},'avatar'):hub.me?avatar(hub.me):!p.fullName&&state.seed?photo('tobi','avatar'):visual({name:privateName()},'avatar')}
const mlbs=2.2046226218
const inUnit=kg=>kg?Math.round(kg*(prefs().unit==='lb'?mlbs:1)*10)/10:''
const inKg=(n,unit)=>n?+n/(unit==='lb'?mlbs:1):null
const statsNames={mins:'Training time',kcal:'Calories logged',weight:'Body weight',steps:'Steps',active:'Active energy',distance:'Walking + running',exercise:'Exercise time'}
const healthTypes=['steps','active','distance','exercise','weight']
let period=7,series='mins',pickedDay=0,healthPreview=null,healthWorker=null,readSeq=0,nativeData=null,linkState='off'
const bridge=()=>window.webkit?.messageHandlers?.gymHealth
const healthData=()=>nativeData||state.health
const dayData=d=>healthData()?.days[d]||{}
function getValue(metric,day){
 if(metric==='mins')return sum(state.workouts.filter(w=>w.day===day),'mins')
 if(metric==='kcal'){let m=state.meals.filter(x=>x.day===day);return m.length?sum(m,'kcal'):null}
 if(metric==='weight')return inUnit(prefs().weights[day]||dayData(day).weight)||null
 return dayData(day)[metric]??null
}
function unit(key){return {mins:'min',exercise:'min',weight:prefs().unit,kcal:'kcal',steps:'steps',active:'kcal',distance:'km'}[key]}
function val(n){return n==null?'—':Number(n).toLocaleString('en-US',{maximumFractionDigits:2})}
function lastWeight(){
 const days=[...new Set([...Object.keys(prefs().weights),...Object.keys(healthData()?.days||{})])].sort().reverse()
 const day=days.find(d=>getValue('weight',d))
 return day?{day,value:getValue('weight',day)}:{}
}
const healthIcon=()=>`<span class="healthLogo">${I('Heart',24,true)}</span>`
function topography(){
 return `<svg aria-hidden="true" viewBox="0 0 750 240" preserveAspectRatio="none" class="terrain"><defs><linearGradient id="inkLine"><stop stop-color="#fb782f" stop-opacity=".04"/><stop offset=".59" stop-color="#fd6825"/><stop offset="1" stop-color="#ffad62" stop-opacity=".45"/></linearGradient></defs>${Array.from({length:40},(_,i)=>`<path d="M -22 ${90+4*i} C 240 ${350-3*i}, 360 ${-132+5*i}, 516 ${76+4*i} S 745 ${92-i*8},810 ${-88+4*i}" fill="none" stroke="url(#inkLine)" stroke-width="1.3" />`).join('')}</svg>`
}
function personalDashboard(){
 const p=prefs(),weekLogs=state.workouts.filter(w=>w.day>=key(-6)&&w.day<=key()),min=sum(weekLogs,'mins'),weight=lastWeight(),status=[p.focus,p.experience,p.location].filter(Boolean)
 return `<div class="personal">
 <div class="between dashHeading">${btn('nav:Today',I('ChevronLeft',17)+'Today','text')}<div class="row">${btn(hub.signed?'acctHome':'pPrivacy',I('LockKeyhole',15)+(hub.signed?'Your privacy':'Private on this device'),'privacyTag')}${circle('nav:Settings','Settings','Settings')}</div></div>
 <div class="profilePanel">${topography()}<div class="identityCard">${btn('pEdit',privateAvatar(),'portrait','Edit private profile photo')}<div><div class="tag">My progress</div><h1>${E(privateName())}<em>.</em></h1><div class="bioLine">${status.map(E).join(' · ')}</div></div></div>
 ${btn('pEdit',I('Pencil',15)+'Edit profile','pill editMe','Edit personal profile')}
 <div class="myStats">${[[I('Dumbbell',19),weekLogs.length,'Sessions · 7 days'],[I('Clock3',18),min+' min','Training · 7 days'],[I('Flame',19,true),streak()+' '+(streak()===1?'day':'days'),'Current streak']].map(([icon,v,n])=>`<div><strong>${icon}${v}</strong><small>${n}</small></div>`).join('')}</div></div>
 ${jPanel()}${myMilestone()}${hub.signed&&state.workouts.length?btn("socialWeek",I("Share2",16)+"Share progress","pill dashShare"):""}<div class="myGrid"><section class="card trends" id="trend">${trend()}</section>
 ${healthPanel()}</div>
 <div class="myGrid secondGrid">
 <section class="card"><div class="between"><h2>My goals</h2>${btn('pGoals',I('SlidersHorizontal',15)+'Edit goals','pill')}</div>
 <div class="goalRows">${[['Weekly sessions',weekLogs.length,state.goal,'','Dumbbell'],['Calories today',sum(todayMeals(),'kcal'),state.cal,'kcal','Utensils'],['Protein today',sum(todayMeals(),'p'),p.p,'g','Beef'],['Steps today',dayData(key()).steps,p.steps,'steps','Footprints']].map(([label,n,t,u,icon],i)=>btn(i===0?'nav:Workouts':i===3?'pHealth':'nav:Nutrition',`<span class="between"><b>${I(icon,17)}${label}</b><small>${val(n)} / ${val(t)} ${u}</small></span>${bar(100*(n||0)/t,['#ff591c','#ff9d36','#568e7c','#242421'][i])}`,'goalRow')).join('')}</div></section>
 <section class="card bodyCard"><div class="between"><h2>Body measurements</h2>${circle('pMeasure','Plus','Log weight')}</div>
 <div class="measurements">${[['Weight',weight.value,p.unit],['Target',inUnit(p.goalWeight),p.unit],['Height',p.height,'cm']].map(([l,n,u])=>`<div><small>${l}</small><strong>${n||'—'} <small>${u}</small></strong></div>`).join('')}</div>
 ${jWeightTrend()}<div class="between">${btn('pMeasure','Log weight','pill')}${btn('pHistory','Weight history','text')}</div></section></div>
 <section class="accessLinks">${[['xmember','UserRound','Community profile',hub.me?'Edit public details':'Create a public profile'],['nav:Workouts','BookOpen','Training library',library().length+' creator plans'],['xorders','Package','Orders',purchases().length+' purchases'],['xstudio','Store','Seller studio','Listings and sales']].map(([a,i,n,s])=>btn(a,I(i,20)+`<span>${n}<small>${s}</small></span>`+I('ChevronRight',16),'card quick')).join('')}</section>
 ${state.seed?`<p class="demoNote">${I('Info',15)} Includes sample meals and workouts. ${btn('pPrivacy','Manage data','text')}</p>`:''}</div>`
}
function trend(){
 let rows=Array.from({length:period},(_,i)=>{const d=i-period+1;return {day:key(d),v:getValue(series,key(d))}}),valid=rows.filter(r=>r.v!=null),values=valid.map(r=>r.v)
 const low=series==='weight'&&values.length?Math.floor(Math.min(...values))-1:0,high=Math.max(low+2,...values),span=high-low
 const at=i=>10+i*580/(period-1),y=v=>142-((v-low)/span)*120
 const detail=rows[period-1+pickedDay]
 const points=rows.map((r,i)=>({...r,x:at(i),y:y(r.v)})).filter(r=>r.v!=null)
 let line=points.map((r,i)=>{if(!i)return 'M'+r.x+' '+r.y;const prev=points[i-1],mid=(prev.x+r.x)/2;return `C ${mid} ${prev.y} ${mid} ${r.y} ${r.x} ${r.y}`}).join(' ')
 let area=points.length?line+' L '+points.at(-1).x+' 150 L '+points[0].x+' 150 Z':''
 const single=series==='weight',total=single?values.at(-1):values.length?Math.round(values.reduce((a,b)=>a+b,0)*100)/100:null
 return `<div class="between"><h2>Progress</h2><div class="segments">${[7,30,90].map(d=>btn('pRange:'+d,d+'D',period===d?'picked':'',d+' days')).join('')}</div></div>
 <div class="between series"><div><div class="big">${val(total)} <small>${unit(series)}</small></div><small>${single?'Last measurement':series==='mins'?'Total logged':'Total recorded'} · ${period} days</small></div>
 <select id="metric" aria-label="Progress metric">${Object.entries(statsNames).map(([k,n])=>`<option value="${k}" ${k===series?'selected':''}>${n}</option>`).join('')}</select></div>
 ${points.length?`<div class="plot"><svg viewBox="0 0 600 155" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="myGlow" x2="0" y2="1"><stop stop-color="#ff6524" stop-opacity=".30"/><stop offset="1" stop-color="#ff6524" stop-opacity=".005"/></linearGradient></defs>
 ${[22,62,102,142].map(h=>`<path d="M10 ${h}H590" stroke="#dededb" stroke-dasharray="4 5"/>`).join('')}
 <path d="${area}" fill="url(#myGlow)"/><path class="path" d="${line}"  fill="none" stroke="#ff591c" stroke-width="3" vector-effect="non-scaling-stroke"/>
 </svg>${points.map(p=>`<i aria-hidden="true" class="trendDot" style="left:${p.x/6}%;top:${p.y/1.55}%;--size:${points.length<12?9:5}px"></i>`).join('')}<div class="plotCursor"></div><input type="range" aria-label="Explore daily progress" min="${1-period}" max="0" value="${pickedDay}" id="inspectDay"></div>
 <div class="axis">${Array.from({length:period===7?7:5},(_,i)=>{const d=Math.round(i*(period-1)/(period===7?6:4))-period+1;return `<small>${period===7?date(d).toLocaleDateString('en',{weekday:'short'}):pretty(key(d))}</small>`}).join('')}</div>
 <div class="chartReadout between"><small>${I('CalendarDays',15)} <span id="pointDate">${pretty(detail.day)}</span></small><b id="pointValue">${val(detail.v)} ${unit(series)}</b></div>`:
 `<div class="noRecords">${I('ChartSpline',30)}<p>No ${statsNames[series].toLowerCase()} data for this period.</p>${btn(single?'pMeasure':series==='kcal'?'food':'pHealth',single?'Log weight':series==='kcal'?'Log food':'Set up Apple Health','pill')}</div>`}`
}
function explorePoint(i){
 const input=$('#inspectDay');if(!input)return
 pickedDay=Math.max(1-period,Math.min(0,i))
 const on=key(pickedDay),v=getValue(series,on)
 input.value=pickedDay;input.setAttribute('aria-valuetext',pretty(on)+' '+val(v)+' '+unit(series))
 $('.plotCursor').style.left=(1.6667+(pickedDay+period-1)/(period-1)*96.6666)+'%'
 $('#pointDate').textContent=pretty(on);$('#pointValue').textContent=v===null?'No record':val(v)+' '+unit(series)
}
function redrawTrend(){const div=$('#trend');if(!div)return;div.innerHTML=trend();explorePoint(pickedDay)}
function focusMetric(k){
 series=k;period=7;pickedDay=0
 if(page!=='Dashboard')action('nav','Dashboard')
 if(!Array.from({length:7},(_,i)=>getValue(k,key(-i))).some(v=>v!=null))period=90
 for(let i=0;i<period;i++){if(getValue(k,key(-i))!=null){pickedDay=-i;break}}
 redrawTrend();$('#trend').scrollIntoView({block:'nearest',behavior:'smooth'})
}
function healthPanel(){
 const data=healthData(),native=!!bridge()
 return `<section class="card myHealth ${data?'synced':''}"><div class="between"><div class="row">${healthIcon()}<h2>Apple Health</h2></div>${data?circle('pHealth','Settings2','Manage Apple Health'):''}</div>
 ${data?`<small>${nativeData?'HealthKit · Updated':'Imported'} ${new Date(data.updated).toLocaleDateString('en-GB',{day:'numeric',month:'short'})} · ${new Date(data.updated).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</small>${healthTiles()}${btn('pHealth',native?'Manage connection':'Manage import','pill wide')}`:
 `<div class="healthArt"><img alt="" src="health.svg"></div>
 <h3>Activity from your iPhone</h3><p>See steps, active energy and distance alongside your Gym Up workouts.</p>
 ${btn('pHealth',I(native?'Link2':'FileUp',18)+(native?'Connect Apple Health':'Import Apple Health data'),'primary wide')}`}</section>`
}
function healthTiles(){return `<div class="healthTiles">${[['steps','Footprints','Steps'],['active','Flame','Active kcal'],['distance','Route','Distance (km)'],['exercise','Timer','Exercise (min)']].map(([k,icon,label])=>btn('pMetric:'+k,`<small>${I(icon,16)}${label}</small><strong>${val(dayData(key())[k])}</strong>`)).join('')}</div>`}
function todayHealth(){return healthData()?`<section class="card todayHealth"><div class="between">${btn('pHealth',healthIcon()+'Apple Health')}${btn('nav:Dashboard','Progress','text')}</div>${healthTiles()}</section>`:''}
function editPrivate(){
 const p=prefs()
 dialog('Personal profile',`<form id="p-person"><div class="faceEdit">${privateAvatar()}<label>${I('Camera',16)}Change photo<input name="portrait" type="file" accept="image/*"></label></div>
 ${input('Your name','fullName',privateName(),'required maxlength="42"')}
 ${input('City (optional)','location',p.location,'maxlength="46" placeholder="e.g. Abeokuta"')}
 ${choose('focus','Training goal',['General fitness','Build muscle','Improve endurance','Build strength','Stay consistent','Improve mobility'],p.focus)}
 ${choose('experience','Experience',levels.map(x=>x[0]),p.experience)}
 <div class="fields">${input('Height (cm)','height',p.height,'type="number" min="1" max="300" step=".1" placeholder="Optional"')}${choose('unit','Weight units',['kg','lb'],p.unit)}</div>
 ${note('Your private photo, location and body measurements stay here. Signed-in members sync their training name and goals.') }${submit('Save profile')}</form>`)
}
const numField=(l,n,v,max=9999)=>input(l,n,v,'required type="number" min="1" max="'+max+'"')
function goalEditor(){
 const p=prefs()
 dialog('Edit goals',`<form id="p-goals"><div class="fields">${numField('Sessions / week','goal',state.goal,30)}${numField('Steps / day','steps',p.steps,999999)}</div>
 ${numField('Daily energy (kcal)','cal',state.cal,99999)}
 <div class="fields">${numField('Protein (g)','p',p.p)}${numField('Carbs (g)','c',p.c)}${numField('Fat (g)','f',p.f)}</div>
 ${input('Target weight ('+p.unit+')','goalWeight',inUnit(p.goalWeight),'type="number" step="0.1" min="0.1" max="2000" placeholder="Optional"')}
 ${note('Choose your own targets. Activity from Apple Health is displayed separately and never changes your calorie goal.')}${submit('Save goals')}</form>`)
}
function weightEditor(day=key()){
 const p=prefs()
 dialog('Log weight',`<form id="p-weight">${input('Date','day',day,'required type="date" max="'+key()+'" min="1900-01-01"')}${input('Weight ('+p.unit+')','kg',inUnit(p.weights[day]),'required type="number" min="0.1" max="2000" step="0.1"')}${note('One manual entry per day. Saving replaces your previous entry for the chosen day.')}${submit('Save weight')}</form>`)
}
function weightHistory(){
 const p=prefs(),days=[...new Set([...Object.keys(p.weights),...Object.keys(healthData()?.days||{})])].filter(d=>getValue('weight',d)).sort().reverse()
 dialog('Weight history',btn('pMeasure',I('Plus')+'Log weight','primary wide')+(days.length?days.map(d=>listItem('Scale',getValue('weight',d)+' '+p.unit,pretty(d)+' · '+(p.weights[d]?'Manual':'Apple Health'),p.weights[d]?circle('pMeasure:'+d,'Pencil','Edit entry')+circle('pRemove:'+d,'Trash2','Delete entry'):'')).join(''):empty('No weight entries yet.'))+btn('pMetric:weight','View trend','text wide'))
}


function healthSettings(){
 const data=healthData(),native=!!bridge()
 dialog('Apple Health',`<section class="connect">
 <div class="healthPair">${healthIcon()}${I('Link2',22)}<img src="mark.svg" alt="Gym Up"></div>
 ${data?listItem('CalendarCheck',nativeData?'HealthKit data available':'Saved import',Object.keys(data.days).length+' days · Updated '+new Date(data.updated).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'})):''}
 ${native?`<p>Allow Gym Up to read steps, active energy, walking and running distance, exercise minutes and weight. Choose each permission on your iPhone.</p>
 ${note('Read only. Gym Up refreshes the last 90 days when the app opens. HealthKit readings stay in memory. Change access in Health → your profile → Apps.')}
 ${linkState==='none'?note('No recent readings available. Check Health permissions and activity on your iPhone.'):''}
 ${btn('pConnect',I('Link2',18)+(linkState==='off'?'Connect Apple Health':'Refresh activity'),'primary wide')}
 ${linkState!=='off'?btn('pDisconnect','Disconnect HealthKit','wide text'):''}`:
 `<h3>Import from your iPhone</h3><ol><li>Open Health and tap your profile picture.</li><li>Choose <b>Export All Health Data</b> and save the ZIP to Files.</li><li>Select that ZIP here. You can also choose the unzipped <b>export.xml</b>.</li></ol>
 ${note('Gym Up reads the last 90 days locally. Choose the measurements to keep. Your file never leaves this device.')}
 <label class="primary wide filePick">${I('FileUp')}Choose Health export<input type="file" accept=".zip,.xml,application/zip,text/xml,application/xml" id="healthFile"></label>
 ${note('Browser imports are snapshots. Import again to update them. Automatic refresh requires Gym Up’s native iPhone app.')}`}
 ${state.health?btn('pForget','Remove imported data','text wide'):''}</section>`)
}
function stopImport(){readSeq++;healthWorker?.terminate();healthWorker=null;healthPreview=null}
function readExport(file){
 stopImport()
 const id=readSeq
 dialog('Reading Apple Health',`<div class="reading">${inlineLoader()}<p>Checking the last 90 days on this device…</p><progress value="0" max="100"></progress></div>${btn('close','Cancel','pill wide')}`)
 const fail=message=>{if(id!==readSeq)return;stopImport();dialog('Couldn’t import',note(E(message))+btn('pHealth','Try again','primary wide'))}
 try{
 const worker=healthWorker=new Worker('health-reader.js')
 worker.onerror=()=>fail('Try selecting the unzipped export.xml file in a recent browser.')
 worker.onmessage=({data})=>{
 if(id!==readSeq||!modal.open)return
 if(data.error)return fail(data.error)
 if(data.pct){$('progress').value=data.pct;return}
 worker.terminate();healthWorker=null;healthPreview=data.days
 const dates=Object.keys(data.days).sort()
 const options=healthTypes.filter(k=>dates.some(d=>data.days[d][k]!=null)).map(k=>{
 const d=dates.filter(x=>data.days[x][k]!=null).at(-1),v=k==='weight'?inUnit(data.days[d][k]):data.days[d][k]
 return `<label class="opt"><input type="checkbox" name="types" value="${k}" ${k!=='weight'?'checked':''}><span>${statsNames[k]}<small>${pretty(d)} · ${val(v)} ${unit(k)}</small></span></label>`
 }).join('')
 dialog('Review Apple Health',`<form id="p-import"><p>${dates.length} days · ${pretty(dates[0])} to ${pretty(dates.at(-1))}</p>${note('Choose what to save on this device. This replaces your previous import. Manual weight entries take priority.')}
 ${options}${data.multiple?note('Multiple sources found. Gym Up uses the highest daily total per metric from a single source to reduce overlap. Values may differ from Health.'):''}
 ${submit('Save selected data')}${btn('close','Cancel','text wide')}</form>`)
 }
 worker.postMessage({file,from:key(-89),to:key()})
 }catch{fail('Your browser could not open the reader. Please try Safari or Chrome.')}
}
function clearHealth(){
 stopImport();nativeData=null;linkState='off';delete state.health;bridge()?.postMessage('disconnect')
}
function healthReply({status,days}){
 if(!bridge())return
 linkState=status
 nativeData=status==='ready'&&days&&Object.keys(days).length?{days,updated:Date.now()}:null
 if(!modal.open)render()
 if($('#modalTitle')?.textContent==='Apple Health'){closeModal();render()}
 if(status==='none'||status==='error')toast(status==='none'?'No recent data. Check Health access.':'HealthKit unavailable. Try again on your iPhone.')
 if(status==='ready'&&page==='Dashboard')toast('Apple Health refreshed')
}
window.gymHealthResult=healthReply
function personalAction(a,id){
 switch(a){
 case 'pPrivacy':dialog('Dashboard settings',listItem('LockKeyhole','Your records',hub.signed?'Workouts, meals and training goals sync to your account. Apple Health imports, private photos and measurements stay here.':'Your progress stays in this browser. Anyone with access to this browser profile may see it.')+memberLink()+btn('pGoals','Edit fitness goals','pill wide')+btn('pHealth','Apple Health','pill wide')+btn('export','Export personal data','pill wide')+note('The downloaded file contains personal information. Keep it private. Live HealthKit readings are excluded.')+btn('reset','Clear local data and start fresh','wide text'));break
 case 'pEdit':editPrivate();break
 case 'pGoals':goalEditor();break
 case 'pRange':period=Number(id);pickedDay=0;redrawTrend();break
 case 'pMetric':closeModal();focusMetric(id);break
 case 'pMeasure':weightEditor(id);break
 case 'pHistory':weightHistory();break
 case 'pRemove':confirmAction('Remove weight entry?',pretty(id)+' · This will remove your manual record.','pRemoveYes:'+id,'Remove');break
 case 'pRemoveYes':delete state.personal.weights[id];commit('Entry removed');break
 case 'pHealth':healthSettings();break
 case 'pConnect':if(bridge()){closeModal();bridge().postMessage('connect');toast('Checking Apple Health…')}break
 case 'pDisconnect':nativeData=null;linkState='off';bridge()?.postMessage('disconnect');commit('Apple Health disconnected');break
 case 'pForget':confirmAction('Remove imported data?','This removes your saved snapshot from Gym Up. It leaves the original Apple Health data and manual measurements intact.','pForgetYes','Remove');break
 case 'pForgetYes':delete state.health;commit('Imported data removed');break
 }
}
function personalSubmit(form,f){task(async()=>{
 const original=state,p=prefs(),next={...state,personal:{...p,weights:{...p.weights}}}
 let message='Profile updated',metric
 if(form.id==='p-person'){
 let image=await personalPhoto(f.portrait)||p.image||''
 Object.assign(next.personal,{fullName:f.fullName.trim(),location:f.location.trim(),height:f.height,focus:f.focus,experience:f.experience,unit:f.unit,image})
 next.name=next.personal.fullName.split(' ')[0]
 }else if(form.id==='p-goals'){
 Object.assign(next,{goal:+f.goal,cal:+f.cal})
 Object.assign(next.personal,{steps:+f.steps,p:+f.p,c:+f.c,f:+f.f,goalWeight:inKg(f.goalWeight,p.unit)})
 message='Goals updated'
 }else if(form.id==='p-weight'){
 next.personal.weights[f.day]=inKg(f.kg,p.unit);metric='weight';message='Weight saved'
 }else if(form.id==='p-import'){
 const list=new FormData(form).getAll('types')
 if(!list.length)throw Error('Select at least one measurement.')
 const days={}
 for(const [d,values] of Object.entries(healthPreview)){
 let row=Object.fromEntries(Object.entries(values).filter(([k])=>list.includes(k)))
 if(Object.keys(row).length)days[d]=row
 }
 next.health={days,updated:Date.now()};message='Apple Health data imported';metric=list[0]
 }
 try{state=next;save()}catch{state=original;throw Error('Storage full. Free some space and try again.')}
 if(form.id==='p-person'&&!state.session)slide=recommendation({...prefs(),place:state.place})
 finishHub(message);if(metric)focusMetric(metric)
})}
document.addEventListener('change',async e=>{
 const t=e.target
 if(t.id==='healthFile'&&t.files[0])readExport(t.files[0])
 if(t.name==='portrait'&&t.files[0])try{let data=await personalPhoto(t.files[0]);if($('.faceEdit'))$('.faceEdit .avatar').outerHTML=visual({image:data},'avatar')}catch(err){failHub(err)}
 if(t.id==='metric')focusMetric(t.value)
 if(t.form?.id==='p-weight'&&t.name==='day')t.form.elements.kg.value=inUnit(prefs().weights[t.value])
})
document.addEventListener('input',e=>{if(e.target.id==='inspectDay')explorePoint(Number(e.target.value))})
document.addEventListener('pointermove',e=>{
 if(e.pointerType==='mouse'&&e.target.closest('.plot')){
 const rect=$('.plot').getBoundingClientRect()
 explorePoint(Math.round(((e.clientX-rect.left)/rect.width-.016667)/.966666*(period-1))-period+1)
 }
})


// JPEG output also works in Safari versions without WebP canvas encoding.
async function personalPhoto(file){
 if(!file?.size)return ''
 if(file.size>24000000)throw Error('Choose a photo under 24 MB.')
 const img=new Image(),url=URL.createObjectURL(file)
 try{
 img.src=url
 await img.decode()
 const d=Math.min(img.naturalHeight,img.naturalWidth)
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=Math.min(420,d)
 canvas.getContext('2d').drawImage(img,(img.naturalWidth-d)/2,(img.naturalHeight-d)/2,d,d,0,0,canvas.width,canvas.height)
 return canvas.toDataURL('image/jpeg',.86)
 }catch{throw Error('Could not open that image. Choose a JPEG or PNG photo.')}
 finally{URL.revokeObjectURL(url)}
}
