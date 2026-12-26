import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createProject,readProject,keepCuts,timeline } from '../src/project.js'
import { patterns,between } from '../src/patterns.js'
import { amend,straight } from '../src/edit.js'
import { plan,threadLines } from '../src/routing.js'
import { hitLink,inspectLinks } from '../src/inspect.js'
import { cutList,cutMm } from '../src/cuts.js'

const round=p=>readProject(JSON.stringify(p))
test('cut list accounts for every run once, rounds each cut up and balances page lengths',()=>{
  for(const [id] of patterns)for(const join of [true,false]){
    const p={...createProject(id,48,34),join,limit:35,pitch:4.5},route=plan(p)
    const cut=cutList(p,route)
    assert.equal(cut.rows.reduce((sum,g)=>sum+g.count,0),route.runs.length)
    assert.equal(cut.mm,route.runs.reduce((s,r)=>s+Math.ceil(r.totalMm-1e-9),0))
    assert.ok(cut.mm+1e-6>=route.totalMm)
    assert.ok(cut.mm<route.totalMm+route.runs.length)
    assert.ok(cut.perPage<=20)
    assert.equal(cut.pages,Math.ceil(cut.rows.length/cut.perPage))
    for(const row of cut.rows){
      assert.equal(row.first,1+route.runs.findIndex(r=>r.c===row.c&&cutMm(r)===row.len))
    }
  }
  const sample=createProject()
  const list=cutList(sample,plan(sample))
  assert.equal(list.rows.length,7);assert.equal(list.pieces,64);assert.equal(list.mm,10104)
  const many={...createProject(),runs:Array.from({length:21},(_,i)=>({c:i%3,totalMm:218+i}))}
  const two=cutList(many,many)
  assert.equal(two.pages,2);assert.equal(two.perPage,11)
})
test('the library survives open/save, including clipping and different palettes',()=>{
  for (const [id] of patterns)for(const [cols,rows] of [[25,17],[4,4],[48,48],[7,42]]){
    const p=createProject(id,cols,rows)
    assert.deepEqual(round(p),p)
    assert.ok(p.edges.length>0,id+' empty '+cols+'×'+rows)
    for(const join of [true,false]){
      const route=plan({...p,join})
      assert.equal(timeline(route).steps.length,p.edges.length)
      assert.equal(threadLines(p,route,true).length,route.count-route.runs.length)
      assert.equal(inspectLinks(p,route).length,route.count-route.runs.length)
    }
  }
})
test('one manual split leaves 39 equal-length candidates intact and persists',()=>{
  const p=createProject(), a=plan(p)
  const list=inspectLinks(p,a)
  const s=list[0]
  assert.equal(list.filter(l=>l.length===s.length).length,40)
  const other=round({...p,cuts:[s.id]})
  const b=plan(other)
  assert.equal(b.cuts.length,1)
  assert.equal(b.runs.length,a.runs.length+1)
  assert.deepEqual(threadLines(p,a),threadLines(other,b))
  assert.ok(Math.abs(a.totalMm+2*p.tail-s.length-b.totalMm)<1e-8)
  assert.equal(inspectLinks(other,b).filter(l=>!l.cut&&l.length===s.length).length,39)
  assert.equal(plan({...other,limit:6}).cuts.length,0)
  assert.equal(plan({...other,limit:8}).cuts[0].id,s.id)
  assert.equal(plan({...other,join:true}).cuts[0].id,s.id)
  const modified={...other,edges:[...other.edges].reverse()}
  assert.equal(plan(round(modified)).cuts[0].id,s.id)
})
test('opposite directions, split removal, overlays and total physical budget',()=>{
  const p={...createProject(null,8,8),edges:[...straight([1,1],[8,8],1),...straight([8,1],[1,8],2)]}
  assert.deepEqual(between([1,2],[2,1],2),{x:2,y:1,d:3,c:2})
  const spans=inspectLinks(p,plan(p))
  p.cuts=spans.map(s=>s.id)
  const result=plan(round(p))
  assert.equal(result.backMm,0)
  assert.equal(result.runs.length,p.edges.length)
  assert.equal(keepCuts(p.cuts,[]).length,0)
  assert.ok(keepCuts(p.cuts,amend(p.edges,[p.edges[0]],true)).length<p.cuts.length)
  assert.ok(keepCuts(p.cuts,amend(p.edges,[{...p.edges[0],c:0}],false)).length<p.cuts.length)
  assert.equal(straight([1,2],[3,6],0),null)
  const a={x:0,y:0,x2:1,y2:1,id:'x'}, b={x:0,y:1,x2:1,y2:0,id:'y'}
  assert.equal(hitLink([a,b],[.5,.5],.25).id,'x')
  assert.equal(hitLink([a,b],[.5,.5],.25,'x').id,'y')
  assert.equal(hitLink([a,b],[4,8],.25),null)
})
test('bad ranges, colours, geometric duplicates, excess progress and dangling cuts rejected',()=>{
  const p=createProject()
  for(const extra of [{version:9},{pitch:4.55},{cols:0},{cloth:'#ffff00;bad'},{threads:['#ffffff']},
    {done:p.edges.length+1},{edges:[p.edges[0],p.edges[0]]},{edges:[{x:0,y:0,d:3,c:0}]},
    {edges:[{x:1,y:1,d:1,c:4}]},{cuts:['44:1']},{cuts:[null]},{join:1},{tail:-1},{maxLength:1}])
    assert.throws(()=>round({...p,...extra}))
  const custom=round({...p,edges:p.edges.slice(1)})
  assert.equal(custom.motif,null)
  assert.deepEqual(round({...p,cuts:undefined}).cuts,[])
})
