// Run with node scripts/test-studio.cjs. No server or npm dependencies required.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict')
const ui=path.resolve(__dirname,'../chatgpt-ui')
const source=file=>fs.readFileSync(path.join(ui,file+'.js'),'utf8')
const ctx=vm.createContext({modal:{addEventListener(){}},document:{addEventListener(){}},setInterval(){},state:{workouts:[]},prefs:()=>({unit:'kg'}),save(){},mlbs:2.2046226218})
const run=js=>vm.runInContext(js,ctx)
run(source('app').split('const plans=')[1].split('const fallbackGyms')[0].replace(/^\[/,'const plans=['))
run('const movementTags='+source('explore').split('const movementTags=')[1].split('const planEquipment')[0])
run(source('studio'))
for(const name of run('plans.flatMap(p=>p[5])')){
 ctx.name=name
 assert(run('exercises.some(m=>m.name===name&&m.links.length)'),name)
 const file=run('techniques[name][0]')
 for(const suffix of ['.mp4','.jpg'])assert(fs.statSync(path.join(ui,'demos',file+suffix)).size>0,file)
}
for(const zone of run('zones')){
 ctx.zone=zone
 assert(run('focusZone=zone;exercises.some(zoneMatch)'),zone)
}
ctx.session={plan:0,done:[],unit:'kg'}
run('prepareSets(session)')
assert.equal(run('finishedSets(session).length'),0)
run('Object.assign(session.logs[0][0],{weight:12.5,amount:9,done:true})')
assert.equal(run('finishedSets(session).length'),1)
assert.equal(run('finishedSets(session)[0].kg'),12.5)
run('state.workouts=[{setLog:finishedSets(session)}]')
ctx.session={plan:0,solo:'Dumbbell row',done:[]}
run('prepareSets(session)')
assert.equal(ctx.session.logs.length,1)
assert.equal(ctx.session.logs[0][0].weight,12.5)
assert.equal(ctx.session.logs[0][0].amount,9)
assert.equal(run('finishedSets(session).length'),0)
run('session.unit="lb";Object.assign(session.logs[0][0],{weight:55,done:true})')
assert.equal(run('showWeight(finishedSets(session)[0].kg,"lb")'),55)
ctx.session={plan:2,done:[1]}
assert.equal(run('finishedSets(session)[0].seconds'),300)
assert.equal(run('finishedSets(session)[0].exercise'),'Easy jog')
assert.equal(run('finishedSets(session)[0].reps'),undefined)
console.log('Training catalogue, muscle groups, session history, units and timed sets passed')
