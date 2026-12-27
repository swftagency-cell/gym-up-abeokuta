'use strict'
const rpRooms=()=>offline?[]:hub.partners?.rooms||[]
const rpRoom=id=>rpRooms().find(r=>r.id===id)
const rpName=r=>r.pair?member(r.owner===hub.me?(r.people.find(x=>!own(x.id))?.id||r.invited[0]):r.owner).name:r.title
const rpBack=()=>btn('rpHome',I('ChevronLeft',16)+'Partners','text')
const rpStamp=s=>new Date(+s).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
const rpWhen=s=>s.replace('T',' ')+' WAT'
const rpNoticeId=r=>'chat'+r.id+r.latest
const rpUnread=r=>!r.joined||r.latest&&!state.noticeRead?.includes(rpNoticeId(r))
const rpBadge=()=>rpRooms().some(rpUnread)?'<i class="rpDot"></i>':''
async function rpRequest(d){
 const res=await gymFetch('/api/update',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json','x-gym-up':'1','X-Gym-Profile':scope},body:JSON.stringify(d)})
 const reply=await res.json()
 if(!res.ok)throw Object.assign(Error(reply.message||reply.error||'Could not save changes.'),{status:res.status})
 return reply
}
function rpHome(){
 if(!hub.signed)return uiAction('uauth')
 if(!requireMember())return
 if(hub.profileHidden)return dialog('Private profile',note('Enable your community profile to use partners and groups.')+btn('nav:Settings','Settings','primary wide'))
 if(offline)return toast('Reconnect to view partners')
 const rooms=rpRooms().slice().sort((a,b)=>Number(!b.joined)-Number(!a.joined))
 dialog('Training partners',`<div class="rpWrap">
 <div class="rpTop">${photo('squad')}<div>${pgTag('Invite only')}<h3>Train together</h3><span>One partner or a group of up to 12.</span></div></div>
 <div class="fields">${btn('rpNew','Find a partner','primary wide orange')}${btn('rpGroup','New group','pill wide')}</div>
 <div class="between"><h3>Conversations</h3>${btn('rpRefresh','Refresh','text')}</div>
 ${rooms.map(r=>tile('rpOpen:'+r.id,r.pair?'UserRound':'Users',E(rpName(r))+(rpUnread(r)?'<i class="rpDot"></i>':''),!r.joined?'Invitation from '+member(r.owner).name:r.people.length<2?'Waiting for acceptance':r.meeting?rpWhen(r.meeting):r.goal+' days a week · '+r.people.length+' members')).join('')||note('Invite a follower. Messages and group details appear after they accept.')}
 ${tile('rpGyms','MapPin','People at my gym','Opt in separately at each branch')}
 ${tile('ccHome','Trophy','More challenges','Partner, gym and community challenges')}</div>`)
}
function rpCreate(pair,selected='',room=null){
 const skip=new Set(room?[...room.people.map(x=>x.id),...room.invited]:[])
 const options=members().filter(m=>!own(m.id)&&followsMe(m.id)&&!skip.has(m.id)&&!linked('mute',m.id))
 dialog(room?'Invite followers':pair?'Invite a partner':'Private group',rpBack()+(options.length?`<form id="rpCreate" data-id="${room?.id||''}" data-pair="${pair?1:0}">
 ${room?'':(pair?'':input('Group name','title','','required maxlength="55" placeholder="Saturday strength"'))+numField('Weekly goal · training days','goal',Math.min(7,state.goal),7)}
 <label>${pair?'Choose a follower':'Select followers'}<input id="rpFilter" placeholder="Search by name" type="search"></label>
 <div class="rpChoose">${options.map(m=>`<label><input name="targets" type="${pair?'radio':'checkbox'}" value="${E(m.id)}" ${m.id===selected?'checked':''}>${avatar(m.id)}${E(m.name)}</label>`).join('')}</div>
 ${note('Invitees see your name, group title and weekly goal. Scores stay private until each person opts in.')}
 ${submit('Send invitation')}</form>`:note('Only followers can receive an invitation. Connect with someone from Community first.')+btn('socialPeople:Everyone','Find people','primary wide')))
}
function rpOpen(id){
 const r=rpRoom(id)
 if(!r)return rpHome()
 const host=own(r.owner),mine=r.people.find(x=>own(x.id))
 const board=r.people.filter(x=>x.ranked).sort((a,b)=>b.score-a.score)
 const going=r.people.filter(p=>p.attending).map(x=>E(member(x.id).name)).join(', ')
 const exit=host?'Close '+(r.pair?'partnership':'group'):r.joined?'Leave':'Decline'
 dialog(E(rpName(r)),rpBack()+`<div class="rpWrap">
 ${!r.joined?note('Invited by '+E(member(r.owner).name)+' · '+r.goal+' training days a week. Joining shares your profile with members. You choose whether to rank.')+btn('rpAccept:'+id,'Accept invitation','primary wide orange')+btn('levelBlock:'+r.owner,'Block sender','text wide'):`
 <div class="rpScore">${pgTag('Your week · Mon – Sun')}<h3>${mine.score} / ${r.goal} training days</h3>${bar(100*mine.score/r.goal)}</div>
 ${r.people.length>1?btn('rpChat:'+id,I('MessageCircle',18)+'Messages'+(rpUnread(r)?'<i class="rpDot"></i>':''),'primary wide'):note('Messages unlock when someone accepts.')}
 ${r.meeting?jRow('Next session',rpWhen(r.meeting))+note(going?'Going · '+going:'No responses yet')+btn('rpAttend:'+id,r.attending?'Cancel RSVP':'Count me in','pill wide'):''}
 ${host?btn('rpPlan:'+id,I('CalendarDays',16)+(r.meeting?'Change session':'Schedule a workout'),'pill wide'):''}
 <h3>Weekly leaderboard</h3>
 ${board.map(p=>jRow(E(member(p.id).name),labelCount(p.score,'day'))).join('')||note('No scores shared yet.')}
 ${note('One point per synced training day since joining, reset each Monday in Lagos. Only your count is shared.')}
 ${btn('rpRank:'+id,r.ranked?'Make my score private':'Share my weekly score','pill wide')}
 <h3>Members · ${r.people.length}</h3>
 ${r.people.map(p=>`<div class="rpPerson">${btn('xperson:'+p.id,avatar(p.id)+E(member(p.id).name),'text')}${own(p.id)?'<small>You</small>':btn('rpManage:'+id+'.'+p.id,'Options','pill')}</div>`).join('')}
 ${host?r.invited.map(m=>jRow(E(member(m).name)+' · Pending',btn('rpRemove:'+id+'.'+m,'Cancel','text'))).join(''):''}
 ${host&&!r.pair&&r.people.length+r.invited.length<12?btn('rpInvite:'+id,'Invite followers','pill wide'):''}`}
 ${btn('rpLeave:'+id,exit,'text wide')}</div>`)
}
async function rpChange(intent,id,extra={}){
 const result=await update({op:'room',intent,...(id?{id}:{}),...extra})
 render()
 if(intent==='near')return rpGyms()
 if(intent==='leave')return rpHome()
 if(intent==='send')return rpChat(id)
 if(intent==='report')toast('Reported to Gym Up')
 rpOpen(result||id)
}
function rpGyms(){
 const ids=gymList().filter(g=>clubSelf(g.id).joined)
 dialog('People at my gym',rpBack()+note('Visible only to other members of each selected crew. This shares your profile and gym affiliation. No visit times or live location are shown.')+
 (ids.map(g=>{
 const list=(hub.partners?.near||[]).filter(x=>x.gym_id===g.id)
 const on=list.some(x=>own(x.member))
 return '<h3>'+E(g.name)+'</h3>'+btn('rpNear:'+g.id,on?'Hide me here':'Show me to this crew','pill wide')+list.filter(x=>!own(x.member)).map(x=>tile('xperson:'+x.member,'UserRound',E(member(x.member).name),'View profile')).join('')
 }).join('')||note('Join a gym crew to find members here.'))+btn('nav:Discover','Explore gyms','text wide'))
}
const rpBubble=(id,m)=>`<article class="${own(m.sender)?'rpMine':''}"><small>${E(member(m.sender).name)} · ${rpStamp(m.created)}</small><p>${E(m.body)}</p>${own(m.sender)?'':btn('rpReport:'+id+'.'+m.id+'.'+m.sender,'Report or block','text')}</article>`
let rpVersion=0,rpReading=false
// Refresh just the thread. Keep the draft and scroll position intact.
setInterval(async()=>{
 const form=$('#rpMessage'),thread=$('.rpThread')
 if(!form||!thread||working||rpReading||document.hidden||!modal.open)return
 rpReading=true
 try{
  const id=form.dataset.id
  const data=await rpRequest({op:'room',intent:'read',id})
  if(!form.isConnected||!modal.open||working)return
  const stick=thread.scrollHeight-thread.scrollTop-thread.clientHeight<45
  const html=(data.more?btn('rpOlder:'+id+'.'+data.messages[0].id,'Earlier messages','pill wide'):'')+data.messages.map(m=>rpBubble(id,m)).join('')
  if(!html&&!thread.querySelector('article'))return
  if(thread.innerHTML!==html)thread.innerHTML=html||note('No messages.')
  if(stick)thread.scrollTop=thread.scrollHeight
  const last=data.messages.filter(m=>!own(m.sender)).at(-1)
  const r=rpRoom(id)
  if(last&&r&&last.id!==r.latest){
   r.latest=last.id
   if(stick)state.noticeRead=[...(state.noticeRead||[]),rpNoticeId(r)].slice(-600)
   save();headerView()
  }
 }catch(e){
  if(form.isConnected&&[401,403,404].includes(e.status)){closeModal();toast('Conversation no longer available')}
 }finally{rpReading=false}
},15000)

async function rpChat(id,before=null){
 const request=++rpVersion
 const r=rpRoom(id)
 if(!r?.joined)return rpHome()
 if(!modal.open)dialog(E(rpName(r)),inlineLoader())
 const anchor=$('#modalTitle')
 const data=await rpRequest({op:'room',intent:'read',id,before})
 if(request!==rpVersion||!anchor?.isConnected||!modal.open)return
 const latest=data.messages.filter(m=>!own(m.sender)).at(-1)
 if(!before&&latest){
  r.latest=latest.id
  state.noticeRead=[...new Set([...(state.noticeRead||[]),rpNoticeId(r)])].slice(-600)
  save();headerView()
 }
 const messages=data.messages.map(m=>rpBubble(id,m)).join('')

 dialog(E(rpName(r)),`<div class="between">${btn('rpOpen:'+id,'‹ Details','text')}${btn('rpChat:'+id,'Refresh','text')}</div>
 <div class="rpThread">${data.more?btn('rpOlder:'+id+'.'+data.messages[0].id,'Earlier messages','pill wide'):''}${messages||note('Say hello and agree on a time to train. Messages are visible to members. Reported messages go to Gym Up for review.')}</div>
 ${before?btn('rpChat:'+id,'Latest messages','primary wide'):`<form id="rpMessage" data-id="${id}"><label>Message<textarea name="body" rows="2" maxlength="600" required placeholder="How did training go?"></textarea></label>${submit('Send message')}</form>`}`)
 const thread=$('.rpThread');thread.scrollTop=thread.scrollHeight
}
document.addEventListener('input',e=>{
 if(e.target.id==='rpFilter')for(const label of document.querySelectorAll('.rpChoose label'))label.hidden=!norm(label.textContent).includes(norm(e.target.value))
})
function rpAction(a,arg=''){
 const [id,memberId,sender]=arg.split('.'),r=rpRoom(id)
 switch(a){
 case 'rpHome':return rpHome()
 case 'rpRefresh':return task(async()=>{await sync();render();rpHome()})
 case 'rpNew':return rpCreate(true,id)
 case 'rpGroup':return rpCreate(false)
 case 'rpOpen':return rpOpen(id)
 case 'rpInvite':return rpCreate(false,'',r)
 case 'rpAccept':return task(()=>rpChange('accept',id))
 case 'rpRank':return task(()=>rpChange('rank',id,{on:!r.ranked}))
 case 'rpAttend':return task(()=>rpChange('attend',id,{on:!r.attending}))
 case 'rpGyms':return rpGyms()
 case 'rpNear':return task(()=>rpChange('near',id,{on:!hub.partners?.near?.some(x=>x.gym_id===id&&own(x.member))}))
 case 'rpPlan':return dialog('Train together','<form id="rpMeeting" data-id="'+id+'">'+input('Date and time · Lagos','meeting',r.meeting||'','type="datetime-local" required')+note('Everyone in this conversation can RSVP. Changing the time resets responses.')+submit('Schedule session')+'</form>'+(r.meeting?btn('rpCancel:'+id,'Cancel session','text wide'):''))
 case 'rpCancel':return task(()=>rpChange('meet',id,{meeting:null}))
 case 'rpChat':case 'rpOlder':return task(()=>rpChat(id,memberId))
 case 'rpManage':return dialog(E(member(memberId).name),btn('levelBlock:'+memberId,'Block member','pill wide')+(own(r.owner)&&!r.pair?btn('rpRemove:'+arg,'Remove from group','text wide'):'')+btn('rpOpen:'+id,'Back','text wide'))
 case 'rpRemove':return confirmAction('Remove member?',E(member(memberId).name)+' will lose access to this group.','rpRemoveYes:'+arg,'Remove')
 case 'rpRemoveYes':return task(()=>rpChange('remove',id,{member:memberId}))
 case 'rpReport':return dialog('Message options','<form id="rpFlag" data-id="'+id+'" data-note="'+memberId+'">'+choose('reason','Reason',['Spam','Harassment','Abuse','Inappropriate content'],'Spam')+note('An operator can review this message.')+submit('Report message')+'</form>'+btn('levelBlock:'+sender,'Block sender','pill wide'))
 case 'rpLeave':return confirmAction('Leave conversation?',own(r.owner)||r.pair?'This ends the invitation or conversation for everyone.':'You will lose access. Existing messages remain with the group.','rpLeaveYes:'+id,'Confirm')
 case 'rpLeaveYes':return task(()=>rpChange('leave',id))
 case 'rpSettings':return rpSettings()
 case 'rpCard':return rpCard(+id)
 case 'rpSaveCard':return rpSaveCard()
 }
}
function rpSubmit(form,f,id){
 if(form.id==='rpSchedule')return task(()=>rpSave(form,f))
 if(form.id==='rpCreate'){
  const targets=new FormData(form).getAll('targets')
  if(!targets.length)return toast('Choose a follower')
  return task(()=>rpChange(id?'invite':'create',id,{targets,title:f.title||'Training partners',pair:form.dataset.pair==='1',goal:+f.goal||3}))
 }
 if(form.id==='rpMessage')return task(()=>rpChange('send',id,{body:f.body.trim()}))
 if(form.id==='rpFlag')return task(()=>rpChange('report',id,{note:form.dataset.note,reason:f.reason}))
 if(form.id==='rpMeeting')return task(()=>rpChange('meet',id,{meeting:f.meeting}))
}

const rpDefaults=()=>({days:[1,3,5],training:null,meal:null,quiet:!!profileOptions().quiet,from:'21:00',to:'07:00',zone:Intl.DateTimeFormat().resolvedOptions().timeZone,...state.reminders})
const rpTime=d=>String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')
const rpQuiet=(s,t)=>s.quiet&&(s.from<=s.to?t>=s.from&&t<s.to:t>=s.from||t<s.to)
const rpCheck=(name,checked,text)=>'<label class="jrCheck"><input type="checkbox" name="'+name+'" '+(checked?'checked':'')+'>'+text+'</label>'
const rpCapable=()=>hub.signed&&window.isSecureContext&&'Notification'in window&&'PushManager'in window&&'serviceWorker'in navigator
function rpSettings(){
 const s=rpDefaults()
 dialog('Reminders',`<form id="rpSchedule">
 ${rpCheck('work',s.training,'Workout reminder')}${input('Workout time','training',s.training||'08:00','required type="time"')}
 <div class="rpDays">${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((d,i)=>`<label><input type="checkbox" name="days" value="${i}" ${s.days.includes(i)?'checked':''}><span>${d}</span></label>`).join('')}</div>
 ${rpCheck('food',s.meal,'Daily meal reminder')}${input('Meal time','meal',s.meal||'13:00','required type="time"')}
 ${rpCheck('quiet',s.quiet,'Quiet hours · Silence push and unread dots')}
 <div class="fields">${input('From','from',s.from,'type="time" required')}${input('Until','to',s.to,'type="time" required')}</div>
 ${bridge()?rpCheck('phone',s.nativeAlerts,'Schedule on this phone'):rpCapable()?rpCheck('push',s.push&&Notification.permission==='granted'&&hub.remindersEnabled,'Also notify this device'):''}
 ${note('Reminders appear in the bell. Logging a workout or meal clears its reminder for the day. Times use '+E(Intl.DateTimeFormat().resolvedOptions().timeZone)+'.')}
 ${note(bridge()?'Phone reminders follow this schedule even after logging. Your phone may delay delivery.':!hub.signed?'Sign in for device notifications.':!rpCapable()?'Push unavailable here. On iPhone, add Gym Up to your Home Screen and open it there.':'Push uses your current session and may be delayed or missed while the server sleeps. Re-enable after signing in again.')}
 ${submit('Save reminders')}</form>`)
}
async function rpSave(form,f){
 const s={days:new FormData(form).getAll('days').map(Number),training:f.work?f.training:null,meal:f.food?f.meal:null,quiet:!!f.quiet,from:f.from,to:f.to,zone:Intl.DateTimeFormat().resolvedOptions().timeZone}
 if(s.training&&!s.days.length)throw Error('Select a training day.')
 if(s.quiet&&s.from===s.to)throw Error('Choose different quiet hours.')
 if(bridge()){
  s.nativeAlerts=!!(f.phone&&(s.training||s.meal))
  if(s.nativeAlerts&&[s.training,s.meal].some(t=>t&&rpQuiet(s,t)))throw Error('Choose reminder times outside quiet hours.')
  deviceSend('reminders',{schedule:s.nativeAlerts?s:null})
  state.reminders=s
  return commit('Reminder schedule saved')
 }
 const push=!!(f.push&&(s.training||s.meal))
 if(push&&[s.training,s.meal].some(t=>t&&rpQuiet(s,t)))throw Error('Choose reminder times outside quiet hours.')
 if(push){
  if(await Notification.requestPermission()!=='granted')throw Error('Notifications are off in your browser. Untick device notifications to save bell reminders.')
  const reg=await navigator.serviceWorker.getRegistration()
  if(!reg?.active)throw Error('Reload Gym Up and try again once device notifications are ready.')
  const {publicKey}=await rpRequest({op:'reminders',intent:'key'})
  const bytes=Uint8Array.from(atob(publicKey.replace(/-/g,'+').replace(/_/g,'/')+'='),c=>c.charCodeAt(0))
  const sub=await reg.pushManager.getSubscription()||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes})
  await rpRequest({op:'reminders',intent:'enable',settings:s,subscription:sub.toJSON()})
 }else if(hub.signed&&(state.reminders?.push||!offline)){
  await rpRequest({op:'reminders',intent:'disable'})
 }
 hub.remindersEnabled=push
 state.reminders={...s,push}
 commit('Reminders saved')
}
function rpNotices(add){
 const s=rpDefaults(),now=new Date(),t=rpTime(now),today=key()
 if(s.training&&s.days.includes(now.getDay())&&s.training<=t&&!state.workouts.some(w=>w.day===today))
  add('training','reminder'+today+s.training,'Dumbbell','Time to train',s.training+' · Your workout reminder','coachStart')
 if(s.meal&&s.meal<=t&&!todayMeals().length)add('food','meal'+today+s.meal,'Apple','Log your meal',s.meal+' · Review food and portions','scan')
 for(const r of rpRooms()){
  const title=rpName(r)
  if(!r.joined)add('partners','invite'+r.id,'UserPlus',title,'Training invitation from '+member(r.owner).name,'rpOpen:'+r.id)
  else{
   if(r.latest)add('partners',rpNoticeId(r),'MessageCircle',title,'New messages','rpChat:'+r.id)
   if(r.meeting&&r.meeting.slice(0,10)>=clubToday())add('partners',r.id+r.meeting,'CalendarDays',title,'Training · '+rpWhen(r.meeting),'rpOpen:'+r.id)
   if(r.people.length>1&&r.people.find(p=>own(p.id))?.score>=r.goal)add('partners',r.id+'win'+sevenDay((new Date(clubToday()+'T12:00:00Z').getUTCDay()+6)%7),'Trophy',title,'Weekly target reached','rpOpen:'+r.id)
  }
 }
 for(const v of hub.myVisits||[])if(v.status==='CONFIRMED'&&v.day===clubToday())add('gyms','visit'+today+v.id,'CalendarDays',v.gymName,'Your gym visit is today','gym:'+v.gymId)
 const previous=jStats(state.workouts.filter(w=>w.day<today)).best
 for(const row of jStats(jRange(state.workouts,today)).best.values()){
  const old=previous.get(row.exercise)
  if(old&&(old.kg<row.kg||old.kg===row.kg&&old.reps<row.reps))add('training',today+row.exercise+setValue(row),'Trophy','New personal record',row.exercise+' · '+setValue(row),'jrStrength')
 }
 const rank=currentRank()
 if(rank&&state.workouts.some(w=>w.day===today)&&milestones6[rank-1]?.[0]===trainingDays())add('training','earned'+rank,'Trophy','Training badge earned',rankTitle(rank),'jrWins')
}
setInterval(()=>{
 if(!appReady||document.hidden||isEntry())return
 headerView()
 if($('#modalTitle')?.textContent==='Notifications')drawInbox()
},60000)
function rpCard(i){
 const w=state.workouts[i]
 if(!w)return
 dialog('Workout card',`<canvas id="rpCanvas" width="900" height="760" role="img" aria-label="Workout summary"></canvas>
 ${note('Includes the workout title, date, time and set count. Check the title before sharing.')}
 ${btn('rpSaveCard','Save image','primary wide')}${btn('xshare:'+i,'Share to Community','pill wide')}`)
 const g=$('#rpCanvas').getContext('2d')
 g.fillStyle='#1c211e';g.fillRect(0,0,900,760)
 for(let n=0;n<15;n++){
  g.beginPath();g.lineWidth=3;g.strokeStyle='#ff703b';g.arc(744,84,98+n*13,0,Math.PI*2);g.stroke()
 }
 const draw=(text,x,y,size)=>{g.fillStyle='#faf9f5';g.font='800 '+size+'px Manrope, sans-serif';g.fillText(text,x,y,790)}
 draw('GYM UP',52,88,40);draw('WORKOUT COMPLETE',52,282,24);draw(w.title,52,417,73)
 draw(w.day,52,483,32);draw(w.mins+' min'+(w.setLog?.length?'    /    '+labelCount(w.setLog.length,'set'):''),52,673,60)
}
function rpSaveCard(){
 const a=document.createElement('a')
 a.href=$('#rpCanvas').toDataURL();a.download='Gym-Up-workout.png';a.click()
}
