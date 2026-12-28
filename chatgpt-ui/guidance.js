'use strict'
// Build a proposal, never rewrite logs or mutate a week during render.
function weekProposal(current,kit=current.settings.kit){
 const readinessNow=readiness(),logs=coachHistory(),week=structuredClone(current),changes=[]
 const oldKit=week.settings.kit
 const candidates=week.days.filter(d=>!d.completed&&d.date>=key()).sort((a,b)=>a.date.localeCompare(b.date))
 if(!candidates.length)return {week,changes}
 const changeKit=kit!==oldKit
 if(changeKit){
  week.settings.kit=kit
  week.settings.place=kit==='Gym'?'Gym':'Home'
 }
 for(const day of candidates){
  const before=structuredClone(day),today=day.date===key()
  const lighter=today&&readinessNow.pace==='Light'
  const recover=today&&readinessNow.pace==='Recovery'
  const reasons=[]
  if(recover&&pgCategory(day)!=='Mobility'){
   const mobility=buildWeek({...week.settings,days:[weekDay(0)],focus:'Improve mobility',pace:'Recovery'}).days[0]
   Object.assign(day,mobility,{date:before.date})
   reasons.push('Today’s readiness favours mobility. Rest is also an option.')
  }else if(pgCategory(day)==='Strength'){
   const rebuild=changeKit||lighter&&readinessNow.area
   if(rebuild){
    const dates=candidates.filter(d=>pgCategory(d)==='Strength').map(d=>(new Date(d.date+'T12:00:00').getDay()+6)%7)
    const rebuilt=buildWeek({...week.settings,area:lighter?readinessNow.area:null,days:dates,pace:'Steady',focus:week.settings.focus==='Build muscle'?'Build muscle':'Build strength'}).days.find(d=>d.date===day.date)
    if(!rebuilt)continue
    day.moves=rebuilt.moves
    day.title=rebuilt.title
    day.mins=rebuilt.mins
    if(changeKit)reasons.push('Adjusted for '+kit.toLowerCase()+'.')
    if(lighter&&readinessNow.area)reasons.push('Changed the emphasis after your check-in.')
   }
   for(const move of day.moves){
    const last=logs.find(w=>w.setLog.some(x=>x.exercise===move.name&&x.reps))
    if(lighter&&!pgTimed(move.name)){
     move.sets=Math.min(2,move.sets)
     move.amount=Math.min(8,move.amount)
     move.cue='Keep today’s effort comfortable.'
    }else if(rebuild){
     // buildWeek already adjusts the first strength session using the same logs.
     continue
    }else if(last&&coachEffort(last)==='Hard'){
     const sets=last.setLog.filter(x=>x.exercise===move.name&&x.reps).length
     move.sets=Math.min(move.sets,Math.max(1,sets-1))
     move.cue='Reduced target after a hard session.'
    }else if(last&&coachEffort(last)==='Easy'&&!move.cue?.startsWith('One extra rep')){
     const pair=logs.filter(w=>w.setLog.filter(x=>x.exercise===move.name&&x.reps).length>=move.sets).slice(0,2)
     if(pair.length===2&&pair[0]===last&&pair[0].day!==pair[1].day&&coachEffort(pair[1])!=='Hard'){
      const reached=Math.min(...pair.flatMap(w=>w.setLog.filter(x=>x.exercise===move.name&&x.reps).map(x=>x.reps)))
      if(reached>=move.amount&&move.amount<15){move.amount++;move.cue='One extra rep after meeting the target twice.'}
     }
    }
   }
   if(lighter)reasons.push('Lighter targets for today.')
   day.mins=Math.min(day.mins,Math.ceil((60+day.moves.reduce((n,m)=>n+(45+m.rest)*m.sets,0))/60))
  }
  const diff=day.moves.flatMap((m,i)=>{
   const old=before.moves[i]
   if(old&&old.name===m.name&&pgDose(m)===pgDose(old))return []
   if(old&&old.name!==m.name)return [old.name+' → '+m.name+' · '+pgDose(m)]
   return [m.name+' · '+(old&&old.name===m.name?pgDose(old)+' → ':'')+pgDose(m)]
  })
  for(const old of before.moves.slice(day.moves.length))diff.push('Removed · '+old.name)
  if(diff.length||changeKit){
   if(changeKit&&!reasons.length)reasons.push('No equipment changes needed for these exercises.')
   day.reason=(reasons.join(' ')||'Updated using your recent tracked sets and effort.').slice(0,240)
   changes.push({date:day.date,title:day.title,reason:day.reason,diff})
  }else Object.assign(day,before)
 }
 return {week,changes}
}
let proposal
function guideWeek(kit){
 const w=state.trainingWeek
 if(state.session)return toast('Finish your session before changing the week')
 if(!w||!w.days.some(d=>!d.completed&&d.date>=key()))return editWeek()
 proposal={...weekProposal(w,kit),original:JSON.stringify(w),today:key()}
 const {week,changes}=proposal,r=readiness()
 dialog('Adapt my week','<div class="gPanel">'+
 note('Only unfinished sessions from today onwards can change. Preview your equipment and targets before applying.')+
 choose('guideKit','Equipment for remaining sessions',weekKits,week.settings.kit)+
 (r.has?'<details><summary>Why this effort?</summary>'+note(E(r.reasons.join(' ')))+'</details>':'')+
 (changes.map(c=>'<article><small>'+pretty(c.date)+'</small><h3>'+E(c.title)+'</h3><p>'+E(c.reason)+'</p>'+c.diff.map(v=>'<div>'+E(v)+'</div>').join('')+'</article>').join('')||accountAlert('Keep your current plan','Your recent sets and check-in suggest no changes to these targets.'))+
 (changes.length?btn('guideApply','Apply to '+labelCount(changes.length,'session'),'primary wide orange'):'')+
 btn('guideKeep','Keep my schedule','text wide')+'</div>')
 $('[name=guideKit]').onchange=e=>guideWeek(e.target.value)
}
function guideSwap(index){
 const {day,s}=coachDraft,move=day.moves[index],current=pgMove(move.name)
 const options=exercises.filter(x=>weekAllowed(x,s.kit)&&pgTimed(x.name)===pgTimed(move.name)&&!day.moves.some(m=>m.name===x.name)&&
   (!pgTimed(x.name)||x.muscle===current.muscle)&&!(['New to training','Beginner'].includes(s.level)&&['Bench press','Push-up'].includes(x.name)))
 .sort((a,b)=>Number(b.muscle===current.muscle)-Number(a.muscle===current.muscle))
 dialog('Swap exercise',accountAlert(move.name,s.kit+' · '+current.muscle)+
 (options.map(x=>btn('guidePick:'+index+'.'+x.id,demoThumb(x.name)+'<span><b>'+E(x.name)+'</b><small>'+E(x.kit)+' · '+(x.muscle===current.muscle?'Same focus':E(x.muscle))+'</small></span>','movement filmRow')).join('')||note('No other compatible movement. Change equipment under Adjust session.'))+
 btn('coachShow','Keep original','pill wide'))
}
function guideStats(){
 const days=Array.from({length:7},(_,i)=>({day:weekNames[weekDay(i-6)],mins:sum(state.workouts.filter(w=>w.day===key(i-6)),'mins')}))
 const high=Math.max(1,...days.map(d=>d.mins))
 return '<div class="gGraph">'+days.map(d=>'<div><small>'+d.mins+'</small><i style="height:'+Math.max(3,56*d.mins/high)+'px"></i>'+d.day+'</div>').join('')+'</div>'
}
function guideAction(a,id){
 if(a==='guideWeek')return guideWeek()
 if(a==='guideKeep'){proposal=null;weekDraft=null;return showWeek()}
 if(a==='guideApply'){
  if(!proposal||proposal.today!==key()||state.session||JSON.stringify(state.trainingWeek)!==proposal.original)return toast('Your week changed. Review it again.')
  state.trainingWeek=proposal.week;weekDraft=null;proposal=null;save();render();return showWeek()
 }
 if(a==='guideSwap')return guideSwap(+id)
 if(a==='guidePick'){
  const [i,j]=id.split('.').map(Number),move=coachDraft.day.moves[i],x=exercises[j]
  Object.assign(move,{name:x.name,kg:'',cue:'Swapped for this session. Check the demo and adjust your effort.'})
  return coachShow()
 }
 if(a==='guidePlan')return coachBuild(jThread[+id].settings)
 if(a==='guideResume')return jChat()
}
