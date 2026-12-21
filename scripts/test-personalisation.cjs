// Run with node scripts/test-personalisation.cjs. No server or npm dependencies required.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict')
const ui=path.resolve(__dirname,'../chatgpt-ui')
const source=file=>fs.readFileSync(path.join(ui,file+'.js'),'utf8')
const ctx=vm.createContext({modal:{addEventListener(){}},document:{addEventListener(){}},setInterval(){},state:{workouts:[]},prefs:()=>({unit:'kg'}),save(){},mlbs:2.2046226218})
const run=js=>vm.runInContext(js,ctx)
run(source('app').split('const plans=')[1].split('const fallbackGyms')[0].replace(/^\[/,'const plans=['))
run('const movementTags='+source('explore').split('const movementTags=')[1].split('const planEquipment')[0])
run(source('studio'))
ctx.crypto=require('node:crypto')
run('const date='+source('app').split('const date=')[1].split('const pretty=')[0])
run('const focuses='+source('finish').split('const focuses=')[1].split('const choices=')[0])
run('const pgMove='+source('programmes').split('const pgMove=')[1].split('const pgDose=')[0])
run('const pgDefaultMove='+source('programmes').split('const pgDefaultMove=')[1].split('\n')[0])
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
