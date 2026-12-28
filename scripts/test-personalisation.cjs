// Run with node scripts/test-personalisation.cjs. No server or npm dependencies required.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict')
const ui=path.resolve(__dirname,'../chatgpt-ui')
const source=file=>fs.readFileSync(path.join(ui,file+'.js'),'utf8')
const ctx=vm.createContext({structuredClone,modal:{addEventListener(){}},document:{addEventListener(){}},setInterval(){},state:{workouts:[]},prefs:()=>({unit:'kg'}),save(){},mlbs:2.2046226218})
const run=js=>vm.runInContext(js,ctx)
run(source('app').split('const plans=')[1].split('const fallbackGyms')[0].replace(/^\[/,'const plans=['))
run('const movementTags='+source('explore').split('const movementTags=')[1].split('const planEquipment')[0])
run(source('studio'))
ctx.crypto=require('node:crypto')
run('const date='+source('app').split('const date=')[1].split('const pretty=')[0])
run('const focuses='+source('finish').split('const focuses=')[1].split('const choices=')[0])
run('const pgMove='+source('programmes').split('const pgMove=')[1].split('const pgDose=')[0])
run('const pgDefaultMove='+source('programmes').split('const pgDefaultMove=')[1].split('\n')[0])
run('function pgCategory'+source('programmes').split('function pgCategory')[1].split('function pgGuidance')[0])
run(source('mobile').split('let mobileLock')[0])
run(source('recovery').split('let androidPort')[0])
run(source('coach'))
run(source('planner'))
run(source('plates'))
ctx.ok=assert
run(`
let checks=0
for(const [focus] of focuses)for(const [level] of levels)for(const kit of weekKits)for(const minutes of [10,15,25,35,45,60])for(const days of [[0],[0,2,4],[0,1,2,3,4,5,6]]){
 const week=buildWeek({focus,kit,level,minutes,days,place:'Home'})
 ok(week.days.length===days.length)
 for(const d of week.days){
  ok(d.moves.length>0&&d.mins<=minutes)
  ok(new Set(d.moves.map(m=>m.name)).size===d.moves.length)
  for(const m of d.moves){
   ok(weekAllowed(pgMove(m.name),kit))
   ok(techniques[m.name]&&m.amount>0&&Number.isInteger(m.amount)&&m.sets>=1)
  }
 }
 checks++
}
const r=plateItem({name:'test',grams:125,quantity:2,caloriesKcal:125,proteinG:12,carbsG:10,fatG:3})
ok(plateSum([r]).kcal===250)
r.portion=100
ok(plateSum([r,r]).kcal===200&&plateSum([r]).p===9.6)
r.portion=0
ok(!plateSum([r]).valid)
`)
console.log(run('checks'),'plans checked, portion and macro scaling passed')
run(`
const log=(effort,n=0)=>({day:key(-n),setLog:[{exercise:'Wall push-up',reps:10,effort}]})
const move=()=>({name:'Wall push-up',amount:10,sets:1})
const easy=move(),hard=move(),same=move()
coachProgress(easy,[log('Easy'),log('Steady',3)],0)
coachProgress(hard,[log('Hard')],0)
coachProgress(same,[log('Easy')],0)
ok.equal(easy.amount,11)
ok.equal(hard.amount,9)
ok.equal(same.amount,10)
const params={focus:'Build strength',kit:'Dumbbells',level:'Intermediate',minutes:20,days:[weekDay(0)],place:'Home',area:'Upper body'}
const today=buildWeek(params).days[0]
ok(today.moves.every(m=>coachGroups['Upper body'].includes(pgMove(m.name).muscle)))
const schedule={days:[{...today,date:key(-1)},{...today,date:key(1),completed:true}],end:key(5)}
const result=catchUpWeek(schedule)
ok.equal(result.days[0].date,key(3))
ok.equal(schedule.days[0].date,key(-1))
ok.equal(result.days[1].date,key(1))
state.workouts=[log('Hard',1)]
ok.equal(coachMode(),'Light')
state.workouts=[log('Steady')]
ok.equal(coachMode(),'Recovery')
state.workouts=[log('Hard')]
ok.equal(pgCategory(buildWeek(params).days[0]),'Mobility')
`)
console.log('Feedback, recovery, muscle targeting and rescheduling passed')
run('const foods='+source('scan').split('const foods=')[1].split('const sampleBarcodes')[0])
run('const norm='+source('explore').split('const norm=')[1].split('const termsMatch')[0])
run(`
const hub={foods:[]}
const local=localDescription('two boiled eggs, 0.25 kg jollof rice, mystery')
ok.equal(local.rows[0].portion,100)
ok.equal(local.rows[1].portion,250)
ok.equal(local.missing[0],'mystery')
hub.foods.push({name:'Jollof Rice (Party Style)',servingLabel:'1 cooking spoon (~150g)',grams:150,kcal100:160,p100:4,c100:28,f100:5})
const spoons=localDescription('two cooking spoons of jollof rice and half a boiled egg')
ok.deepEqual(spoons.rows.map(r=>r.portion),[300,25])
`)
console.log('Local multi-food estimates passed')
run('const sum='+source('app').split('const sum=')[1].split('const bar=')[0])
run('const inUnit=n=>n,val=String')
run(source('journal'))
run(source('regional'))
run(source('kitchen'))
run('const pgDose='+source('programmes').split('const pgDose=')[1].split('\n')[0])
run(source('guidance'))
run(`
const rows=[0,1,2].map(n=>({day:key(-n),mins:30,setLog:[
 {exercise:'Dumbbell row',reps:8,kg:10},{exercise:'Dumbbell row',reps:10,kg:9},
 {exercise:'Calf raise',reps:15},{exercise:'Warm-up walk',seconds:60}
]}))
const journalStats=jStats(rows)
ok.equal(journalStats.volume,510)
ok.equal(journalStats.mins,90)
ok.equal(journalStats.days,3)
ok.equal(journalStats.best.get('Dumbbell row').kg,10)
ok.equal(journalStats.counts.Calves,3)
ok.match(jPlateau(rows),/Dumbbell row/)
ok.equal(jPlateau(rows.slice(1)),'')
ok.equal(jRange(rows,key(-1)).length,2)
ok.equal(jIntent('how has my nutrition changed?'),'nutrition')
ok.equal(jIntent('what muscles have i neglected?'),'balance')
ok.equal(jIntent('rearrange missed workouts'),'schedule')
ok.equal(jIdea('meal idea with fish',false).id,3)
ok.equal(jIdea('breakfast',false).totals.valid,true)
state.workouts=rows
ok.deepEqual(Object.keys(jMonth(key().slice(0,7))),['month','sessions','minutes','days','sets','volume'])
`)
console.log('Journal records, activity, coaching and report fields passed')

run(`
state.workouts=[]
const ready={day:key(),sleep:2,energy:2,sore:2,stress:2,drive:2}
state.checkIn=ready
ok.equal(coachMode(),'Steady')
state.checkIn={...ready,energy:0}
ok.equal(coachMode(),'Light')
state.checkIn={...ready,sore:0}
ok.equal(coachMode(),'Recovery')
state.checkIn={...ready,energy:0,stress:0,sleep:0}
ok.equal(coachMode(),'Recovery')
state.checkIn.day=key(-1)
ok.equal(coachMode(),'Steady')
state.checkIn=ready
state.workouts=[{day:key(-1),setLog:[{effort:'Hard'}]}]
ok.equal(coachMode(),'Light')
const offlineDays=[0,0,1,3].map(programmeDay=>({entry:{programmeId:'a',programmeDay}}))
ok.equal(mobileCursor(0,'a',offlineDays),2)
ok.equal(mobileCursor(1,'a',offlineDays),2)
ok.equal(mobileCursor(0,'b',offlineDays),0)
ok.equal(mobileCursor(0,'a',[{remove:'deleted',entry:offlineDays[0].entry}]),0)
`)
console.log('Daily effort, previous training, check-in expiry and offline programme progress passed')

run(`
state.workouts=[]
state.meals=[]
state.checkIn=null
const newWeek=buildWeek({days:[weekDay(0),weekDay(2),weekDay(4)],focus:'Build strength',kit:'Gym',minutes:30,place:'Gym',level:'Intermediate'})
newWeek.days[1].completed=crypto.randomUUID()
const snapshot=JSON.stringify(newWeek)
const swapped=weekProposal(newWeek,'Bodyweight')
ok.equal(snapshot,JSON.stringify(newWeek))
ok.equal(swapped.changes.length,2)
ok.equal(JSON.stringify(swapped.week.days[1]),JSON.stringify(newWeek.days[1]))
ok(swapped.week.days.filter(d=>!d.completed).every(d=>d.moves.every(m=>pgMove(m.name).kit==='Bodyweight')))
ok.equal(weekProposal(swapped.week).changes.length,0)
state.checkIn={...ready,day:key(),sore:0}
const recoveryWeek=weekProposal(newWeek)
ok.equal(pgCategory(recoveryWeek.week.days[0]),'Mobility')
ok.equal(recoveryWeek.week.days[0].date,key())
ok.equal(recoveryWeek.changes.length,1)
state.checkIn=null
state.workouts=[log('Easy',1),log('Easy',3)]
const targeted={...newWeek,days:[{date:key(1),title:'Basics',mins:12,moves:[{...move(),rest:60}]}]}
ok.equal(weekProposal(targeted).week.days[0].moves[0].amount,11)
ok.equal(weekProposal(weekProposal(targeted).week).changes.length,0)
targeted.days[0].date=key(-1)
ok.equal(weekProposal(targeted,'Chair').changes.length,0)
ok.equal(Object.keys(regionalFoods).length,27)
for(const id of Object.keys(regionalFoods))ok(plateCalc(plateFood(id)).valid)
const dish=localDescription('200 g acha and two eggs')
ok.equal(dish.missing.length,0)
ok.equal(dish.rows[1].portion,100)
ok.equal(plateSum(dish.rows).kcal,433)
ok.equal(batchTotals(dish.rows,4).kcal,108)
ok.equal(plateSum([batchRow({name:'Meal',rows:dish.rows,yield:4},4)]).kcal,433)
ok.equal(plateSum([batchRow({name:'Meal',rows:dish.rows,yield:4},1)]).kcal,108)
ok.equal(plateSum([batchRow({name:'Meal',rows:dish.rows,yield:4},0)]).valid,false)
ok.equal(kitchenRank([650,35,65,25]).length,12)
ok.equal(jIdea('meal idea with fonio',false).id,5)
ok.equal(jIdea('meal idea with kenkey',false).id,6)
state.meals=[{name:'Egg',day:key(-3)},{name:'Egg',day:key()},{name:'Fonio',day:key()}]
ok.equal(recentPlates()[0].i,1)
ok.equal(recentPlates()[0].count,2)
`)
console.log('Plan previews, completed days, recovery, regional meals, servings and recent meals passed')

run(source('studio11'))
run(`
const members=()=>[{id:'friend'},{id:'muted'},{id:'pending'}]
const creatorPage=id=>({verified:id!=='pending'})
const linked=(type,id)=>type==='mute'&&id==='muted'
const creatorInfo=()=>({clips:['muted','friend','pending','excluded'].map(owner=>({owner,id:owner,exercise:'Wall push-up'}))})
const filmPath=i=>String(i)
const currentClips=showList().filter(x=>x.owner)
ok.equal(currentClips.length,1)
ok.equal(currentClips[0].owner,'friend')
ok.equal(showAffinity({id:'friend'}),0)
state.savedClips=['cfriend']
ok.equal(showAffinity({id:'friend'}),12)
`)
console.log('Visible creator clips and saved clip preferences passed')
