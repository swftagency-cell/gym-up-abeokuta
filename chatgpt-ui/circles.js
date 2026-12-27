'use strict'
const creatorInfo=()=>hub.creatorData||{}
const creatorPage=id=>creatorInfo().pages?.find(p=>p.owner===id)||{}
const circles=()=>offline?[]:(hub.circles||[]).filter(c=>!linked('mute',c.owner))
const circleDone=c=>c.mine?.score>=c.goal
const circleOver=c=>c.ends<clubToday()
const circleInvite=c=>c.partner===hub.me&&!c.mine
const sevenDay=n=>new Date(Date.now()-n*86400000).toLocaleDateString('sv-SE',{timeZone:'Africa/Lagos'})
const circleScope=c=>c.partner?'Partner':c.gym_id?clubName(c.gym_id):'Community'
function creatorEvent(intent,id){
 if(!hub.signed||hub.profileHidden||offline||!id||own(intent==='visit'?id:programme(id)?.owner))return
 fetch('/api/update',{method:'POST',headers:{'Content-Type':'application/json','x-gym-up':'1','Accept':'application/json','X-Gym-Profile':scope},body:JSON.stringify({op:'circle',intent,id})}).catch(()=>{})
}
function creatorBanner(m){
 const p=creatorPage(m.id)
 return (p.cover?visual({photo:p.cover},'ccCover'):'')+(p.verified?'<div class="ccVerified">'+I('Check',15)+' Reviewed creator</div>':'')
}
function creatorBio(m){
 const p=creatorPage(m.id)
 const featured=programme(p.featured)
 const work=visiblePosts().filter(x=>x.owner===m.id&&x.progress&&x.photo).slice(0,6)
 return (p.credentials?note(E(p.credentials)+(p.verified?'':' · Self-reported')):'')+
 (p.social?'<a class="ccSocial" href="https://www.instagram.com/'+encodeURIComponent(p.social)+'/" target="_blank" rel="noopener noreferrer">@'+E(p.social)+' ↗</a>':'')+
 (own(m.id)?btn('pgStudio','Creator Studio','pill wide'):followsMe(m.id)?btn('ccNew:'+m.id,'Start a partner challenge','pill wide'):'')+
 (featured?.live&&featured.owner===m.id?'<h3>Featured programme</h3>'+pgCard(featured,true):'')+
 (work.length?'<h3>Progress gallery</h3><div class="ccGallery">'+work.map(x=>btn('xreply:'+x.id,visual(x),'','View progress post')).join('')+'</div>':'')
}
function editCreator(){
 const p=creatorPage(hub.me),status=creatorInfo().status
 dialog('Creator profile',`<form id="ccPage">${creatorBanner(member(hub.me))}
 <label>Cover photo<input type="file" name="cover" accept="image/*"></label>
 ${p.cover?'<label><input type="checkbox" name="removeCover"> Remove current cover</label>':''}
 <label>Qualifications<textarea maxlength="180" name="credentials" placeholder="Training and certifications">${E(p.credentials||'')}</textarea></label>
 <label>Instagram username<input name="social" maxlength="30" pattern="[a-zA-Z0-9_.]{1,30}" value="${E(p.social||'')}" placeholder="Without @"></label>
 <label>Featured programme<select name="featured">${creatorChoices(p.featured)}</select></label>
 ${note('Visible on your community profile. Add a photo to a progress post to include it in your gallery. Never include private documents.')}
 ${note(({pending:'Review pending',approved:'Reviewed · Changing qualifications requires a new review.',declined:'Review declined · Update your qualifications before reapplying.'})[status]||'A Gym Up operator can review your qualifications for a creator badge.')}
 <label><input type="checkbox" name="apply"> Request review after saving</label>
 ${submit('Save profile')}${btn('xmember','Edit name, bio & specialty','text wide')}</form>`)
}
function creatorChoices(selected){
 return '<option value="">None</option>'+studioPlans().filter(p=>p.live).map(p=>'<option value="'+p.id+'" '+(p.id===selected?'selected':'')+'>'+E(p.live.title)+'</option>').join('')
}
function creatorReview(){
 return `<details class="deskSection"><summary>Creator reviews</summary>${(creatorInfo().review||[]).map(p=>`<section><h3>${E(member(p.owner).name)}</h3>${note(E(p.credentials))}<div class="row">${p.status==='pending'?btn('ccApprove:'+p.owner,'Approve','pill'):''}${btn('ccReject:'+p.owner,p.status==='pending'?'Decline':'Remove badge','text')}</div></section>`).join('')||note('No applications yet.')}</details>`
}
function creatorInsights(){
 const info=creatorInfo(),days=Array.from({length:7},(_,i)=>sevenDay(6-i))
 const visits=days.map(d=>Number(info.visits?.[d]||0)),max=Math.max(...visits,1)
 const plans=studioPlans(),starts=p=>Number(info.starts?.[p.id]||0)
 const exercisesByPlan=new Map()
 for(const p of plans)if(p.live&&starts(p))for(const name of new Set(p.live.days.flatMap(d=>d.moves.map(m=>m.name))))exercisesByPlan.set(name,(exercisesByPlan.get(name)||0)+starts(p))
 const top=[...exercisesByPlan].sort((a,b)=>b[1]-a[1]).slice(0,3)
 dialog('Studio insights',`<section class="pgStudio">${pgTag('Last 7 days · Lagos time')}
 <div class="pgStats">${[[visits.reduce((a,b)=>a+b,0),'Profile visits'],[info.newFollowers||0,'New followers'],[plans.reduce((n,p)=>n+starts(p),0),'Workout starts'],[plans.reduce((n,p)=>n+Number(p.stats?.saves||0),0),'Currently saved']].map(([n,t])=>'<div><b>'+n+'</b><small>'+t+'</small></div>').join('')}</div>
 <h3>Profile visits</h3><div class="ccChart">${visits.map((n,i)=>'<div>'+n+'<i style="height:'+Math.max(3,74*n/max)+'px"></i>'+new Date(days[i]+'T12:00:00').toLocaleDateString('en',{weekday:'short'})+'</div>').join('')}</div>
 ${note('One visit or start per signed-in member per day for each programme. Your own activity is excluded. Saves reflect current bookmarks.')}
 <h3>Most started</h3>${plans.sort((a,b)=>starts(b)-starts(a)).map(p=>`<section><b>${E((p.live||p.draft).title)}</b><small>${starts(p)} starts · ${p.stats?.saves||0} saved · ${p.stats?.finished||0} completed all time</small></section>`).join('')||note('Publish your first programme to see activity.')}
 ${top.length?'<h3>In your most started plans</h3>'+top.map(([n,count])=>'<div class="between"><b>'+E(n)+'</b><small>'+count+' plan starts</small></div>').join(''):''}
 ${btn('pgStudio','Back to Studio','pill wide')}</section>`)
}
function circleBar(){
 const active=circles().find(c=>c.mine&&!circleDone(c)&&!circleOver(c))
 return `<div class="ccBar">${btn('rpHome',I('Users',17)+'Partners'+rpBadge(),'ccJump')}${btn('ccHome',I('Trophy',17)+'Challenges'+(active?'<small>'+active.mine.score+'/'+active.goal+' days</small>':''),'ccJump')}${btn('pgStudio',I('Layers',16)+'Creator Studio','ccJump')}</div>`
}
function ccDays(){
 const dates=new Set(state.workouts.filter(w=>w.serverId).map(w=>w.day))
 let streak=0,i=dates.has(clubToday())?0:1
 while(dates.has(sevenDay(i++)))streak++
 return streak
}
function ccMeter(c){
 return '<div class="ccTrack" aria-label="'+c.mine.score+' of '+c.goal+' days">'+Array.from({length:c.goal},(_,i)=>'<i class="'+(i<c.mine.score?'ccLit':'')+'"></i>').join('')+'</div>'
}
function ccList(tab='Active'){
 if(offline)return toast('Reconnect to view challenges')
 if(!hub.signed)return uiAction('uauth')
 if(!requireMember())return
 const all=circles(),wins=all.filter(circleDone),active=all.filter(c=>!circleOver(c)&&!circleDone(c))
 const best=all.filter(c=>!c.partner&&!c.gym_id&&c.starts>=sevenDay(6)).sort((a,b)=>b.count-a.count)[0]
 const rows=tab==='History'?all.filter(c=>c.mine&&(circleDone(c)||circleOver(c))):tab==='Explore'?active.filter(c=>!c.mine&&!circleInvite(c)):active.filter(c=>c.mine||circleInvite(c))
 dialog('Challenges',`<section class="cc">
 <div class="ccHero">${photo('run')}<div>${pgTag('Your record')}<strong>${ccDays()}<em> day streak</em></strong><span>${labelCount(wins.length,'challenge')} completed</span></div></div>
 <div class="between">${btn('ccNew',I('Plus',16)+'New challenge','primary orange')}${btn('ccRefresh:'+tab,'Refresh','text')}</div>
 <div class="feedNav">${['Active','Explore','History'].map(t=>btn('ccTab:'+t,t,t===tab?'current':'')).join('')}</div>
 ${tab==='Explore'&&best&&best.count>1&&!circleOver(best)&&!circleDone(best)?pgTag('Most joined this week · '+E(best.title)):''}
 ${rows.map(c=>btn('ccOpen:'+c.id,`<span class="between">${pgTag(circleInvite(c)?'Invitation':circleDone(c)?'Completed':E(circleScope(c)))}${I(circleDone(c)?'Trophy':'ChevronRight',18)}</span><b>${E(c.title)}</b><small>${c.mine?c.mine.score+' of ':''}${labelCount(c.goal,'day')} · ${circleOver(c)?'Ended':'Ends'} ${pretty(c.ends)}</small>${c.mine?ccMeter(c):''}`,'ccCard')).join('')||note(tab==='History'?'Completed challenges will appear here.':tab==='Explore'?'No open challenges yet. Start one for your community.':'Set a training goal with a friend or join an open challenge.')+(tab==='Active'?btn('ccTab:Explore','Explore challenges','pill wide'):'')}
 ${note('Streaks count consecutive synced training days through today or yesterday. Rest whenever you need to.')}</section>`)
}
function ccNew(id){
 if(hub.profileHidden)return dialog('Private profile',note('Switch to a public community profile before hosting a challenge.')+btn('nav:Settings','Open settings','primary wide'))
 const people=members().filter(m=>!own(m.id)&&followsMe(m.id)&&!linked('mute',m.id))
 const gyms=gymList().filter(g=>manager(g.id))
 dialog('New challenge',`<form id="ccCreate">
 <label>Challenge name<input name="title" required maxlength="55" placeholder="e.g. Back to training"></label>
 <label>Who can join?<select name="audience"><option value="">Community · Open to members</option>
 ${people.map(m=>'<option value="p:'+m.id+'" '+(id===m.id?'selected':'')+'>Partner · '+E(m.name)+'</option>').join('')}
 ${gyms.map(g=>'<option value="g:'+g.id+'">Gym · '+E(g.name)+'</option>').join('')}</select></label>
 ${note('Choose one follower for a private partner challenge. Gym managers can also host a members-only challenge.')}
 <div class="pgPair">${choose('duration','Length in days',['7','14','30'],'7')}<label>Training days<input name="goal" type="number" required min="1" max="7" value="3"></label></div>
 <label>Suggested programme<select name="programme">${creatorChoices()}</select></label>
 ${note('Starts today. Any synced workout counts once per day. Your score stays private until you opt into the leaderboard.')}
 ${submit('Start challenge')}</form>`)
}
modal.addEventListener('change',({target:t})=>{
 if(t.name==='duration'&&t.form?.id==='ccCreate')t.form.elements.goal.max=t.value
})
function ccDetail(c){
 if(!c)return ccList()
 const done=circleDone(c),end=circleOver(c),p=programme(c.programme)
 const invite=circleInvite(c),partner=c.partner?member(own(c.owner)?c.partner:c.owner):null
 dialog('Challenge',`<section class="cc">${pgTag(E(circleScope(c))+' · '+(end?'Ended':'Ends')+' '+pretty(c.ends))}
 <h2>${E(c.title)}</h2><small>${partner?'With '+E(partner.name)+(c.count===1?' · Invitation pending':''):'By '+E(member(c.owner).name)+' · '+labelCount(c.count,'member')}</small>
 ${!partner?btn('rcLink:challenge.'+c.id,I('Link2',16)+'Copy challenge link','text wide'):''}
 ${c.mine?ccMeter(c):''}<h3>${done?'Goal reached':(c.mine?c.mine.score+' of ':'')+labelCount(c.goal,'training day')}</h3>
 ${note('One synced workout day counts from the day you join, using Lagos time. Workout details stay private.')}
 ${!c.mine?btn('ccJoin:'+c.id,invite?'Accept invitation':'Join challenge','primary orange wide')+(invite?btn('ccDecline:'+c.id,'Decline','text wide'):''):
 (done&&!c.partner?btn('ccShare:'+c.id,'Share achievement','primary wide orange'):!end?btn(p?.live?'pgOpen:'+p.id:'nav:Workouts',p?.live?'Train with me · '+E(p.live.title):'Open training','primary wide orange'):'')+
 (done?btn('ccAward:'+c.id,'Download achievement card','pill wide'):'')+'<h3>Leaderboard</h3>'+note('Only participants can see shared names and scores. The top 30 are shown.')+
 btn('ccRank:'+c.id,c.mine.ranked?'Hide my score':'Show my score','pill wide')+
 (c.board.map((x,i)=>'<div class="item"><b>'+(1+c.board.filter(y=>y.score>x.score).length)+'</b>'+avatar(x.id)+'<span class="grow">'+E(member(x.id).name)+'</span>'+x.score+' / '+c.goal+'</div>').join('')||note('No scores shared yet.'))}
 ${btn('ccHome','All challenges','text wide')}
 ${(own(c.owner)||hub.userRole==='OPERATOR'&&!c.partner)?btn('ccClose:'+c.id,'Remove challenge','text wide'):c.mine?btn('ccLeave:'+c.id,'Leave challenge','text wide'):''}</section>`)
}
function ccSubmit(form,f){
 return task(async()=>{
  if(form.id==='ccPage'){
   await update({op:'circle',intent:'page',credentials:f.credentials,social:f.social,featured:f.featured,apply:!!f.apply,removeCover:!!f.removeCover,image:await picture(f.cover)})
   render();pgStudio();toast('Creator profile saved')
  }else{
   const [type,id]=f.audience.split(':')
   const result=await update({op:'circle',intent:'create',goal:+f.goal,duration:+f.duration,title:f.title,programme:f.programme,partner:type==='p'?id:null,gym:type==='g'?id:null})
   render();ccDetail(circles().find(c=>c.id===result))
  }
 })
}
function ccAction(a,id){
 const c=circles().find(x=>x.id===id)
 switch(a){
 case 'ccVideos':return coachLibrary()
 case 'ccRemove':return confirmAction('Remove this clip?','The clip will disappear from all your programmes.','ccRemoveNow:'+id,'Remove')
 case 'ccRemoveNow':return task(async()=>{
  const clip=creatorInfo().clips.find(x=>x.id===id&&own(x.owner))
  await update({op:'circle',intent:'removeClip',exercise:clip.exercise})
  coachLibrary()
 })
 case 'ccPage':return editCreator()
 case 'ccStats':return creatorInsights()
 case 'ccHome':return ccList()
 case 'ccTab':return ccList(id)
 case 'ccRefresh':return task(async()=>{await sync();render();ccList(id)})
 case 'ccNew':return ccNew(id)
 case 'ccOpen':return ccDetail(c)
 case 'ccAward':return task(()=>ccAward(c))
 case 'ccShare':
  newPost();if($('#xpost'))$('#xpost textarea').value='I completed '+c.title+' · '+labelCount(c.goal,'training day')+' with Gym Up!'
  return
 case 'ccClose':case 'ccLeave':case 'ccDecline':
  return confirmAction(a==='ccClose'?'Remove challenge?':a==='ccLeave'?'Leave challenge?':'Decline invitation?',a==='ccClose'||c.partner?'This removes the challenge for all participants. Workout history is unchanged.':'Your challenge score will be removed. Your workouts stay private.',a+'Now:'+id,'Confirm')
 }
 const intent=a.slice(2).replace('Now','').toLowerCase()
 return task(async()=>{
  await update({op:'circle',intent,id,ranked:!c?.mine?.ranked,credentials:creatorPage(id).credentials})
  render()
  if(['approve','reject'].includes(intent))return openDeskModal()
  if(['join','rank'].includes(intent))return ccDetail(circles().find(x=>x.id===id))
  ccList()
 })
}
function ccNotices(add){
 if(!hub.signed||offline)return
 for(const c of circles()){
  if(circleInvite(c))add('community','invite'+c.id,'Users',member(c.owner).name+' invited you',c.title,'ccOpen:'+c.id)
  if(!c.mine)continue
  const won=circleDone(c)
  if(!won&&circleOver(c))continue
  if(c.partner&&own(c.owner)&&c.count===2)add('community','accepted'+c.id,'Users',member(c.partner).name+' joined you',c.title,'ccOpen:'+c.id)
  add('training',c.id+(won?'won':c.mine.score+clubToday()),'Trophy',won?'Challenge complete':c.title,won?c.title:c.mine.score+' of '+c.goal+' days · Ends '+pretty(c.ends),'ccOpen:'+c.id)
 }
 const summary=sharedData('week')
 if(summary)add('training','recap'+clubToday()+summary.sessions,'TrendingUp','Your last 7 days',labelCount(summary.sessions,'workout')+' · '+summary.minutes+' min','nav:Dashboard')
 for(const p of allProgrammes())if(p.live&&linked('follow',p.owner)&&!linked('mute',p.owner)&&!p.mine)
  add('community','release'+p.id+p.version,'Layers',member(p.owner).name+' · '+(p.version>1?'Updated programme':'Free programme'),p.live.title,'pgOpen:'+p.id)
 const status=creatorInfo().status
 if(status==='approved'||status==='declined')add('creator','review'+status,'Check','Creator review',status==='approved'?'Badge approved':'Please review your qualifications','ccPage')
}
function ccQuiet(){
 return rpQuiet(rpDefaults(),rpTime(new Date()))
}
let ccDrag=null
modal.addEventListener('dragstart',e=>{
 const t=e.target.closest('summary[data-grip]')
 if(t){ccDrag=Number(t.dataset.grip);e.dataTransfer.setData('text/plain',String(ccDrag))}
})
modal.addEventListener('dragover',e=>{
 if(ccDrag!=null&&e.target.closest('[data-move]'))e.preventDefault()
})
modal.addEventListener('dragend',()=>ccDrag=null)
modal.addEventListener('drop',e=>{
 const target=e.target.closest('[data-move]')
 if(ccDrag==null||!target)return
 e.preventDefault()
 const list=pgEdit.plan.days[pgEdit.at].moves,i=+target.dataset.move
 list.splice(i,0,list.splice(ccDrag,1)[0]);ccDrag=null;pgRedraw(i)
})
function coachDemo(owner,name){
 const clip=creatorInfo().clips?.find(c=>c.owner===owner&&c.exercise===name)
 return clip?'<details><summary>Coach demo · '+E(name)+'</summary><video class="ccMovie" controls playsinline preload="none" src="/api/coach-clip/'+clip.id+'"></video></details>':''
}
function coachLibrary(){
 const clips=(creatorInfo().clips||[]).filter(c=>own(c.owner))
 dialog('Coach videos',`<section class="cc">${pgTag(clips.length+' / 5 clips')}
 ${creatorInfo().status==='approved'?`<form id="ccVideo">
 <label>Exercise<select name="exercise">${exercises.map(x=>'<option>'+E(x.name)+'</option>').join('')}</select></label>
 <label>Short demonstration<input name="file" type="file" accept="video/mp4" required></label>
 ${note('Use your own MP4 up to 2 MB. This replaces the clip for this exercise across all your programmes. Signed-in members can see it.')}
 ${submit('Upload demonstration')}</form>`:note('Request a creator review from your profile to unlock uploads.')}
 ${clips.map(c=>coachDemo(c.owner,c.exercise)+btn('ccRemove:'+c.id,'Remove '+E(c.exercise)+' clip','text')).join('')}
 ${btn('pgStudio','Back to Studio','pill wide')}</section>`)
}
async function uploadCoach(f){
 if(!f.file.size||f.file.size>2097152||f.file.type!=='video/mp4')throw Error('Choose an MP4 up to 2 MB.')
 const clip=await new Promise((resolve,reject)=>{
  const reader=new FileReader()
  reader.onload=()=>resolve(reader.result.split(',')[1])
  reader.onerror=()=>reject(Error('Unable to read this file.'))
  reader.readAsDataURL(f.file)
 })
 await update({op:'circle',intent:'clip',exercise:f.exercise,clip})
 coachLibrary();toast('Video saved')
}
function ccSchedule(plan){
 const weeks=[...new Set(plan.days.map(d=>d.week))]
 return '<div class="ccSchedule">'+weeks.map(w=>'<small><b>Week '+w+'</b> · '+plan.days.filter(d=>d.week===w).map(d=>E(d.title)+(d.recovery?' → '+d.recovery+'d rest':'')).join(' · ')+'</small>').join('')+'</div>'
}
// Local image export. No personal identifiers or workout details are included.
async function ccAward(c){
 if(!circleDone(c))return
 const canvas=document.createElement('canvas')
 canvas.width=1080;canvas.height=1350
 const g=canvas.getContext('2d'),art=new Image()
 art.src='images/run.webp'
 await art.decode()
 const s=Math.max(1080/art.width,1350/art.height)
 g.drawImage(art,(1080-art.width*s)/2,0,art.width*s,art.height*s)
 const shade=g.createLinearGradient(0,0,0,1350)
 shade.addColorStop(0,'#12141190');shade.addColorStop(1,'#121411fa')
 g.fillStyle=shade;g.fillRect(0,0,1080,1350)
 await document.fonts.ready
 g.fillStyle='#ff692f';g.font='italic 74px Anton';g.fillText('///',74,126)
 g.fillStyle='white';g.fillText('GYM UP',182,126)
 g.font='bold 33px Manrope';g.fillText('CHALLENGE COMPLETE',78,620)
 g.font='284px Anton';g.fillText(String(c.goal),70,924)
 g.font='bold 45px Manrope';g.fillText(c.goal===1?'TRAINING DAY':'TRAINING DAYS',80,1000)
 g.fillStyle='#ff692f';g.fillRect(80,1055,920,9)
 g.fillStyle='white';g.font='bold 52px Manrope'
 const text=c.partner?'Partner challenge':c.title
 let split=text.length
 while(split>1&&g.measureText(text.slice(0,split)).width>920)split--
 if(split<text.length&&text.lastIndexOf(' ',split)>split/2)split=text.lastIndexOf(' ',split)
 g.fillText(text.slice(0,split),80,1165,920)
 g.fillText(text.slice(split).trim(),80,1230,920)
 const a=document.createElement('a')
 a.download='Gym-Up-challenge.png';a.href=canvas.toDataURL();a.click()
}
