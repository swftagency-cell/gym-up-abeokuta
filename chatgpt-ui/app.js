'use strict'
const $=s=>document.querySelector(s), main=$('main'), modal=$('dialog')
const I=(n,size=20,fill=false)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill?'currentColor':'none'}" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[n]||icons.CircleDashed}</svg>`
const escapeHTML=s=>String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]))
const btn=(a,c,cl='',label='')=>`<button type="button" data-do="${a}" class="${cl}" ${label?'aria-label="'+label+'"':''}>${c}</button>`
const circle=(a,icon,label,cl='')=>btn(a,I(icon),'round '+cl,label)
const photo=(name,cl='')=>`<img ${state?.options?.dataSaver?'loading="lazy" decoding="async"':''} alt="" class="${cl}" src="images/${name}.webp">`
const number=n=>Number(n||0).toLocaleString('en-US')
const pages={Today:'LayoutGrid',Workouts:'Dumbbell',Nutrition:'Apple',Dashboard:'ChartSpline',Discover:'Compass',Community:'Users',Creators:'Users',Marketplace:'ShoppingBag'}
const plans=[
 ['Upper Body','Strength','upper',45,'Intermediate',['Dumbbell row','Bench press','Shoulder press','Lat pulldown','Biceps curl','Triceps extension','Push-up','Reverse fly']],
 ['Lower Body','Power','lower',40,'Intermediate',['Goblet squat','Reverse lunge','Hip thrust','Romanian deadlift','Calf raise','Step-up']],
 ['Cardio','Intervals','run',25,'Beginner',['Warm-up walk','Easy jog','Brisk walk','Steady run','Cool-down walk']],
 ['Full Body','Basics','warm',20,'Beginner',['Chair squat','Wall push-up','Glute bridge','Bird dog','Standing calf raise']],
 ['Mobility','Reset','flex',15,'Beginner',['Shoulder rolls','Cat-cow','Seated rotations','Hip circles','Ankle circles']],
 ['Pull','Essentials','upper',15,'Beginner',['Dumbbell row','Biceps curl','Reverse fly']],
 ['Bodyweight','Flow','warm',15,'Beginner',['Reverse lunge','Wall push-up','Glute bridge','Bird dog','Calf raise']],
 ['Dumbbell','Circuit','lower',25,'Intermediate',['Goblet squat','Dumbbell row','Shoulder press','Romanian deadlift','Biceps curl']]
]
const fallbackGyms=[
 {id:'forge',name:'Forge Fitness',area:'Oke-Ilewo',price:22000,type:'Strength',features:'Free weights, squat racks and locker rooms',hours:'6 am – 9 pm',pic:'gym0'},
 {id:'movement',name:'The Movement Club',area:'Ibara',price:18000,type:'Classes',features:'Group cycling, stretching studio and showers',hours:'7 am – 8 pm',pic:'gym1'},
 {id:'core',name:'Core Athletics',area:'Adigbe',price:15000,type:'Cardio',features:'Treadmills, functional turf and strength machines',hours:'6 am – 8 pm',pic:'gym2'}
]
const gymList=()=>typeof hub!=='undefined'&&Array.isArray(hub.gyms)?hub.gyms:[]
const date=(offset=0)=>{let d=new Date();d.setDate(d.getDate()+offset);return d}
const key=(offset=0)=>date(offset).toLocaleDateString('sv-SE')
const pretty=d=>new Date(d+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'})
function initial(sample=true){return {name:'Tobi',cal:2400,goal:5,seed:sample,joined:sample,start:key(sample?-10:0),workouts:sample?[52,38,60,32,46,0,55,35,45,0,48].flatMap((v,i)=>v?[{day:key(-1-i),title:['Lower Body Power','Cardio Intervals','Upper Body Strength'][i%3],mins:v}]:[]):[],meals:sample?[['Oats & banana',420,18,65,10],['Jollof rice & chicken',760,54,96,18],['Yogurt & almonds',300,20,23,13]].map(([name,kcal,p,c,f])=>({name,kcal,p,c,f,day:key()})):[],posts:[],likes:[],comments:{},saved:[],visits:{},read:false,session:null}}
let state=initial(false), page='Today',slide=state.session?.plan||0, week=0,gymFilter='All',displaySaved=false
let toastTimer
function toast(t){$('#toast').textContent=t;$('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),2800)}
function dialog(title,body){releaseMark();modal.classList.remove('sheet','mbGym');queueMicrotask(mobileWake);modal.innerHTML=`<div class="dialogHead"><h2 id="modalTitle">${title}</h2>${circle('close','X','Close')}</div>${body}`;if(!modal.open)modal.showModal();modal.scrollTop=0;refreshMark()}
function closeModal(){releaseMark();modal.classList.remove("sheet");stopImport();modal.close();modal.innerHTML='';stopCamera()}
modal.addEventListener('cancel',e=>{e.preventDefault();closeModal()})
modal.addEventListener('click',e=>{if(e.target===modal){const b=modal.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)closeModal()}})
function commit(msg){save();closeModal();render();if(msg)toast(msg)}
const head=(eyebrow,title,actions='')=>`<div class="intro"><div><div class="eyebrow">${eyebrow}</div><h1>${title}<em>.</em></h1></div><div class="actions">${actions}</div></div>`
function render(){
 if(!appReady)return
 if(isEntry())return entryView()
 document.body.classList.remove('entrance')
 headerView()
 main.innerHTML=({Settings:settingsPage,Dashboard:personalDashboard,Today:home,Workouts:workouts,Nutrition:nutritionPage,Discover:discover,Community:community,Creators:creators,Marketplace:marketplace})[page]()
 betaPage();shelfTitle();if(page==="Dashboard")explorePoint(pickedDay)
}
function streak(){let n=0,i=state.workouts.some(w=>w.day===key())?0:1;while(state.workouts.some(w=>w.day===key(-i++)))n++;return n}
const logButton=()=>btn('log',I('Plus',19)+'Log workout','primary','Log workout')
function home(){
 const hour=date().getHours()
 return head(I('CalendarDays',16)+date().toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'}),`Good ${hour<12?'morning':hour<17?'afternoon':'evening'}, ${E(privateName().split(' ')[0])}`,(streak()?btn('streak',I('Flame',23,true)+streak()+'-day streak','streak'):'')+logButton())+
 (todayWidgets().enabled.includes('brief')?'':planToday())+pgToday()+widgetPanel()
}
function hero(){
 let [a,b,pic,min,level,moves]=plans[slide]
 const solo=state.session?.plan===slide&&state.session.solo
 if(solo){a=escapeHTML(solo);b='';moves=[solo];pic=plans[slide][2]}
 return `<div class="heroImg ${pic}">${photo(pic)}</div><div class="heroText"><div class="tag">${I('Zap',16,true)} ${(todayWidgets().enabled.includes('brief')||state.trainingWeek||allProgrammes().some(inProgress))?'Other workouts':"Today's workout"}</div><h2>${a}<br>${b}</h2>
 <div class="meta"><span>${I('Clock3',17)}${solo?'In progress':min+' min'}</span><span>${I('Dumbbell',18)}${moves.length} exercise${solo?'':'s'}</span><span>${I('ChartNoAxesColumn',18)}${level}</span></div>
 <div class="row">${btn(state.session?.plan===slide?'resumeSession':'start:'+slide,I('Play',16,true)+(state.session?.plan===slide?'Resume workout':'Start workout'),'primary orange')}${solo?btn('movement:'+exercises.find(m=>m.name===solo).id,'Watch demo','view'):btn('details:'+slide,'View plan','view')}</div></div>
 <div class="carousel">${plans.map((p,i)=>btn('slide:'+i,'',i===slide?'current':'','Show '+p[0]+' '+p[1])).join('')}</div>
 <div class="heroNav">${circle('slide:'+((slide+plans.length-1)%plans.length),'ChevronLeft','Previous workout')}${circle('slide:'+((slide+1)%plans.length),'ChevronRight','Next workout')}</div>`
}
const todayMeals=()=>state.meals.filter(m=>m.day===key())
const sum=(items,field)=>items.reduce((v,m)=>v+(Number(m[field])||0),0)
const bar=(pct,color='var(--orange)')=>`<div class="track"><div style="--pct:${Math.min(100,pct)}%;background:${color}"></div></div>`
function nutrition(){
 const meals=todayMeals(),k=sum(meals,'kcal'),pct=Math.min(1,k/Math.max(1,state.cal))
 return `<div class="card fuel"><div class="between"><h2>Nutrition</h2>${circle('food','Plus','Add food')}</div>
 <div class="nutriBody"><button type="button" class="ring" data-do="${page==='Nutrition'?'profile':'nav:Nutrition'}" aria-label="${k} calories of ${state.cal}. ${page==='Nutrition'?'Edit goal':'View meals'}">
 <svg viewBox="0 0 160 160"><circle cx="80" cy="80" r="73" fill="none" stroke="#efefed" stroke-width="11"/><circle cx="80" cy="80" r="73" fill="none" stroke="var(--orange)" stroke-width="11" stroke-linecap="round" pathLength="100" stroke-dasharray="${pct*100} 100" transform="rotate(-90 80 80)" class="progress"/><circle cx="80" cy="80" r="62" fill="none" stroke="#ccc" stroke-width="3" pathLength="240" stroke-dasharray=".65 3.35"/></svg>
 <div>${I('Flame',23,true)}<strong>${number(k)}</strong><small>/ ${number(state.cal)} kcal</small></div></button>
 <div class="macros">${[['Protein','p',prefs().p,'var(--orange)'],['Carbs','c',prefs().c,'#edae31'],['Fat','f',prefs().f,'#5b9b88']].map(([name,id,goal,col])=>{const v=Math.round(sum(meals,id));return `<div><div class="between"><b>${name}</b><small><b>${v}</b> / ${goal}g</small></div>${bar(100*v/Math.max(1,goal),col)}</div>`}).join('')}</div></div>
 ${btn('scan',`<span class="scanicon">${I('ScanLine',25)}</span><span>Scan food<small>Photo, text or barcode</small></span><span class="dish">${photo('meal')}</span>`,'scanTile')}</div>`
}
function activity(){
 let days=Array.from({length:7},(_,i)=>i-6-week*7), mins=days.map(d=>sum(state.workouts.filter(w=>w.day===key(d)),'mins')), total=mins.reduce((a,b)=>a+b,0),count=state.workouts.filter(w=>days.some(d=>key(d)===w.day)).length
 return `<div class="between"><h2>Activity</h2><select id="week" aria-label="Activity period">${['Last 7 days','Previous 7 days','2 weeks ago','3 weeks ago'].map((w,i)=>`<option value="${i}" ${i===week?'selected':''}>${w}</option>`).join('')}</select></div>
 <div class="totals"><div><strong>${count}<small> / ${state.goal}</small></strong> Workouts</div><div><strong>${Math.floor(total/60)}<small>h</small> ${total%60}<small>m</small></strong> Active time</div></div>
 <div class="chart">${days.map((d,i)=>btn('day:'+d,`<span class="column"><i style="--height:${100*mins[i]/Math.max(...mins,60)}%;--delay:${i*.05}s"></i></span><span>${date(d).toLocaleDateString('en',{weekday:'short'})}</span><div class="tip">${mins[i]} min</div>`,d===0?'now':'',pretty(key(d))+', '+mins[i]+' minutes')).join('')}</div>`
}
function challenge(){
 const elapsed=Math.max(0,Math.round((Date.parse(key())-Date.parse(state.start))/86400000))
 const done=[...new Set(state.workouts.filter(w=>w.day>=state.start&&(Date.parse(w.day)-Date.parse(state.start))/86400000<28).map(w=>w.day))].length
 const extraCount=hub.challengeStats?.enrolledCount||0
 return `<div class="card challenge"><div class="between"><h2>Crew challenge</h2>${circle('challenge','ChevronRight','View challenge')}</div>
 <div class="challengeBody">
  <div class="challengeCopy"><div class="label">${state.joined?elapsed>=28?'Finished':28-elapsed+' days left':'Open to join'}</div>
   <h3>4-week<br>consistency</h3>
   <small>${extraCount?number(extraCount)+' joined':'Train on 16 days'}</small>
  </div>
  <div class="badgeArt"><img src="medal.svg" alt=""></div>
 </div>
 ${state.joined?`<div class="between result"><b>${done} / 16 days</b><small>${Math.min(100,Math.round(100*done/16))}%</small></div>${bar(done*100/16)}`:btn('join','Join challenge','primary')}</div>`
}
function nearby(){
 const g=gymList().find(g=>inPlace(gymArea(g)))
 return '<div class="card nearby"><div class="between"><h2>Find a gym</h2>'+btn('nav:Discover','View all','text')+'</div>'+
 btn(g?'gym:'+E(g.id):'nav:Discover',(g?clubPic(g):photo('gym0'))+'<span><strong>'+E(g?.name||browseArea||'Explore Nigeria')+'</strong><small>'+I('MapPin',15)+E(g?gymArea(g):'Search by area or city')+'</small></span>','local')+'</div>'
}

const input=(label,name,value='',attrs='')=>`<label>${label}<input name="${name}" value="${escapeHTML(value)}" ${attrs}></label>`
const submit=t=>`<button class="primary wide orange" type="submit">${t}</button>`
const note=text=>`<p class="note">${text}</p>`
const empty=text=>`<div class="empty">${text}</div>`
const listItem=(icon,title,sub,action='')=>`<div class="item"><div class="symbol">${I(icon)}</div><div class="grow"><b>${escapeHTML(title)}</b><small>${escapeHTML(sub)}</small></div>${action}</div>`
function historyRows(day){return state.workouts.map(({title,day:d,mins,setLog},i)=>!day||day===d?listItem('Dumbbell',title,pretty(d)+' · '+mins+' min'+(setLog?.length?' · '+setLog.length+(setLog.length===1?' set':' sets'):''),(setLog?.length?circle('fitHistory:'+i,'ClipboardList','View sets for '+escapeHTML(title)):'')+circle('rpCard:'+i,'Share2','Share workout')+circle('deletework:'+i,'Trash2','Remove workout')):'').join('')||empty('No workouts logged yet.')}
function mealRowHtml(m,i,includeDate=false){
 const slot=m.slot?`<span class="slotTag">${escapeHTML(m.slot)}</span>`:''
 const sub=(includeDate?pretty(m.day)+' · ':'')+m.kcal+' kcal · '+m.p+'g protein'+(m.c!=null?' · '+m.c+'g carbs':'')+(m.grams?' · '+m.grams+' g':'')
 return `<div class="item"><div class="symbol">${I('Utensils')}</div><div class="grow"><b>${slot}${escapeHTML(m.name)}</b><small>${escapeHTML(sub)}</small></div>${circle('deletemeal:'+i,'Trash2','Remove meal')}</div>`
}
function nutritionPage(){
 return head('Nutrition','Food',btn('barcode',I('ScanBarcode',18)+'Barcode','pill')+btn('food',I('Plus')+'Add food','primary','Add food'))+
 `<section class="two"><div>${nutrition()}<div class="card kitchenEntry">${tile('kit11Tab:ideas','Utensils','My kitchen','Meal ideas, recipes and frequent foods')}</div><div class="card mealShortcuts">${btn('dishSaved',I('Bookmark',17)+'Usual meals','pill')}${btn('dishBuild',I('Plus',17)+'Build a plate','pill')}</div><div class="card"><h2>Daily goals</h2>${listItem('Target',number(state.cal)+' kcal','Edit calorie and workout goals',circle('profile','Pencil','Edit daily goals'))}${note('Targets can be edited in your dashboard. Food energy and nutrients are estimates and vary by recipe and serving size.')}</div></div>
 <div class="card"><div class="between"><h2>Today’s meals</h2><small>${todayMeals().length} logged</small></div>${state.meals.map((m,i)=>m.day===key()?mealRowHtml(m,i,false):'').join('')||empty('Scan a meal, scan a barcode, or add food to get started.')}
 <div class="fields" style="margin-top:12px">${btn('scan',I('ScanLine')+'Scan meal photo','primary orange wide')}${btn('barcode',I('ScanBarcode')+'Scan barcode','primary wide')}</div>
 ${state.meals.some(m=>m.day!==key())?'<h3>Earlier meals</h3>'+state.meals.map((m,i)=>m.day!==key()?mealRowHtml(m,i,true):'').join(''):''}</div></section>`
}
function gymBookingFor(g){
 const serverBooking=typeof hub!=='undefined'&&hub.myVisits?.find(v=>v.gymId===g.id)
 if(serverBooking)return {day:serverBooking.day,status:serverBooking.status}
 if(state.visits[g.id])return {day:state.visits[g.id],status:'LOCAL'}
 return null
}
function seconds(){let s=state.session;return s?Math.floor((s.time+(s.start?Date.now()-s.start:0))/1000):0}
const timeText=()=>Math.floor(seconds()/60).toString().padStart(2,'0')+':'+(seconds()%60).toString().padStart(2,'0')
setInterval(()=>{if($('#timer'))$('#timer').textContent=timeText()},500)
function confirmAction(t,sub,action,label){dialog(t,note(sub)+btn(action,label,'primary wide')+btn('close','Cancel','wide text'))}
function toggle(arr,x){if(arr.includes(x))arr.splice(arr.indexOf(x),1);else arr.push(x)}
function action(a,arg){
 if(a.startsWith('ds'))return deskAction(a,arg)
 if(a.startsWith('bs'))return betaAction(a,arg)
 if(a.startsWith('guide'))return guideAction(a,arg)
 if(a.startsWith('kit11'))return kitchenAction(a,arg)
 if(a.startsWith('show11'))return showAction(a,arg)
 if(a.startsWith('rc'))return recoveryAction(a,arg)
 if(a.startsWith('mb'))return mobileAction(a,arg).catch(failHub)
 if(a.startsWith('rp'))return rpAction(a,arg)
 if(a.startsWith('jr'))return jAction(a,arg)
 if(a==='labelMode'||a==='plateMode')return scannerHome(a==='labelMode')
 if(a.startsWith('coach'))return coachAction(a,arg)
 if(a.startsWith('cc'))return ccAction(a,arg)
 if(a.startsWith('level'))return discoverAction(a,arg)
 if(a.startsWith('acct'))return accountAction(a,arg)
 if(a.startsWith('dish'))return dishAction(a,arg)
 if(a.startsWith('weekPlan'))return plannerAction(a,arg)
 if(a.startsWith('br'))return branchAction(a,arg)
 if(a.startsWith('bell'))return inboxAction(a,arg)
 if(a.startsWith('pg'))return programmeAction(a,arg)
 if(a.startsWith('look'))return appearanceActions(a,arg)
 if(a.startsWith('social'))return socialAction(a,arg)
 if(a.startsWith('fit'))return studioAction(a,arg)
 const i=Number(arg),s=state.session
 switch(a){
 case 'nav':navigate(arg);break
 case 'close':closeModal();break
 case 'slide':slide=i;if($('#hero'))$('#hero').innerHTML=hero();break
 case 'details':routine(i);break
 case 'resumeSession':if(!s)return;if(!s.start)s.start=Date.now();return action('start',s.plan)
 case 'start':
 if(s&&s.plan!==i){dialog('Workout in progress',note('Finish or discard your current session before starting another.')+btn('resumeSession','Return to workout','primary wide'));break}
 if(i>=0)slide=i;state.session??={plan:i,start:Date.now(),time:0,done:[]};save();render();routine(i,true);break
 case 'pause':if(s.start){s.time+=Date.now()-s.start;s.start=0}else s.start=Date.now();save();routine(s.plan,true);break
 case 'discard':confirmAction('Discard workout?','This clears your timer and completed exercises.','discardYes','Discard');break
 case 'discardYes':state.session=null;commit();break
 case 'finish':if(!finishedSets(s).length){toast('Check a set to finish this workout.');break}if(s.start)action('pause');workoutForm(true);break
 case 'log':workoutForm(false);break
 case 'day':dialog(pretty(key(i)),historyRows(key(i))+btn('logDay:'+i,'Log workout','primary wide'));break
 case 'logDay':workoutForm(false,i);break
 case 'deletework':case 'deletemeal':confirmAction('Remove entry?','Your progress will be recalculated.','erase:'+a+i,'Remove');break
 case 'erase':{
  const isWork=arg.startsWith('deletework'),idx=parseInt(arg.slice(10)),list=isWork?state.workouts:state.meals
  const removed=list.splice(idx,1)[0]
  if(isWork&&removed)for(const [index,d] of (state.trainingWeek?.days||[]).entries()){
   if((removed.idem&&d.completed===removed.idem)||(removed.weekId===state.trainingWeek.id&&removed.weekIndex===index))delete d.completed
  }
  removeEntry(isWork?'workouts':'meals',removed)
  commit('Entry removed');break
 }
 case 'streak':dialog('Your streak',listItem('Flame',streak()+' days','Consecutive days with a workout')+note('Log at least one session on each training day. Take rest days when you need them. Your history and challenge progress will stay here.')+btn('nav:Workouts','View history','primary wide'));break
 case 'profile':personalAction('pGoals');break
 case 'reset':confirmAction('Clear all local data?','This clears progress photos, measurements, local logs, drafts, sample orders and preferences. Your shared profile, posts and real orders will remain.','resetYes','Clear everything');break
 case 'resetYes':resetDevice();break
 case 'export':return task(prepareExport)
 case 'alerts':showUpdates();break
 case 'challenge':dialog('4-week consistency',`<div class="art"><img src="medal.svg" width="125" alt=""></div>`+note('Train on 16 different days over four weeks. Each day with a logged workout counts once. Your progress syncs privately with your account.')+(state.joined?listItem('CalendarDays',pretty(state.start)+' – '+pretty(new Date(Date.parse(state.start)+27*86400000).toISOString().slice(0,10)),'Challenge period')+btn('nav:Workouts','View workouts','primary wide'):btn('join','Join challenge','primary wide')));break
 case 'join':
  state.joined=true;state.start=key()
  if(hub?.signed&&hub.challengeStats?.id){
   gymFetch('/api/challenges/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({challengeId:hub.challengeStats.id,weeklyGoalSnapshot:state.goal})}).then(()=>sync()).catch(()=>{})
  }
  commit('Challenge joined');break
 case 'region':chooseArea();break
 case 'regionPick':selectArea(placeRows[i]);break
 case 'regionClear':selectArea('');break
 case 'delivery':shopMode=arg;if(category==='Plans'&&arg!=='All')category='All';render();break
 case 'movement':movementView(exercises[i]);break
 case 'libView':replaceRoute(arg==='Programmes'?'Workouts/programmes':'Workouts');trainFilter.view=arg;trainFilter.saved=false;render();break
 case 'libSaved':trainFilter.saved=!trainFilter.saved;render();break
 case 'keepPlan':toggle(state.routines??=[],workoutKey(i));save();render();toast(state.routines.includes(workoutKey(i))?'Saved on this device':'Workout removed from saved');break
 case 'libReset':Object.assign(trainFilter,{query:'',kit:'Equipment',level:'Level',limit:'Any length',saved:false});render();break
 case 'resetGyms':
 if(clubPrice||clubFeature||gymQuery||displaySaved||gymFilter!=='All'){clubFeature=clubPrice='';gymQuery='';displaySaved=false;gymFilter='All';render()}
 else if(browseArea)selectArea('')
 else navigate('Workouts')
 break
 case 'filter':gymFilter=arg;render();break
 case 'ackGyms':delete state.legacyGymChoices;save();render();break
 case 'saved':displaySaved=!displaySaved;render();break
 case 'save':toggle(state.saved,arg);save();render();break
 case 'gym':if(branch(arg))branchProfile(branch(arg));break
 case 'unplan':{
  const g=gymList().find(g=>g.id===arg);if(!g)return
  delete state.visits[g.id]
  if(hub?.signed&&g?.id){
   task(async()=>{await update({op:'cancel_visit',gymId:g.id});commit('Visit cancelled')})
  }else commit('Visit removed')
  break
 }
 default:if(a.startsWith('u')&&a!=='upload')uiAction(a,arg);else if(a.startsWith('x'))hubAction(a,arg);else if(a.startsWith('p'))personalAction(a,arg);else scanAction(a,arg)
 }
}
function workoutForm(finish,d=0){let s=state.session;dialog(finish?'Session recap':'Log workout',`<form id="log" data-finish="${finish}">${finish?recapSets(s)+(finishedSets(s).length?'<label>How did that feel?<select name="effort"><option value="">Skip feedback</option><option>Easy</option><option>Steady</option><option>Hard</option></select></label><small>Your coach uses this when suggesting future sessions.</small>':''):''}${input('Workout','title',finish?sessionTitle(s):'','required maxlength="60" placeholder="e.g. Evening run"')}<label>Activity<select name="category">${['Strength','Cardio','Mobility','Group Class','Recovery'].map(c=>'<option '+(finish&&c===(s.dayPlan?pgCategory(s.dayPlan):s.plan===2?'Cardio':s.plan===4?'Mobility':'Strength')?'selected':'')+'>'+c+'</option>').join('')}</select></label>${input('Duration (minutes)','mins',finish?Math.max(1,Math.round(seconds()/60)):30,'required type="number" min="1" max="1440"')}${input('Date','day',key(d),'type="date" max="'+key()+'" required')}${submit('Save workout')}</form>`)}
document.addEventListener('click',e=>{const el=e.target.closest('[data-do]');if(el?.matches('nav [data-do^="nav:"]'))return mobileTab(el.dataset.do.split(':')[1]);if(el)action(...el.dataset.do.split(':'))})
document.addEventListener('change',e=>{if(e.target.id==='week'){week=+e.target.value;$('.weekly').innerHTML=activity()}})
document.addEventListener('submit',e=>{
 e.preventDefault();const form=e.target, f=Object.fromEntries(new FormData(form)),id=form.dataset.id
 for(const el of form.querySelectorAll('input[required],textarea[required]'))if(!el.value.trim()){el.focus();toast('Please enter a value');return}
 if(form.id==='dsForm')return task(()=>deskSubmit(form.dataset.kind,id,f))
 if(form.id==='kitchenRecipe')return saveRecipe(f)
 if(form.id==='recipePortion')return plateStart([batchRow(state.cookbook[+id],+f.amount)],'Recipe · Per serving','MANUAL')
 if(form.id==='mbCheck')return mobileResults(f)
 if(form.id.startsWith('rp'))return rpSubmit(form,f,id)
 if(form.id.startsWith('jr'))return jSubmit(form,f)
 if(form.id==='ccVideo')return task(()=>uploadCoach(f))
 if(['ccPage','ccCreate'].includes(form.id))return ccSubmit(form,f)
 if(form.classList.contains('clubForm'))return clubSubmit(form,f)
 if(form.id==='coachForm')return coachBuild(f)
 if(form.id==='weekSettings')return previewWeek()
 if(form.id==='accountFields')return task(()=>accountSubmit(form.dataset.intent,f))
 if(form.id==='plateReview')return plateLog(f)
 if(form.id==='dishEdit')return dishUpdate(Number(id),f)
 if(form.id==='dishForm')return dishPut({name:f.name.trim(),label:'1 serving',portion:1,base:1,grams:false,values:plateKeys.map((_,i)=>Number(f['n'+i]))})
 switch(form.id){
 case 'log':{
  const entry={...f,mins:+f.mins,category:f.category||'Strength'}
  if(form.dataset.finish==='true'){
   const s=state.session
   entry.setLog=finishedSets(s)
   if(f.effort&&entry.setLog.length)entry.setLog[0].effort=f.effort
   delete entry.effort
   if(s.weekId){
    entry.weekId=s.weekId;entry.weekIndex=s.weekIndex
    if(s.coached&&state.trainingWeek?.id===s.weekId){
     const scheduled=state.trainingWeek.days[s.weekIndex]
     const {title,mins,reason,moves}=s.dayPlan
     Object.assign(scheduled,{title,mins,reason,moves:moves.map(({alternative,...move})=>move)})
    }
   }
   if(s.programmeId){
    Object.assign(entry,{programmeId:s.programmeId,programmeDay:s.programmeDay})
    const pack=packList().find(p=>p.kind==='programme'&&p.id===s.programmeId)
    if(pack&&pack.done===s.programmeDay)pack.done++
   }
  }
  state.workouts.unshift(entry)
  if(form.dataset.finish==='true')state.session=null
  saveEntry('workouts',entry)
  if(entry.weekId&&state.trainingWeek?.id===entry.weekId)state.trainingWeek.days[entry.weekIndex].completed=entry.idem||true
  commit('Workout saved');showEarnedRank(entry);break
 }
 case 'visit':{
  const g=gymList().find(g=>g.id===id);if(!g)return
  if(!hub.signed)state.visits[id]=f.day
  if(hub?.signed&&g?.id){
   task(async()=>{await update({op:'book_visit',gymId:g.id,gymName:g.name,day:f.day,note:f.note||''});commit('Visit request sent to '+E(g.name)+' for '+pretty(f.day))})
  }else commit('Visit saved for '+pretty(f.day))
  break
 }
 default:if(form.id==='intake')nextStep(form);else if(form.id.startsWith('u-'))authSubmit(form,f);else if(form.id.startsWith('x'))hubSubmit(form,f);else if(form.id.startsWith('p-'))personalSubmit(form,f);else submitMeal(form,f)
 }
})
let startX
main.addEventListener('touchstart',e=>{startX=e.target.closest('#hero')?e.touches[0].clientX:null},{passive:true})
main.addEventListener('touchend',e=>{if(startX==null)return;let dx=e.changedTouches[0].clientX-startX;if(Math.abs(dx)>60)action('slide',(slide+(dx<0?1:plans.length-1))%plans.length);startX=null})
