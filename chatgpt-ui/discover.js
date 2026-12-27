'use strict'

// Experience is a private preference. Only a member's opted-in consistency
// badge is returned by the community API.
const milestones6=[[0,'Starter'],[3,'First steps'],[10,'Rhythm'],[25,'Momentum'],[50,'Steady'],[100,'Centurion'],[200,'Veteran'],[365,'365 Club']]
const trainingDays=()=>new Set(state.workouts.map(w=>w.day).filter(Boolean)).size
const currentRank=()=>milestones6.filter(([min])=>trainingDays()>=min).length
const rankTitle=(rank=currentRank())=>milestones6[rank-1][1]
function rankStamp(rank){
 if(!milestones6[rank-1])return ''
 return `<span class="rankStamp" title="${rankTitle(rank)}" aria-label="Level ${rank}, ${rankTitle(rank)}"><svg viewBox="0 0 22 16" aria-hidden="true"><path d="M0 14L4 5H9L5 14Z"/><path d="M6 14L12 1H17L11 14Z"/><path d="M12 14L16 5H21L17 14Z"/></svg>${rank}</span>`
}
function profileRank(m){
 const rank=own(m.id)?currentRank():m.rank
 return rank?btn('levelRank:'+(own(m.id)?'':m.id),rankStamp(rank)+rankTitle(rank),'rankLink'):''
}
function myMilestone(){
 const rank=currentRank(),next=milestones6[rank],days=trainingDays()
 return btn('levelRank',rankStamp(rank)+`<span><b>${rankTitle(rank)}</b><small>${labelCount(days,'training day')}${next?' · '+(next[0]-days)+' to '+next[1]:''}</small></span>`+I('ChevronRight',18),'rankPanel')
}
function showEarnedRank(entry){
 if(entry.day&&state.workouts.filter(w=>w.day===entry.day).length===1&&milestones6[currentRank()-1][0]===trainingDays())rankDialog('',true)
}
function rankDialog(id='',earned=false){
 const mine=!id,rank=mine?currentRank():member(id).rank
 if(!rank)return
 const days=trainingDays(),next=milestones6[rank],shared=hub.showRank
 const details=mine?`${labelCount(days,'training day')}${next?' · '+(next[0]-days)+' to '+next[1]:' · Highest badge'}`:E(member(id).name)+' · '+milestones6[rank-1][0]+'+ training days'
 dialog(earned?'Badge earned':'Training badge',`<div class="rankHero ${earned?'unlocked':''}">${rankStamp(rank)}<h2>${rankTitle(rank)}</h2><small>${details}</small>
 ${mine&&next?`<progress value="${days}" max="${next[0]}" aria-label="Training days toward ${next[1]}"></progress>`:''}</div>
 ${note('Each day with a workout counts once. Rest days never break your progress.')}
 <ol class="tierList">${milestones6.map(([min,title],i)=>`<li class="${rank===i+1?'tierCurrent':''}">${rankStamp(i+1)}${title}<small>${min} days</small></li>`).join('')}</ol>
 ${mine?note('Sharing displays your badge on your community profile, posts and comments. Your experience setting stays private.')+btn(hub.me?'levelShow':'xmember',hub.me?shared?'Hide my badge':'Show badge on profile':'Create a community profile','primary wide')+(hub.profileHidden?note('Your community profile is currently private.'):''):btn('xperson:'+id,'Back to profile','pill wide')}`)
}
function interestScore(text){
 const pattern={'Build strength':/strength|squat|deadlift|press|lift/i,'Build muscle':/bodybuilding|hypertrophy|muscle|strength/i,'Improve endurance':/run|cardio|endurance|race|cycling/i,'Improve mobility':/mobility|yoga|stretch/i,'Stay consistent':/routine|week|habit|consistent/i,'General fitness':/fitness|full body/i}[prefs().focus]
 return text&&pattern?.test(text)?12:0
}
function discoverPosts(){
 const rows=visiblePosts().filter(x=>feed==='Progress'?!!x.progress:feed==='Saved'?linked('bookmark',x.id):feed==='Following'?linked('follow',x.owner):true)
 if(feed!=='For you')return rows.sort((a,b)=>b.created-a.created)
 const now=Date.now(),level=prefs().experience
 const savedAuthors=new Set(rows.filter(x=>linked('bookmark',x.id)).map(x=>x.owner))
 const scored=rows.map(x=>{
  const age=Math.max(0,(now-x.created)/86400000)||0
  const match=interestScore([member(x.owner).specialty,x.body,x.progress?.category].join(' '))
  const score=(own(x.owner)&&age<1?60:0)+(linked('follow',x.owner)?13:0)+(savedAuthors.has(x.owner)?4:0)+
   (x.audience===level?18:0)-(linked('less',x.id)?100:0)+match-7*Math.log2(1+age)
  return {x,score}
 }).sort((a,b)=>b.score-a.score||b.x.created-a.x.created)
 const result=[]
 while(scored.length){
  const i=scored.findIndex(({x,score})=>x.owner!==result.at(-1)?.owner&&score>=scored[0].score-10)
  result.push(scored.splice(Math.max(i,0),1)[0].x)
 }
 return result
}
function postCard(x){
 const liked=linked('heart',x.id),saved=linked('bookmark',x.id),attached=item(x.listing),author=member(x.owner)
 const subtitle=[dateLabel(x.created),x.audience&&x.audience!=='Everyone'?'Suggested for '+x.audience.toLowerCase():author.specialty||author.role].join(' · ')
 return `<article class="story streamPost">
 ${person(x.owner,subtitle,(!own(x.owner)&&!linked('follow',x.owner)?follow(x.owner):'')+circle('levelMenu:'+x.id,'Ellipsis','Post options'))}
 ${x.pic||x.photo?visual(x,'storyPhoto'):''}${progressCard(x.progress)}
 <p>${E(x.body)}</p>${routineButton(x)}
 ${attached&&attached.status==='Listed'&&!hidden(attached.id)?btn('xitem:'+attached.id,visual(attached)+`<span class="grow"><small>${E(attached.category)}</small><b>${E(attached.title)}</b></span><b>${cash(attached.price)}</b>`+I('ChevronRight',17),'orderRow attached'):''}
 <div class="postTools">
 ${btn('xheart:'+x.id,I('Heart',21,liked)+(x.hearts||0),liked?'liked':'',liked?'Unlike post':'Like post')}
 ${btn('xreply:'+x.id,I('MessageCircle',21)+(x.commentCount??replies(x.id).length),'','View comments')}
 ${btn('xcopy:post/'+x.id,I('Share2',20),'','Copy post link')}
 ${btn('levelSave:'+x.id,I('Bookmark',21,saved),saved?'booked':'',saved?'Remove saved post':'Save post')}
 </div></article>`
}
function discussionList(id){
 const all=replies(id),byId=new Map(all.map(c=>[c.id,c])),children=new Map()
 for(const c of all){
  const parent=byId.has(c.parent)?c.parent:null
  if(!children.has(parent))children.set(parent,[])
  children.get(parent).push(c)
 }
 // Keep a single visual indent, even for long conversations.
 const stack=[...(children.get(null)||[])].reverse(),html=[]
 while(stack.length){
  const c=stack.pop(),parent=byId.get(c.parent),m=member(c.owner),liked=linked('clap',c.id)
  html.push(`<article class="remark ${c.replyTo?'nested':''}" data-comment="${c.id}">${avatar(c.owner)}
  <div><b>${E(m.name)}${rankStamp(m.rank)}</b> <small>${dateLabel(c.created)}</small>
  <p>${c.replyTo?`<strong>↳ ${E(member(c.replyTo).name)} </strong>`:''}${E(c.body)}</p>
  ${btn('levelReply:'+c.id,'Reply','text') }${own(c.owner)?btn('xunreply:'+c.id,'Delete','text'):hub.me?btn('xflag:'+c.id,'Report','text'):''}</div>
  ${btn('levelClap:'+c.id,I('Heart',16,liked)+(c.claps||''),liked?'liked':'',liked?'Unlike comment':'Like comment')}</article>`)
  for(const child of (children.get(c.id)||[]).slice().reverse())stack.push(child)
 }
 return html.join('')||`<div class="firstRemark">${I('MessageCircle',28)}<h3>No comments yet</h3>Start the conversation.</div>`
}
function thread(id,sent='',deep=false){
 const x=post(id)
 if(!x||hidden(id)||linked('mute',x.owner))return toast('This post is unavailable.')
 dialog('Comments',`<div class="discussion"><div class="remarks">
 ${deep?person(x.owner)+`<p class="copy">${E(x.body)}</p>${progressCard(x.progress)}${x.photo||x.pic?visual(x,'storyPhoto'):''}`:''}
 <div id="threadList" aria-live="polite">${note('Loading comments…')}</div></div>
 <form id="xreply" data-id="${id}"><input type="hidden" name="parent"><div id="replyTarget"></div>
 ${hub.me&&!offline?`<div class="sendRemark">${avatar(hub.me)}<input name="body" required maxlength="400" placeholder="Add a comment…" aria-label="Add a comment"><button type="submit" aria-label="Send comment">${I('Send',18)}</button></div>`:btn('levelJoin:'+id,hub.signed?'Set up profile to comment':'Sign in to comment','primary wide')}</form></div>`)
 modal.classList.add('sheet')
 activeDiscussion={id,rows:[],before:null,focus:sent}
 readDiscussion(activeDiscussion)
 const handle=modal.querySelector('.dialogHead')
 let start
 handle.ontouchstart=e=>{start=e.touches[0].clientY}
 handle.ontouchend=e=>{if(e.changedTouches[0].clientY-start>65)closeModal()}
}
function discoverAction(a,id){
 switch(a){
 case 'levelUndo':return confirmAction('Restore previous version?', 'This replaces the current version. Completed workouts are unchanged.','levelRestore','Restore')
 case 'levelRestore':{
  const copy=JSON.parse(localStorage.getItem(deviceKey('previousLibrary')))
  if(!hub.signed||pending.length||!savedFields.includes(copy?.field))return storagePanel()
  state[copy.field]=copy.value
  commit('Previous version restored')
  localStorage.removeItem(deviceKey('previousLibrary'));break}
 case 'levelVisibility':return confirmAction(deviceInfo.private?'Make profile public?':'Hide community profile?',deviceInfo.private?'Existing posts, photos and comments will become visible again, including to visitors without accounts. Your experience and private logs stay hidden.':'Your profile, posts and comments will disappear for other members. Published programmes, marketplace listings and gym activities use their own settings.','acctVisibility',deviceInfo.private?'Make public':'Hide profile')
 case 'levelSync':return storagePanel()
 case 'levelRetry':closeModal();return pending[0]?.conflict?libraryConflict():flushProgress()
 case 'levelOlder':return readDiscussion(activeDiscussion)
 case 'levelNotice':{
  const c=hub.comments.find(c=>c.id===id)
  if(c)thread(c.post,c.id,true)
  break}
 case 'levelTry':return tryRoutine(post(id))
 case 'levelBegin':return task(async()=>{
  const form=modal.querySelector('.tryOptions'),ref=post(id)?.routine
  await sync()
  if(!form?.isConnected||!modal.open)return
  if(offline||!ref||post(id)?.routine!==ref||!sharedRoutine(post(id)))throw Error('This session is unavailable. Refresh and check the current programme.')
  beginRoutine(post(id))
 })
 case 'levelBlocked':return dialog('Blocked members',note('Unblocking does not restore follows.')+((hub.blocked||[]).map(m=>tile('levelUnblock:'+m.id,'Users',E(m.name),'Unblock')).join('')||empty('No blocked members.')))
 case 'levelBlock':return confirmAction('Block '+E(member(id).name)+'?', 'Both follows will be removed. When signed in, neither of you will see the other’s community profile, posts or replies. Public content may still be visible signed out. Existing orders and gym activities are separate.','levelConfirmBlock:'+id,'Block member')
 case 'levelRemove':return confirmAction('Remove follower?', 'They can follow again if your profile is public.','levelRemoveNow:'+id,'Remove')
 case 'levelConfirmBlock':case 'levelRemoveNow':case 'levelUnblock':return task(async()=>{
  const intent={levelConfirmBlock:'block',levelUnblock:'unblock',levelRemoveNow:'removeFollower'}[a]
  await update({op:'boundary',id,intent})
  activeDiscussion=null
  finishHub({block:'Member blocked',unblock:'Member unblocked',removeFollower:'Follower removed'}[intent])
 })
 case 'levelLess':return task(async()=>{
  const on=!linked('less',id)
  await update({op:'link',kind:'less',id,on})
  finishHub(on?'Moved down in For you':'Restored in For you')
 })
 case 'levelProgress':feed=feed==='Progress'?'For you':'Progress';render();break
 case 'levelPick':
  dialog('Training experience',note('Private to you. Guides recommended workouts and new plans. Your current week stays intact.')+note('For you prioritises posts tagged for your level, your goals and people you follow or save. Latest shows posts in time order.')+
   levels.map(([name,icon,desc],i)=>tile('levelChoose:'+i,prefs().experience===name?'Check':icon,name,desc)).join(''))
  break
 case 'levelChoose':
  state.personal={...prefs(),experience:levels[+id][0]}
  if(!state.session)slide=recommendation({...prefs(),place:state.place})
  commit('Experience updated');break
 case 'levelRank':rankDialog(id);break
 case 'levelShow':return task(async()=>{
  const on=!hub.showRank
  await update({op:'link',id:hub.me,kind:'showRank',on})
  finishHub(on?'Badge sharing enabled':'Badge hidden')
 })
 case 'levelMenu':{
  const x=post(id)
  dialog('Post options',note(whyPost(x))+(!own(x.owner)&&hub.me?tile('levelLess:'+id,'SlidersHorizontal',linked('less',id)?'Restore in For you':'Show less in For you')+tile('levelBlock:'+x.owner,'Users','Block member'):'')+tile('xcopy:post/'+id,'Share2','Copy post link')+
   (own(x.owner)?tile('xdelete:'+id,'Trash2','Delete post'):
    (linked('follow',x.owner)?tile('xfollow:'+x.owner,'Users','Unfollow'):'')+
    tile('xmute:'+x.owner,'Users','Mute member')+tile('xflag:'+id,'Flag','Report or hide post')))
  break}
 case 'levelJoin':return publicProfile('','reply:'+id)
 case 'levelReply':{
  if(!hub.me||offline)return publicProfile('','reply:'+$('#xreply').dataset.id)
  const f=$('#xreply'),c=replies(f.dataset.id).find(c=>c.id===id)
  f.elements.parent.value=c?.id||''
  $('#replyTarget').innerHTML=c?'Replying to '+E(member(c.owner).name)+circle('levelReply','X','Cancel reply'):''
  f.elements.body.focus();break}
 case 'levelClap':
 case 'levelSave':return task(async()=>{
  const clap=a==='levelClap',kind=clap?'clap':'bookmark',on=!linked(kind,id),form=$('#xreply')
  if(!hub.me||offline)return publicProfile('',clap?'reply:'+form.dataset.id:'')
  await update({op:'link',id,kind,on})
  if(clap){
   if(form&&modal.open&&form.isConnected){
    const c=activeDiscussion.rows.find(c=>c.id===id)
    if(c)c.claps=Math.max(0,c.claps+(on?1:-1))
    drawDiscussion(activeDiscussion)
   }
  }else{render();toast(on?'Saved to Discover':'Removed from saved')}
 })
 }
}

// Never mix the inbox preview with the discussion being read.
let activeDiscussion=null
function drawDiscussion(d){
 if(d!==activeDiscussion||!modal.open||!$('#threadList'))return
 const list=$('#threadList')
 list.innerHTML=(d.before?btn('levelOlder','Earlier comments','text wide'):'')+discussionList(d.id)
 const target=d.focus&&list.querySelector('[data-comment="'+d.focus+'"]')
 if(target){target.scrollIntoView({block:'nearest'});d.focus=null}
}
async function readDiscussion(d){
 if(!d||d.loading)return
 const list=$('#threadList')
 d.loading=true
 try{
  const params=new URLSearchParams({post:d.id})
  if(d.before)params.set('before',d.before)
  else if(d.focus)params.set('focus',d.focus)
  const r=await gymFetch('/api/discussion?'+params,{cache:'no-store',headers:{Accept:'application/json'}})
  if(!r.ok)throw Error()
  const data=await r.json()
  if(!list.isConnected||activeDiscussion!==d)return
  d.rows=[...new Map([...data.comments,...d.rows].map(c=>[c.id,c])).values()]
  if(data.focus&&!d.rows.some(c=>c.id===data.focus.id))d.rows.unshift(data.focus)
  d.before=data.before
  drawDiscussion(d)
 }catch{
  if(list.isConnected)list.innerHTML=btn('levelOlder','Comments unavailable · Retry','pill wide')+(d.rows.length?discussionList(d.id):'')
 }finally{d.loading=false}
}
function whyPost(x){
 if(feed!=='For you')return {Latest:'Latest is ordered by date.',Following:'You follow this member.',Saved:'You bookmarked this post.',Progress:'This post includes a progress card.'}[feed]||''
 if(own(x.owner))return 'This is your post.'
 if(linked('less',x.id))return 'You asked to see this post lower in For you.'
 const reasons=[]
 if(x.audience===prefs().experience)reasons.push('your experience')
 if(linked('follow',x.owner))reasons.push('a member you follow')
 if(interestScore([member(x.owner).specialty,x.body,x.progress?.category].join(' ')))reasons.push('your training goal')
 if(visiblePosts().some(p=>p.owner===x.owner&&linked('bookmark',p.id)))reasons.push('a creator you saved')
 return reasons.length?'Suggested for '+reasons.join(' and ')+'.':'A recent update from the community.'
}
function syncLabel(){
 if(!hub.signed)return 'Saved on this device'
 if(pending[0]?.conflict)return 'Two versions · Review'
 if(pending.length)return syncFailure||(!navigator.onLine?'Saved here · Sync pending':'Syncing changes…')
 if(state.session)return 'Active workout on this device'
 return offline||!navigator.onLine?'Offline · Saved on device':'Activity synced'
}
function storagePanel(){
 let copy
 try{copy=JSON.parse(localStorage.getItem(deviceKey('previousLibrary')))}catch{}
 dialog('Storage & sync',accountAlert(syncLabel(),pending.length?labelCount(pending.length,'pending change'):'No changes waiting to upload')+
 note('Workouts in progress and downloaded videos stay in this browser. Keep this tab open or enable offline reopening in the Offline library.')+
 (hub.signed?note('Completed workouts, meals, weekly plans and usual meals sync with your account when connected. Private profile photos and Health imports stay on this device.'):note('Guest activity stays in this browser.'))+
 (pending.length?btn('levelRetry',pending[0].conflict?'Review versions':'Retry sync','primary wide'):'')+
 (copy&&hub.signed&&!pending.length?tile('levelUndo','RefreshCw','Restore previous '+(copy.field==='trainingWeek'?'week':'meal collection'),'From your last conflict on this device'):'')+
 (state.session?btn('resumeSession','Return to workout','pill wide'):''))
}
function routineOptions(){
 const options=studioPlans().flatMap(p=>p.live?.days.map((d,i)=>`<option value="${p.id}:${p.version}:${i}">${E(p.live.title)} · ${E(d.title)}</option>`)||[])
 return options.length?`<label>Free workout<select name="routine"><option value="">No attachment</option>${options.join('')}</select></label>${note('Members can preview and train from this published session. Your logs and private notes stay private.')}`:''
}
function sharedRoutine(x){
 if(!x?.routine)return
 const [id,version,i]=x.routine.split(':'),p=programme(id)
 if(p?.owner===x.owner&&+p.version===+version&&p.live?.days[i])return {p,day:p.live.days[i]}
}
function routineButton(x){
 const ref=sharedRoutine(x)
 if(!ref)return x.routine?note('This workout version is no longer available.'):''
 return tile('levelTry:'+x.id,'Dumbbell','Try this workout',ref.day.title+' · '+ref.day.mins+' min')
}
function tryRoutine(x){
 const ref=sharedRoutine(x)
 if(!ref)return toast('Workout unavailable')
 const {p,day}=ref
 dialog(E(day.title),note(E(member(x.owner).name)+' · '+E(p.live.title)+' · '+day.mins+' min original')+
 `<div class="tryOptions">${choose('gear','Equipment',['Gym','Bodyweight','Chair','Dumbbells'],'Gym')}<label><input type="checkbox" name="short"> One set per exercise</label></div><div id="tryMoves"></div>`+
 btn('levelBegin:'+x.id,'Start workout','primary orange wide')+
 btn((p.mine?'pgOpen:':'pgSave:')+p.id,p.mine?'View programme':'Save programme to Train','text wide'))
 const refreshPreview=()=>{
  const next=adaptRoutine(day)
  $('#tryMoves').innerHTML=next.moves.map(m=>`<div class="item"><div class="grow"><b>${E(m.name)}</b><small>${E(pgDose(m))}${m.original?' · replaces '+E(m.original):''}</small></div></div>`).join('')+
   (next.omitted.length?note('Unavailable with this equipment · '+E(next.omitted.join(', '))):'')
  modal.querySelector('[data-do^="levelBegin"]').disabled=!next.moves.length
 }
 modal.querySelector('.tryOptions').onchange=refreshPreview
 refreshPreview()
}
function adaptRoutine(day){
 const gear=modal.querySelector('[name=gear]').value,short=modal.querySelector('[name=short]').checked
 const moves=[],omitted=[],reserved=new Set(day.moves.map(m=>m.name))
 for(const src of day.moves){
  const base=pgMove(src.name)
  if(!base)continue
  let move={...src}
  if(!weekAllowed(base,gear)){
   const sub=exercises.find(m=>m.name===src.alternative&&weekAllowed(m,gear)&&pgTimed(m.name)===pgTimed(src.name)&&!reserved.has(m.name))||exercises.find(m=>m.muscle===base.muscle&&weekAllowed(m,gear)&&pgTimed(m.name)===pgTimed(src.name)&&!reserved.has(m.name))
   if(!sub){omitted.push(src.name);continue}
   reserved.add(sub.name)
   move={...pgDefaultMove(sub.name),original:src.name,sets:src.sets}
  }
  if(short)move.sets=1
  moves.push(move)
 }
 return {moves,omitted,gear}
}
function beginRoutine(x){
 if(state.session)return dialog('Workout in progress',note('Finish your current workout first.')+btn('resumeSession','Return to workout','primary wide'))
 const ref=sharedRoutine(x)
 if(!ref)return toast('Session unavailable')
 const {moves,gear}=adaptRoutine(ref.day)
 if(!moves.length)return
 creatorEvent('start',ref.p.id)
 state.session={plan:-1,kit:gear,dayPlan:{...structuredClone(ref.day),moves},start:Date.now(),time:0,done:[]}
 save();navigate('Workouts');routine(-1,true)
}
