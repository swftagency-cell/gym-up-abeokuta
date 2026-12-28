'use strict'

const allProgrammes=()=>hub.programmes||[]
const programme=id=>allProgrammes().find(p=>p.id===id)
const planOf=p=>p.mine?.plan||p.live
const inProgress=p=>p.mine?.status==='active'
const studioPlans=()=>allProgrammes().filter(p=>p.owner===hub.me)
const pgMove=name=>exercises.find(m=>m.name===name)
const pgTimed=name=>pgMove(name).links.some(i=>[2,4].includes(i))
const pgDose=m=>m.sets+' × '+m.amount+(pgTimed(m.name)?' sec':' reps')+(m.kg?' · '+m.kg+' kg':'')
const pgArt=(p,image)=>image?visual({image}):p.photo?visual(p):photo(p.cover)
const pgMeta=p=>labelCount(p.days.at(-1).week,'week')+' · '+labelCount(p.days.length,'session')+' · '+p.level
const pgPercent=p=>Math.round(100*p.mine.done/p.mine.plan.days.length)
const pgMeter=p=>`<div class="pgMeter"><i style="width:${pgPercent(p)}%"></i></div>`
const pgLabel=(plan,i)=>'Week '+plan.days[i].week+' · Day '+(1+plan.days.slice(0,i).filter(d=>d.week===plan.days[i].week).length)
const pgTag=text=>`<div class="pgTag">${text}</div>`
function pgCard(p,publicView=false){
 const plan=publicView?p.live:planOf(p),j=p.mine
 if(!plan)return btn('pgUnsave:'+p.id,'Unavailable · Remove bookmark','pill')
 return btn('pgOpen:'+p.id,`${pgArt(plan)}<span>${pgTag(j?.plan?j.status+' · '+pgPercent(p)+'%':j?'Saved':'Free programme')}
 <b>${E(plan.title)}</b><small>${E(member(p.owner).name)} · ${pgMeta(plan)}</small>${j?.plan?pgMeter(p):''}</span>${I('ChevronRight',18)}`,'pgCard')
}
function pgToday(){
 const p=allProgrammes().find(x=>x.id===state.session?.programmeId&&inProgress(x))||allProgrammes().find(inProgress)
 if(!p)return ''
 const j=p.mine,d=j.plan.days[j.done]
 return `<section class="card pgToday">${pgArt(j.plan)}<div>${pgTag(pgLabel(j.plan,j.done)+' · '+pgPercent(p)+'%'+(j.date?' · '+E(pretty(j.date)):'') )}
 <h2>${E(d.title)}</h2><small>${E(j.plan.title)} · ${d.mins} min</small>${pgMeter(p)}</div>
 <div class="row">${btn('pgOpen:'+p.id,'View plan','pill')}${pgStartBtn(p)}</div></section>`
}
function pgStartBtn(p){
 const resume=state.session?.programmeId===p.id
 return btn(resume?'resumeSession':'pgStart:'+p.id,I('Play',14,true)+(resume?'Resume':'Start session'),'primary orange')
}
function pgShelf(){
 const rows=allProgrammes().filter(p=>p.mine||p.live&&!linked('mute',p.owner))
 const section=(label,list)=>list.length?`<h2>${label}</h2><div class="pgGrid">${list.map(p=>pgCard(p)).join('')}</div>`:''
 return `<section class="pgShelf">${warning()}
 <div class="pgBanner">${photo('upper')}<div>${pgTag('Creator Studio')}<h2>Build a programme</h2><p>Plan each week, add exercises and share it for free.</p>
 ${btn('pgStudio',I('Layers',17)+'Open studio','primary orange')}</div></div>
 ${section('My programmes',rows.filter(p=>p.mine?.plan))}${section('Saved',rows.filter(p=>p.mine?.status==='saved'))}
 ${section('Free programmes',rows.filter(p=>!p.mine))}
 ${!rows.length?empty('Free programmes from the community will appear here.'):''}</section>`
}
function pgProfile(id){
 const rows=allProgrammes().filter(p=>p.owner===id&&p.live)
 return rows.length?'<h3>Free programmes</h3>'+rows.map(p=>pgCard(p,true)).join(''):''
}
function pgView(id){
 const preview=id==='preview',p=preview?null:programme(id),plan=preview?pgEdit.plan:p&&planOf(p)
 if(!plan)return toast('Programme unavailable')
 const j=p?.mine,author=member(preview?hub.me:p.owner),done=j?.done||0
 const kit=[...new Set(plan.days.flatMap(d=>d.moves.map(m=>pgMove(m.name).kit)))].join(' · ')
 let controls=preview?btn('pgBack','Back to editor','primary wide'):
 !j?.plan?`<div class="row">${btn('pgJoin:'+id,'Join for free','primary orange')}${btn((j?'pgUnsave:':'pgSave:')+id,I('Bookmark',16,!!j)+(j?'Saved':'Save'),'pill')}</div>`:
 j.status==='finished'?`<h3>Programme complete</h3>${btn('pgShare:'+id,'Share achievement','primary orange')}
 <p>How was it? Your rating contributes to the creator’s average.</p><div class="row">${[1,2,3,4,5].map(n=>btn('pgRate:'+id+'.'+n,I('Star',19,n<=j.rating),'round','Rate '+n+' out of 5')).join('')}</div>`:
 j.status==='paused'?btn('pgResume:'+id,'Resume programme','primary'):
 `<div class="row">${pgStartBtn(p)}${btn('pgPause:'+id,'Pause','pill')}</div><label>Next session<input type="date" data-pg-date="${id}" min="${key()}" value="${j.date||key()}"></label>`
 dialog(preview?'Member preview':'Programme',`<section class="pgView"><div class="pgCover">${pgArt(plan,preview?pgEdit.image:'')}</div>
 ${pgTag('Free · '+E(author.name))}<h2>${E(plan.title)}</h2><small>${pgMeta(plan)}</small>
 <p>${E(plan.summary||'')}</p><small>${E(kit)}</small>
 ${j?.plan?pgMeter(p)+'<small>'+done+' of '+plan.days.length+' complete · Version '+j.version+(p.version>j.version?' · You kept your original edition':'')+'</small>':''}
 ${controls}
 ${j?.plan&&j.status==='active'?mobilePackButton('programme',id):''}
 ${!preview&&p.live?btn('rcLink:programme.'+id,I('Link2',15)+'Copy programme link','text wide'):''}
 ${ccSchedule(plan)}
 ${plan.days.map((d,i)=>`<details ${i===done?'open':''}><summary>${pgTag(pgLabel(plan,i)+(i<done?' · Completed':''))}<b>${E(d.title)}</b> · ${d.mins} min</summary>
 ${d.moves.map((m,k)=>btn('pgFilm:'+id+'.'+i+'.'+k,demoThumb(m.name)+`<span><b>${E(m.name)}</b><small>${pgDose(m)} · ${m.rest}s rest</small><small>${E(m.cue||'')}${m.alternative?' · Or '+E(m.alternative):''}</small></span>`,'movement filmRow')+coachDemo(author.id,m.name)).join('')}</details>`).join('')}
 </section>`)
}
function pgBegin(p){
 if(state.session)return dialog('Workout in progress',note('Finish or discard your current workout first.')+btn('resumeSession','Return to workout','primary wide'))
 const j=p.mine,d=j.plan.days[j.done]
 if(!inProgress(p)||!d)return
 if(pending.some(op=>op.entry?.programmeId===p.id)){
  flushProgress()
  return toast('Your previous session is syncing. Try again shortly.')
 }
 creatorEvent('start',p.id)
 state.session={programmeId:p.id,programmeDay:j.done,dayPlan:structuredClone(d),plan:-1,start:Date.now(),time:0,done:[]}
 save();render();routine(-1,true)
}
function pgSwap(s){
 const name=sessionNames(s)[s.active],m=pgMove(name)
 const options=exercises.filter(x=>x.name!==name&&(!(s.weekId||s.coached)||weekAllowed(x,s.kit))&&pgTimed(x.name)===pgTimed(name)).sort((a,b)=>Number(b.muscle===m.muscle)-Number(a.muscle===m.muscle))
 const alt=s.dayPlan.moves[s.active].alternative
 if(alt)options.sort((a,b)=>Number(b.name===alt)-Number(a.name===alt))
 dialog('Swap exercise',note('Choose a replacement for this session only. The set count stays the same.')+btn('fitReturn','Keep '+E(name),'pill')+options.map(x=>btn('pgReplace:'+x.id,demoThumb(x.name)+'<span><b>'+E(x.name)+(alt===x.name?' · Coach pick':'')+'</b><small>'+E(x.muscle)+' · '+E(x.kit)+'</small></span>','movement filmRow')).join(''))
}
function pgStudio(){
 if(!hub.signed)return uiAction('uauth')
 if(!hub.me)return dialog('Creator Studio',note('Choose the public name members will see on your programmes.')+btn('xmember','Create community profile','primary wide'))
 const mine=studioPlans().sort((a,b)=>(b.stats?.total||0)-(a.stats?.total||0))
 const sum=k=>mine.reduce((n,p)=>n+Number(p.stats?.[k]||0),0)
 const reactions=posts().filter(x=>x.owner===hub.me).reduce((n,x)=>n+(+x.hearts||0)+replies(x.id).length,0)
 const recovery=localRead('programmeDraft',null)
 dialog('Creator Studio',`<div class="pgStudio">${pgTag(E(member(hub.me).name))}
 <div class="row">${btn('ccPage','Creator profile','pill')}${btn('dsInsights',I('TrendingUp',16)+' Insights','pill')}${btn('ccVideos','Coach videos','pill')}</div>
 <div class="pgStats">${[[member(hub.me).followers||0,'Followers'],[sum('active'),'Active enrolments'],[sum('total')?Math.round(100*sum('finished')/sum('total'))+'%':'—','Completion'],[reactions,'Recent reactions & replies']].map(([n,t])=>'<div><b>'+n+'</b><small>'+t+'</small></div>').join('')}</div>
 ${recovery?btn('pgRecover',I('History',16)+'Continue unsaved draft','pill wide'):''}
 ${btn('pgNew',I('Plus',17)+'New programme','primary wide orange')}
 ${mine.map(p=>`<section>${pgTag((p.live?'Published · v'+p.version:'Private')+(p.draft?' · Draft':''))}
 <h3>${E((p.draft||p.live).title)}</h3>
 <small>${p.stats?.total||0} joined · ${p.stats?.active||0} active · ${p.stats?.finished||0} finished${p.stats?.rating?' · '+Number(p.stats.rating).toFixed(1)+' / 5':''}</small>
 <div class="row">${btn('pgEdit:'+p.id,'Edit','pill')}${btn('pgClone:'+p.id,'Duplicate','pill')}${p.live?btn('pgOpen:'+p.id,'View','pill')+btn('pgHide:'+p.id,'Unpublish','text'):''}</div></section>`).join('')||note('Start with a session from the library. Duplicate a week to build a longer programme.')}</div>`)
}
let pgEdit
const pgDefaultMove=name=>({name,sets:pgTimed(name)?1:3,amount:pgTimed(name)?60:10,kg:'',rest:60,cue:''})
function pgDay(index,week){
 const [a,b,,mins,,moves]=plans[index]
 return {week,title:a+' '+b,mins,moves:moves.map(pgDefaultMove)}
}
function pgKeep(){
 try{localStorage.setItem(deviceKey('programmeDraft'),JSON.stringify(pgEdit))}catch{toast('Save your draft before leaving')}
}
function pgEditor(){
 const {plan,at,image}=pgEdit,d=plan.days[at],last=plan.days.at(-1)
 const field=(label,path,value,attrs='')=>`<label>${label}<input data-pg="${path}" value="${E(value??'')}" ${attrs}></label>`
 const num=(label,path,value,max,min=1)=>field(label,path,value,`type="number" min="${min}" max="${max}" ${min?'required':''}`)
 const selector=(label,path,value,list)=>`<label>${label}<select data-pg="${path}">${list.map(x=>`<option value="${E(x)}" ${x===value?'selected':''}>${E(path==='cover'?({warm:'Bodyweight',upper:'Strength',lower:'Lower body',run:'Running',flex:'Mobility'})[x]:x)}</option>`).join('')}</select></label>`
 const prefix='days.'+at+'.'
 dialog('Programme editor',`<div class="pgEditor"><div class="pgCover">${pgArt(plan,image)}</div>
 <div class="pgPair">${selector('Cover','cover',plan.cover,['warm','upper','lower','run','flex'])}<label class="pgUpload">Upload cover<input id="pgImage" type="file" accept="image/*"></label></div>
 ${field('Programme name','title',plan.title,'maxlength="52" required placeholder="e.g. Foundations"')}
 ${selector('Level','level',plan.level,['Beginner','Intermediate','Advanced'])}
 <label>Overview<textarea data-pg="summary" maxlength="360" placeholder="Who is this for?">${E(plan.summary||'')}</textarea></label>
 ${!preview&&p.live?btn('rcLink:programme.'+id,I('Link2',15)+'Copy programme link','text wide'):''}
 ${ccSchedule(plan)}<div class="pgDays">${plan.days.map((day,i)=>btn('pgDay:'+i,pgLabel(plan,i),'pill '+(i===at?'pgOn':''))).join('')}</div>
 <div class="row">${plan.days.length<48?btn('pgAddDay','+ Day','pill'):''}${last.week<12&&plan.days.length+plan.days.filter(x=>x.week===last.week).length<=48?btn('pgCopy','Copy last week','pill'):''}${plan.days.length>1?btn('pgRemoveDay','Remove day','text'):''}</div>
 <div id="pgSession">${pgTag(pgLabel(plan,at))}<div class="pgPair">${field('Session',prefix+'title',d.title,'maxlength="44" required') }${num('Minutes',prefix+'mins',d.mins,240)}</div>
 ${num('Rest days after session',prefix+'recovery',d.recovery||0,6,0)}<label>Use a session template<select id="pgTemplate"><option value="">Custom session</option>${plans.map((p,i)=>`<option value="${i}">${p[0]} ${p[1]}</option>`).join('')}</select></label></div>
 ${d.moves.map((m,i)=>{
 const path=prefix+'moves.'+i+'.'
 return `<details data-move="${i}"><summary draggable="true" data-grip="${i}">${E(m.name)}<small>${pgDose(m)}</small></summary>
 ${selector('Exercise',path+'name',m.name,exercises.map(x=>x.name).sort())}
 <div class="pgPair">${num('Sets',path+'sets',m.sets,12)}${num(pgTimed(m.name)?'Seconds':'Reps',path+'amount',m.amount,3600)}
 ${weighted(m.name)?field('Target kg',path+'kg',m.kg,'type="number" min="0" max="1500" step="any"'):''}${num('Rest (sec)',path+'rest',m.rest,600,0)}</div>
 ${selector('Alternative exercise',path+'alternative',m.alternative||'',['',...exercises.map(x=>x.name).filter(n=>n!==m.name&&pgTimed(n)===pgTimed(m.name)).sort()])}
 ${field('Coaching cue',path+'cue',m.cue,'maxlength="140"')}
 <div class="row">${i?btn('pgUp:'+i,'Move up','pill'):''}${i<d.moves.length-1?btn('pgDown:'+i,'Move down','pill'):''}${d.moves.length>1?btn('pgRemove:'+i,'Remove','text'):''}</div></details>`
 }).join('')}
 ${d.moves.length<8?btn('pgAdd','+ Add exercise','pill wide'):''}
 <small>Drafts stay private. Published revisions apply to new members only. Published covers are public.</small>
 <div class="pgFooter">${btn('pgPreview','Preview','text')}${btn('pgDraft','Save draft','pill')}${btn('pgPublish','Publish free','primary orange')}</div></div>`)
}
function pgRedraw(index){
 pgKeep();pgEditor()
 const target=index==null?$('#pgSession'):$('[data-move="'+index+'"]')
 if(!target)return
 if(index!=null)target.open=true
 target.scrollIntoView({block:'center'})
}
modal.addEventListener('input',({target:t})=>{
 if(!t.dataset.pg||!pgEdit)return
 const path=t.dataset.pg.split('.'),field=path.pop(),obj=path.reduce((o,k)=>o[k],pgEdit.plan)
 obj[field]=t.type==='number'?(t.value===''&&field==='kg'?'':Number(t.value)):t.value
 if(['title','recovery'].includes(field))modal.querySelector('.ccSchedule').outerHTML=ccSchedule(pgEdit.plan)
 if(field==='cover'){delete pgEdit.plan.photo;pgEdit.image='';$('.pgCover').innerHTML=pgArt(pgEdit.plan)}
 if(field==='name'){delete obj.alternative;Object.assign(obj,pgDefaultMove(t.value));return pgRedraw(+path.at(-1))}
 const summary=t.closest('details')?.querySelector('summary small')
 if(summary)summary.textContent=pgDose(obj)
 pgKeep()
})
modal.addEventListener('change',({target:t})=>{
 if(t.dataset.pgDate&&t.value&&t.reportValidity())return pgChange('schedule',t.dataset.pgDate,{date:t.value})
 if(t.id==='pgTemplate'&&t.value!==''){
  const d=pgEdit.plan.days[pgEdit.at]
  pgEdit.plan.days[pgEdit.at]=pgDay(+t.value,d.week)
  pgRedraw()
 }
 if(t.id==='pgImage'&&t.files[0])task(async()=>{
  const image=await picture(t.files[0])
  if(!t.isConnected)return
  pgEdit.image=image;pgKeep();$('.pgCover').innerHTML=pgArt(pgEdit.plan,image)
 })
})
function pgChange(intent,id,extra={}){
 if(!hub.signed)return uiAction('uauth')
 return task(async()=>{
  const saved=await update({op:'programme',intent,id,...extra})
  if(offline||!programme(saved)&&intent!=='unsave')throw Error('Refresh to check your changes.')
  render()
  if(['draft','publish','withdraw'].includes(intent)){
   if(intent!=='withdraw')localStorage.removeItem(deviceKey('programmeDraft'))
   pgStudio();toast(intent==='draft'?'Draft saved':intent==='publish'?'Published for free':'Programme unpublished')
  }else if(intent==='unsave'&&!programme(saved)?.live)closeModal()
  else pgView(saved)
 })
}
function programmeAction(a,arg=''){
 const [id,i,k]=arg.split('.'),p=programme(id),s=state.session
 switch(a){
 case 'pgOpen':return pgView(id)
 case 'pgStudio':return pgStudio()
 case 'pgShare':
  newPost()
  if($('#xpost'))$('#xpost textarea').value='I finished '+planOf(p).title+' · '+pgMeta(planOf(p))+'!'
  return
 case 'pgJoin':case 'pgSave':case 'pgUnsave':case 'pgPause':case 'pgResume':
  if(a==='pgPause'&&s?.programmeId===id)return toast('Finish or discard the current session first')
  return pgChange(a.slice(2).toLowerCase(),id)
 case 'pgRate':return pgChange('rate',id,{rating:+i})
 case 'pgHide':return confirmAction('Unpublish programme?','Current members keep their version. New members can no longer join.','pgWithdraw:'+id,'Unpublish')
 case 'pgWithdraw':return pgChange('withdraw',id,{revision:p.revision})
 case 'pgStart':return pgBegin(p)
 case 'pgFilm':return showFilm((id==='preview'?pgEdit.plan:planOf(p)).days[i].moves[k].name,'pgOpen:'+id)
 case 'pgSwap':return pgSwap(s)
 case 'pgReplace':{
  const j=s.active,m=s.dayPlan.moves[j]
  if(s.logs[j].some(r=>r.done))return
  Object.assign(m,{name:exercises[+id].name,kg:'',cue:'',alternative:''})
  s.logs[j].forEach(r=>{r.weight=''})
  save();return routine(-1,true)
 }
 case 'pgClone':{
  const plan=structuredClone(p.draft||p.live)
  delete plan.photo;plan.title=plan.title.slice(0,45)+' · Copy'
  pgEdit={at:0,plan};pgKeep();return pgEditor()
 }
 case 'pgRecover':pgEdit=localRead('programmeDraft',null);return pgEditor()
 case 'pgNew':case 'pgEdit':
  pgEdit={id:p?.id,revision:p?.revision,at:0,plan:p?structuredClone(p.draft||p.live):{title:'',summary:'',level:'Beginner',cover:'warm',days:[pgDay(3,1)]}}
  return pgEditor()
 case 'pgBack':return pgEditor()
 }
 if(!pgEdit)return
 const {plan,at}=pgEdit,days=plan.days,d=days[at],moves=d.moves
 switch(a){
 case 'pgDown':moves.splice(+id+1,0,moves.splice(+id,1)[0]);return pgRedraw(+id+1)
 case 'pgDay':pgEdit.at=+id;break
 case 'pgAddDay':days.splice(at+1,0,pgDay(0,d.week));pgEdit.at++;break
 case 'pgCopy':{
  const w=days.at(-1).week
  pgEdit.at=days.length
  days.push(...structuredClone(days.filter(x=>x.week===w)).map(x=>({...x,week:w+1})))
  break
 }
 case 'pgRemoveDay':{
  days.splice(at,1);pgEdit.at=Math.min(at,days.length-1)
  const weeks=[...new Set(days.map(x=>x.week))]
  days.forEach(x=>x.week=weeks.indexOf(x.week)+1);break
 }
 case 'pgAdd':moves.push(pgDefaultMove('Dumbbell row'));return pgRedraw(moves.length-1)
 case 'pgUp':moves.splice(+id-1,0,moves.splice(+id,1)[0]);return pgRedraw(+id-1)
 case 'pgRemove':moves.splice(+id,1);break
 case 'pgPreview':case 'pgDraft':case 'pgPublish':{
  const bad=modal.querySelector(':invalid')
  if(bad){const details=bad.closest('details');if(details)details.open=true;bad.reportValidity();return}
  if(!plan.title.trim())return toast('Give the programme a name')
  const issue=days.findIndex(x=>!x.title.trim()||x.mins<1||x.mins>240||x.moves.some(m=>m.sets<1||m.sets>12||m.amount<1||m.amount>3600||m.rest<0||m.rest>600||m.kg<0||m.kg>1500))
  if(issue>=0){pgEdit.at=issue;pgRedraw();return toast('Check the session title and targets')}
  if(a==='pgPreview')return pgView('preview')
  return pgChange(a==='pgDraft'?'draft':'publish',pgEdit.id,{revision:pgEdit.revision,plan,image:pgEdit.image})
 }
 }
 pgRedraw()
}
function pgCategory(day){
 return day.moves.every(x=>plans[2][5].includes(x.name))?'Cardio':day.moves.every(x=>plans[4][5].includes(x.name))?'Mobility':'Strength'
}
function pgGuidance(s){
 const m=s.dayPlan.moves[s.active]
 return `<div class="pgGuide"><span>${pgDose(m)} · ${m.rest}s rest<small>${E(m.cue||'')}</small></span>${s.logs[s.active].some(r=>r.done)?'':btn('pgSwap','Swap','pill')}</div>`
}
