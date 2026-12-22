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
   (x.audience===level?18:0)+match-7*Math.log2(1+age)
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
 const subtitle=[dateLabel(x.created),x.audience&&x.audience!=='Everyone'?x.audience:author.specialty||author.role].join(' · ')
 return `<article class="story streamPost">
 ${person(x.owner,subtitle,(!own(x.owner)&&!linked('follow',x.owner)?follow(x.owner):'')+circle('levelMenu:'+x.id,'Ellipsis','Post options'))}
 ${x.pic||x.photo?visual(x,'storyPhoto'):''}${progressCard(x.progress)}
 <p>${E(x.body)}</p>
 ${attached&&attached.status==='Listed'&&!hidden(attached.id)?btn('xitem:'+attached.id,visual(attached)+`<span class="grow"><small>${E(attached.category)}</small><b>${E(attached.title)}</b></span><b>${cash(attached.price)}</b>`+I('ChevronRight',17),'orderRow attached'):''}
 <div class="postTools">
 ${btn('xheart:'+x.id,I('Heart',21,liked)+(x.hearts||0),liked?'liked':'',liked?'Unlike post':'Like post')}
 ${btn('xreply:'+x.id,I('MessageCircle',21)+replies(x.id).length,'','View comments')}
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
  html.push(`<article class="remark ${parent?'nested':''}" data-comment="${c.id}">${avatar(c.owner)}
  <div><b>${E(m.name)}${rankStamp(m.rank)}</b> <small>${dateLabel(c.created)}</small>
  <p>${parent?`<strong>${E(member(parent.owner).name)} </strong>`:''}${E(c.body)}</p>
  ${btn('levelReply:'+c.id,'Reply','text') }${own(c.owner)?btn('xunreply:'+c.id,'Delete','text'):''}</div>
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
 <div id="threadList">${discussionList(id)}</div></div>
 <form id="xreply" data-id="${id}"><input type="hidden" name="parent"><div id="replyTarget"></div>
 ${hub.me&&!offline?`<div class="sendRemark">${avatar(hub.me)}<input name="body" required maxlength="400" placeholder="Add a comment…" aria-label="Add a comment"><button type="submit" aria-label="Send comment">${I('Send',18)}</button></div>`:btn('levelJoin:'+id,hub.signed?'Set up profile to comment':'Sign in to comment','primary wide')}</form></div>`)
 modal.classList.add('sheet')
 if(sent)modal.querySelector('[data-comment="'+sent+'"]')?.scrollIntoView({block:'nearest'})
 const handle=modal.querySelector('.dialogHead')
 let start
 handle.ontouchstart=e=>{start=e.touches[0].clientY}
 handle.ontouchend=e=>{if(e.changedTouches[0].clientY-start>65)closeModal()}
}
function discoverAction(a,id){
 switch(a){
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
  dialog('Post options',tile('xcopy:post/'+id,'Share2','Copy post link')+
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
   if(form&&modal.open&&form.isConnected)$('#threadList').innerHTML=discussionList(form.dataset.id)
  }else{render();toast(on?'Saved to Discover':'Removed from saved')}
 })
 }
}
