const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const ctx={navigator:{},document:{addEventListener(){}},window:{},state:{workouts:[]},
 key:i=>String(i),date:i=>new Date(2026,11,28+i)}
const source=name=>fs.readFileSync(__dirname+'/../chatgpt-ui/'+name+'.js','utf8')
const helpers=source('partners').split('const rpTime=')[1].split('const rpCheck')[0]
vm.runInNewContext('const rpTime='+helpers+source('rhythm'),ctx)
const now=new Date(2026,11,28,7,30)
const s={days:[1],training:'08:00',meal:'13:00',quiet:true,from:'21:00',to:'07:00'}
assert.equal(ctx.upcoming(s,now,{}).kind,'training')
assert.equal(ctx.upcoming(s,now,{training:true}).kind,'meal')
assert.equal(ctx.upcoming(s,now,{training:true,meal:true}).i,1)
assert.equal(ctx.upcoming({...s,meal:null},now,{training:true}).i,7)
assert.equal(ctx.upcoming({...s,meal:'21:00',training:'06:59'},now,{}),undefined)
assert.equal(ctx.upcoming({...s,meal:null,training:'07:00'},now,{}).i,7)
ctx.state.workouts=[{day:'0'},{day:'0'},{day:'-28'}]
assert.deepEqual([...ctx.familiarDays()],[])
ctx.state.workouts.push({day:'-7'})
assert.deepEqual([...ctx.familiarDays()],[1])
console.log('Reminder preview, completed activities, quiet hours and day suggestions passed')
