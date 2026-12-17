'use strict'
const $=s=>document.querySelector(s), main=$('main'), modal=$('dialog')
const I=(n,size=20,fill=false)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill?'currentColor':'none'}" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[n]||icons.CircleDashed}</svg>`
const escapeHTML=s=>String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]))
const btn=(a,c,cl='',label='')=>`<button type="button" data-do="${a}" class="${cl}" ${label?'aria-label="'+label+'"':''}>${c}</button>`
const circle=(a,icon,label,cl='')=>btn(a,I(icon),'round '+cl,label)
const photo=(name,cl='')=>`<img alt="" class="${cl}" src="images/${name}.webp">`
const number=n=>Number(n||0).toLocaleString('en-US')
const pages={Today:'LayoutGrid',Workouts:'Dumbbell',Nutrition:'Apple',Dashboard:'ChartSpline',Discover:'Compass',Community:'Users',Marketplace:'ShoppingBag'}
const plans=[
 ['Upper Body','Strength','upper',45,'Intermediate',['Dumbbell row','Bench press','Shoulder press','Lat pulldown','Biceps curl','Triceps extension','Push-up','Reverse fly']],
 ['Lower Body','Power','lower',40,'Intermediate',['Goblet squat','Reverse lunge','Hip thrust','Romanian deadlift','Calf raise','Step-up']],
 ['Cardio','Intervals','run',25,'Beginner',['Warm-up walk','Easy jog','Brisk walk','Steady run','Cool-down walk']],
 ['Full Body','Basics','warm',20,'Beginner',['Chair squat','Wall push-up','Glute bridge','Bird dog','Standing calf raise']],
 ['Mobility','Reset','flex',15,'Beginner',['Shoulder rolls','Cat-cow','Seated rotations','Hip circles','Ankle circles']]
]
const fallbackGyms=[
 {id:'forge',name:'Forge Fitness',area:'Oke-Ilewo',price:22000,type:'Strength',features:'Free weights, squat racks and locker rooms',hours:'6 am – 9 pm',pic:'gym0'},
 {id:'movement',name:'The Movement Club',area:'Ibara',price:18000,type:'Classes',features:'Group cycling, stretching studio and showers',hours:'7 am – 8 pm',pic:'gym1'},
 {id:'core',name:'Core Athletics',area:'Adigbe',price:15000,type:'Cardio',features:'Treadmills, functional turf and strength machines',hours:'6 am – 8 pm',pic:'gym2'}
]
const gymList=()=>typeof hub!=='undefined'&&hub.gyms?.length?hub.gyms:fallbackGyms
const date=(offset=0)=>{let d=new Date();d.setDate(d.getDate()+offset);return d}
const key=(offset=0)=>date(offset).toLocaleDateString('sv-SE')
const pretty=d=>new Date(d+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'})
function initial(sample=true){return {name:'Tobi',cal:2400,goal:5,seed:sample,joined:sample,start:key(sample?-10:0),workouts:sample?[52,38,60,32,46,0,55,35,45,0,48].flatMap((v,i)=>v?[{day:key(-1-i),title:['Lower Body Power','Cardio Intervals','Upper Body Strength'][i%3],mins:v}]:[]):[],meals:sample?[['Oats & banana',420,18,65,10],['Jollof rice & chicken',760,54,96,18],['Yogurt & almonds',300,20,23,13]].map(([name,kcal,p,c,f])=>({name,kcal,p,c,f,day:key()})):[],posts:[],likes:[],comments:{},saved:[],visits:{},read:false,session:null}}
let state=initial(false), page='Today',slide=state.session?.plan||0, week=0,gymFilter='All',displaySaved=false
let stateSyncTimer=null
function save(skipRemote=false){
 localStorage.setItem(deviceKey('logs'),JSON.stringify(state))
 if(!skipRemote&&typeof hub!=='undefined'&&hub.signed){
  clearTimeout(stateSyncTimer)
  stateSyncTimer=setTimeout(()=>{
   fetch('/api/update',{method:'POST',headers:{'Content-Type':'application/json','x-gym-up':'1'},body:JSON.stringify({op:'sync_state',state})}).catch(()=>{})
  },350)
 }
}
let toastTimer
function toast(t){$('#toast').textContent=t;$('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),2800)}
function dialog(title,body){modal.classList.remove('sheet');modal.innerHTML=`<div class="dialogHead"><h2 id="modalTitle">${title}</h2>${circle('close','X','Close')}</div>${body}`;if(!modal.open)modal.showModal();modal.scrollTop=0}
function closeModal(){modal.classList.remove("sheet");stopImport();modal.close();modal.innerHTML='';stopCamera()}
modal.addEventListener('cancel',e=>{e.preventDefault();closeModal()})
modal.addEventListener('click',e=>{if(e.target===modal){const b=modal.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)closeModal()}})
function commit(msg){save();closeModal();render();if(msg)toast(msg)}
const head=(eyebrow,title,actions='')=>`<div class="intro"><div><div class="eyebrow">${eyebrow}</div><h1>${title}<em>.</em></h1></div><div class="actions">${actions}</div></div>`
function render(){
 if(!appReady)return
 if(isEntry())return entryView()
 document.body.classList.remove('entrance')
 headerView()
 main.innerHTML=({Settings:settingsPage,Dashboard:personalDashboard,Today:home,Workouts:workouts,Nutrition:nutritionPage,Discover:discover,Community:community,Marketplace:marketplace})[page]()
 shelfTitle();if(page==="Dashboard")explorePoint(pickedDay)
}
function streak(){let n=0,i=state.workouts.some(w=>w.day===key())?0:1;while(state.workouts.some(w=>w.day===key(-i++)))n++;return n}
const logButton=()=>btn('log',I('Plus',19)+'Log workout','primary','Log workout')
function home(){
 const hour=date().getHours()
 return head(I('CalendarDays',16)+date().toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'}),`Good ${hour<12?'morning':hour<17?'afternoon':'evening'}, ${E(privateName().split(' ')[0])}`,(streak()?btn('streak',I('Flame',23,true)+streak()+'-day streak','streak'):'')+logButton())+
 `<section class="dashboard"><div id="hero">${hero()}</div>${nutrition()}</section><section class="secondary"><div class="card weekly">${activity()}</div>${challenge()}${nearby()}</section>${todayHealth()}${homeShop()}`
}
function hero(){
 let [a,b,pic,min,level,moves]=plans[slide]
 return `<div class="heroImg ${pic}">${photo(pic)}</div><div class="heroText"><div class="tag">${I('Zap',16,true)} Today's workout</div><h2>${a}<br>${b}</h2>
 <div class="meta"><span>${I('Clock3',17)}${min} min</span><span>${I('Dumbbell',18)}${moves.length} exercises</span><span>${I('ChartNoAxesColumn',18)}${level}</span></div>
 <div class="row">${btn('start:'+slide,I('Play',16,true)+(state.session?.plan===slide?'Resume workout':'Start workout'),'primary orange')}${btn('details:'+slide,'View plan','view')}</div></div>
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
 ${btn('scan',`<span class="scanicon">${I('ScanLine',25)}</span><span>Scan food<small>AI photo, barcode & calories</small></span><span class="dish">${photo('meal')}</span>`,'scanTile')}</div>`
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
 const extraCount=Math.max(12,(typeof hub!=='undefined'&&hub.challengeStats?.enrolledCount?hub.challengeStats.enrolledCount-3:12))
 return `<div class="card challenge"><div class="between"><h2>Crew challenge</h2>${circle('challenge','ChevronRight','View challenge')}</div>
 <div class="badgeArt"><img src="medal.svg" alt=""></div><div class="challengeCopy"><div class="label">${state.joined?elapsed>=28?'Finished':28-elapsed+' days left':'Open to join'}</div><h3>4-week<br>consistency</h3></div>
 <div class="people">${photo('ada')}${photo('wale')}${photo('tobi')}<small>+${extraCount}</small></div>
 ${state.joined?`<div class="between result"><b>${done} / 16 days</b><small>${Math.min(100,Math.round(100*done/16))}%</small></div>${bar(done*100/16)}`:btn('join','Join challenge','primary')}</div>`
}
function nearby(){
 const g=gymList()[0]
 return `<div class="card nearby"><div class="between"><h2>Gyms nearby</h2>${btn('nav:Discover','View all','text')}</div><button type="button" class="local" data-do="gym:0">${photo(g.pic||'gym0')}<span><strong>${escapeHTML(g.name)}</strong><small>${I('MapPin',15)} ${escapeHTML(g.area)}, Abeokuta</small></span></button></div>`
}

const input=(label,name,value='',attrs='')=>`<label>${label}<input name="${name}" value="${escapeHTML(value)}" ${attrs}></label>`
const submit=t=>`<button class="primary wide orange" type="submit">${t}</button>`
const note=text=>`<p class="note">${text}</p>`
const empty=text=>`<div class="empty">${text}</div>`
const listItem=(icon,title,sub,action='')=>`<div class="item"><div class="symbol">${I(icon)}</div><div class="grow"><b>${escapeHTML(title)}</b><small>${escapeHTML(sub)}</small></div>${action}</div>`
function historyRows(day){return state.workouts.map(({title,day:d,mins},i)=>!day||day===d?listItem('Dumbbell',title,pretty(d)+' · '+mins+' min',circle('xshare:'+i,'Share2','Share workout')+circle('deletework:'+i,'Trash2','Remove workout')):'').join('')||empty('No workouts logged yet.')}
function workouts(){
 return head('Training library','Workouts',logButton())+`<section class="three">${plans.map(([a,b,pic,min,level,moves],i)=>`<button type="button" class="local plan" data-do="details:${i}">${photo(pic)}<span><strong>${a} ${b}</strong><small>${min} min · ${moves.length} exercises · ${level}</small></span></button>`).join('')}</section>
 ${planLibrary()}<section class="two"><div class="card weekly">${activity()}</div><div class="card"><h2>Workout history</h2>${historyRows()}</div></section>`
}
function mealRowHtml(m,i,includeDate=false){
 const slot=m.slot?`<span class="slotTag">${escapeHTML(m.slot)}</span>`:''
 const sub=(includeDate?pretty(m.day)+' · ':'')+m.kcal+' kcal · '+m.p+'g protein'+(m.c!=null?' · '+m.c+'g carbs':'')+(m.grams?' · '+m.grams+' g':'')
 return `<div class="item"><div class="symbol">${I('Utensils')}</div><div class="grow"><b>${slot}${escapeHTML(m.name)}</b><small>${escapeHTML(sub)}</small></div>${circle('deletemeal:'+i,'Trash2','Remove meal')}</div>`
}
function nutritionPage(){
 return head('Daily log','Nutrition',btn('barcode',I('ScanBarcode',18)+'Barcode','pill')+btn('food',I('Plus')+'Add food','primary','Add food'))+
 `<section class="two"><div>${nutrition()}<div class="card"><h2>Daily goals</h2>${listItem('Target',number(state.cal)+' kcal','Edit calorie and workout goals',circle('profile','Pencil','Edit daily goals'))}${note('Targets can be edited in your dashboard. Food energy and nutrients are estimates and vary by recipe and serving size.')}</div></div>
 <div class="card"><div class="between"><h2>Today’s meals</h2><small>${todayMeals().length} logged</small></div>${state.meals.map((m,i)=>m.day===key()?mealRowHtml(m,i,false):'').join('')||empty('Scan a meal, scan a barcode, or add food to get started.')}
 <div class="fields" style="margin-top:12px">${btn('scan',I('ScanLine')+'Scan meal photo','primary orange wide')}${btn('barcode',I('ScanBarcode')+'Scan barcode','primary wide')}</div>
 ${state.meals.some(m=>m.day!==key())?'<h3>Earlier meals</h3>'+state.meals.map((m,i)=>m.day!==key()?mealRowHtml(m,i,true):'').join(''):''}</div></section>`
}
function gymBookingFor(g,i){
 const serverBooking=typeof hub!=='undefined'&&hub.myVisits?.find(v=>v.gymId===g.id)
 if(serverBooking)return {day:serverBooking.day,status:serverBooking.status}
 if(state.visits[i])return {day:state.visits[i],status:'LOCAL'}
 return null
}
function discover(){
 const allGyms=gymList()
 return head(I('MapPin',16)+'Abeokuta, Nigeria','Discover gyms',btn('saved',I('Bookmark',18,displaySaved)+'Saved','primary '+(displaySaved?'orange':''),'Saved gyms'))+
 `<div class="filters">${['All','Strength','Cardio','Classes'].map(t=>btn('filter:'+t,t,t===gymFilter?'active':'')).join('')}</div><section class="three">${allGyms.map((g,i)=>{
  if((gymFilter!=='All'&&gymFilter!==g.type)||(displaySaved&&!state.saved.includes(i)))return ''
  const booking=gymBookingFor(g,i)
  const ctaLabel=booking?(booking.status==='CONFIRMED'?'Confirmed · ':'Booked · ')+pretty(booking.day):'View gym'
  return `<div class="card gym"><button type="button" class="local" data-do="gym:${i}">${photo(g.pic||('gym'+(i%3)))}<span><strong>${escapeHTML(g.name)}</strong><small>${I('MapPin',15)}${escapeHTML(g.area)}</small></span></button><div class="between"><b>₦${number(g.price)} / month</b>${btn('save:'+i,I('Bookmark',19,state.saved.includes(i)),'round','Toggle bookmark')}</div>${btn('gym:'+i,ctaLabel,'primary wide')}</div>`
 }).join('')||empty('No gyms in this selection.')}</section>${note(hub?.signed?'Verified Abeokuta pilot listings. Visit requests are sent directly to the partner gym desk.':'Abeokuta pilot listings. Sign in to send live visit bookings to the gym desk, or save private reminders as a guest.')}`
}
function seconds(){let s=state.session;return s?Math.floor((s.time+(s.start?Date.now()-s.start:0))/1000):0}
const timeText=()=>Math.floor(seconds()/60).toString().padStart(2,'0')+':'+(seconds()%60).toString().padStart(2,'0')
setInterval(()=>{if($('#timer'))$('#timer').textContent=timeText()},500)
function routine(i,running=false){
 const [a,b,img,min,level,moves]=plans[i],s=state.session
 dialog(a+' '+b,(running?`<div class="between live"><span id="timer">${timeText()}</span>${btn('pause',I(s.start?'Pause':'Play')+(s.start?'Pause':'Resume'),'primary')}</div>${bar(100*s.done.length/moves.length)}${note(s.done.length+' of '+moves.length+' complete · Tap each exercise to mark it done.')}`:photo(img,'cover')+note(min+' minutes · '+level+' · '+moves.length+' exercises'))+
 moves.map((m,j)=>btn(running?'check:'+j:'start:'+i,`<b>${m}</b><small>${i===2?'5 min':i===3?'2 sets × 8 reps':i===4?'3 min':'3 sets × 10 reps'}</small>${running?I(s.done.includes(j)?'CircleCheck':'Plus'):''}`,'exercise '+(running&&s.done.includes(j)?'done':''))).join('')+
 (running?btn('finish','Finish workout','primary wide orange')+btn('discard','Discard session','text wide'):btn('start:'+i,I('Play',15,true)+(s?.plan===i?'Resume workout':'Start workout'),'primary wide orange')))
}
function confirmAction(t,sub,action,label){dialog(t,note(sub)+btn(action,label,'primary wide')+btn('close','Cancel','wide text'))}
function toggle(arr,x){if(arr.includes(x))arr.splice(arr.indexOf(x),1);else arr.push(x)}
function action(a,arg){
 const i=Number(arg),s=state.session
 switch(a){
 case 'nav':navigate(arg);break
 case 'close':closeModal();break
 case 'slide':slide=i;$('#hero').innerHTML=hero();break
 case 'details':routine(i);break
 case 'start':
 if(s&&s.plan!==i){dialog('Workout in progress',note('Finish or discard your current session before starting another.')+btn('start:'+s.plan,'Return to workout','primary wide'));break}
 slide=i;state.session??={plan:i,start:Date.now(),time:0,done:[]};save();render();routine(i,true);break
 case 'check':toggle(s.done,i);save();routine(s.plan,true);break
 case 'pause':if(s.start){s.time+=Date.now()-s.start;s.start=0}else s.start=Date.now();save();routine(s.plan,true);break
 case 'discard':confirmAction('Discard workout?','This clears your timer and completed exercises.','discardYes','Discard');break
 case 'discardYes':state.session=null;commit();break
 case 'finish':if(s.start)action('pause');workoutForm(true);break
 case 'log':workoutForm(false);break
 case 'day':dialog(pretty(key(i)),historyRows(key(i))+btn('logDay:'+i,'Log workout','primary wide'));break
 case 'logDay':workoutForm(false,i);break
 case 'deletework':case 'deletemeal':confirmAction('Remove entry?','Your progress will be recalculated.','erase:'+a+i,'Remove');break
 case 'erase':{
  const isWork=arg.startsWith('deletework'),idx=parseInt(arg.slice(10)),list=isWork?state.workouts:state.meals
  const removed=list.splice(idx,1)[0]
  if(hub?.signed&&removed?.serverId){
   fetch((isWork?'/api/workouts/':'/api/nutrition/meals/')+removed.serverId,{method:'DELETE'}).catch(()=>{})
  }
  commit('Entry removed');break
 }
 case 'streak':dialog('Your streak',listItem('Flame',streak()+' days','Consecutive days with a workout')+note('Log at least one session on each training day. Take rest days when you need them. Your history and challenge progress will stay here.')+btn('nav:Workouts','View history','primary wide'));break
 case 'profile':personalAction('pGoals');break
 case 'reset':confirmAction('Clear all local data?','This clears local logs, drafts, sample orders and preferences. Your shared profile, posts and real orders will remain.','resetYes','Clear everything');break
 case 'resetYes':resetDevice();break
 case 'export':{
  if(hub?.signed){window.location.href='/api/account/export';toast('Downloading server export…');break}
  let link=document.createElement('a');link.href=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'}));link.download='gym-up.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000);break
 }
 case 'alerts':showUpdates();break
 case 'challenge':dialog('4-week consistency',`<div class="art"><img src="medal.svg" width="125" alt=""></div>`+note('Train on 16 different days over four weeks. Each day with a logged workout counts once. Your progress syncs privately with your account.')+(state.joined?listItem('CalendarDays',pretty(state.start)+' – '+pretty(new Date(Date.parse(state.start)+27*86400000).toISOString().slice(0,10)),'Challenge period')+btn('nav:Workouts','View workouts','primary wide'):btn('join','Join challenge','primary wide')));break
 case 'join':
  state.joined=true;state.start=key()
  if(hub?.signed&&hub.challengeStats?.id){
   fetch('/api/challenges/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({challengeId:hub.challengeStats.id,weeklyGoalSnapshot:state.goal})}).then(()=>sync()).catch(()=>{})
  }
  commit('Challenge joined');break
 case 'filter':gymFilter=arg;render();break
 case 'saved':displaySaved=!displaySaved;render();break
 case 'save':toggle(state.saved,i);save();render();break
 case 'gym':{
  const g=gymList()[i],booking=gymBookingFor(g,i)
  const statusBadge=booking?`<div style="margin:8px 0"><span class="statusBadge ${booking.status==='CONFIRMED'?'':'pending'}">${booking.status==='CONFIRMED'?'Confirmed by gym':booking.status==='LOCAL'?'Saved on this device':'Booking sent · Pending confirmation'}</span></div>`:''
  dialog(g.name,photo(g.pic||('gym'+(i%3)),'cover')+statusBadge+listItem('MapPin',g.area+', Abeokuta',g.hours+(g.contact?' · '+g.contact:''))+listItem('Dumbbell',g.type,g.features)+note('Membership · ₦'+number(g.price)+' per month. '+(hub?.signed?'Book a first visit directly with '+g.name+'.':'Sign in to send a live booking to '+g.name+', or save a private visit date on this device.'))+`<form id="visit" data-id="${i}">${input('Visit date','day',booking?.day||key(1),'type="date" required min="'+key()+'"')}${input('Optional note for front desk','note','','maxlength="160" placeholder="e.g. First visit, beginner orientation"')}${submit(hub?.signed?'Book gym visit':'Save visit reminder')}</form>`+(booking?btn('unplan:'+i,'Cancel visit','wide text'):''));break
 }
 case 'unplan':{
  const g=gymList()[i]
  delete state.visits[i]
  if(hub?.signed&&g?.id){
   task(async()=>{await update({op:'cancel_visit',gymId:g.id});commit('Visit cancelled')})
  }else commit('Visit removed')
  break
 }
 default:if(a.startsWith('u')&&a!=='upload')uiAction(a,arg);else if(a.startsWith('x'))hubAction(a,arg);else if(a.startsWith('p'))personalAction(a,arg);else scanAction(a,arg)
 }
}
function workoutForm(finish,d=0){let s=state.session;dialog(finish?'Session recap':'Log workout',`<form id="log" data-finish="${finish}">${finish?note(s.done.length+' exercises checked off. Review your training time before saving.'):''}${input('Workout','title',finish?plans[s.plan].slice(0,2).join(' '):'','required maxlength="60" placeholder="e.g. Evening run"')}${input('Duration (minutes)','mins',finish?Math.max(1,Math.round(seconds()/60)):30,'required type="number" min="1" max="1440"')}${input('Date','day',key(d),'type="date" max="'+key()+'" required')}${submit('Save workout')}</form>`)}
document.addEventListener('click',e=>{const el=e.target.closest('[data-do]');if(el)action(...el.dataset.do.split(':'))})
document.addEventListener('change',e=>{if(e.target.id==='week'){week=+e.target.value;$('.weekly').innerHTML=activity()}})
document.addEventListener('submit',e=>{
 e.preventDefault();const form=e.target, f=Object.fromEntries(new FormData(form)),id=form.dataset.id
 for(const el of form.querySelectorAll('input[required],textarea[required]'))if(!el.value.trim()){el.focus();toast('Please enter a value');return}
 switch(form.id){
 case 'log':{
  const entry={...f,mins:+f.mins,idem:'wk-'+Date.now()}
  state.workouts.unshift(entry)
  if(form.dataset.finish==='true')state.session=null
  if(hub?.signed){
   fetch('/api/workouts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title:entry.title,category:'Strength',durationMin:Math.min(300,Math.max(5,entry.mins)),clientIdempotencyKey:entry.idem})})
    .then(r=>r.ok?r.json():null).then(d=>{if(d?.workout?.id){entry.serverId=d.workout.id;save(true)}}).catch(()=>{})
  }
  commit('Workout saved');break
 }
 case 'visit':{
  const g=gymList()[+id]
  state.visits[id]=f.day
  if(hub?.signed&&g?.id){
   task(async()=>{await update({op:'book_visit',gymId:g.id,gymName:g.name,day:f.day,note:f.note||''});commit('Visit request sent to '+g.name+' for '+pretty(f.day))})
  }else commit('Visit saved for '+pretty(f.day))
  break
 }
 default:if(form.id==='intake')nextStep(form);else if(form.id.startsWith('u-'))authSubmit(form,f);else if(form.id.startsWith('x'))hubSubmit(form,f);else if(form.id.startsWith('p-'))personalSubmit(form,f);else submitMeal(form,f)
 }
})
let startX
main.addEventListener('touchstart',e=>{startX=e.target.closest('#hero')?e.touches[0].clientX:null},{passive:true})
main.addEventListener('touchend',e=>{if(startX==null)return;let dx=e.changedTouches[0].clientX-startX;if(Math.abs(dx)>60)action('slide',(slide+(dx<0?1:plans.length-1))%plans.length);startX=null})
