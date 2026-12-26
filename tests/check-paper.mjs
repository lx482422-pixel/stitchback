// Read the emitted objects through the PDF cross-reference table. This check
// doesn't rely on the renderer to infer dimensions, ink order or seam coverage.
import assert from 'node:assert/strict'
import { inflateSync } from 'node:zlib'

function sheets(bytes) {
  const index=Number(bytes.subarray(-64).toString().match(/startxref\s+(\d+)/)[1])
  const trailer=bytes.subarray(index).toString().split('\n')
  assert.equal(trailer[0],'xref')
  const n=+trailer[1].split(' ')[1]
  const offsets=trailer.slice(2,n+2).map(line=>parseInt(line,10))
  const bodies=offsets.map((start,i)=>{
    if(!i)return ''
    const obj=bytes.subarray(start,offsets[i+1]||index)
    assert.ok(obj.toString('ascii',0,28).startsWith(i+' 0 obj\n'))
    const marker=obj.indexOf('\nstream\n')
    if(marker===-1)return obj.toString()
    const head=obj.subarray(0,marker).toString()
    const len=Number(head.match(/\/Length (\d+)/)[1])
    assert.ok(obj.toString('ascii',marker+8+len,marker+8+len+10).startsWith('\nendstream'))
    if(head.includes('/Subtype /Image'))return ''
    const raw=obj.subarray(marker+8,marker+8+len)
    return (head.includes('FlateDecode')?inflateSync(raw):raw).toString()
  })
  return bodies.filter(text=>text.includes('/Type /Page ')).map(row=>{
    const [,w,h]=row.match(/MediaBox \[0 0 ([.\d]+) ([.\d]+)\]/)
    const dims=[w,h].map(points=>Math.round(points*25.4/72))
    assert.deepEqual([...dims].sort(),[210,297])
    const txt=bodies[+row.match(/Contents (\d+) 0 R/)[1]]
    const affine=txt.split('\n',1)[0].split(' ')
    close(+affine[1],72/25.4);close(+affine[4],-72/25.4)
    close(+affine[6],+h)
    let rgb,width
    const marks=[]
    for(const line of txt.split('\n')){
      const tokens=line.split(' ')
      if(tokens[3]==='RG'){
        rgb='#'+tokens.slice(0,3).map(x=>Math.round(255*x).toString(16).padStart(2,'0')).join('')
        width=+tokens[4]
      }else if(tokens[2]==='m'&&tokens[5]==='l'){
        marks.push({rgb,width,x:+tokens[0],y:+tokens[1],x2:+tokens[3],y2:+tokens[4]})
      }
    }
    return {dims,marks}
  })
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<.0001,`${a} != ${b}`)
function expectedColours(p,route,back){
  const traces=[]
  for(const run of route.runs) {
    let prev
    for(const s of run.stitches){
      if(!back || prev){
        const [x,y,x2,y2]=back?[p.cols-prev.x2,prev.y2,p.cols-s.x,s.y]:[s.x,s.y,s.x2,s.y2]
        traces.push({rgb:p.threads[run.c].toLowerCase(),x,y,x2,y2})
      }
      prev=s
    }
  }
  return traces
}

export function verifyPDF(bytes,p,route,dotsOnly=false){
  const sheetsInFile=sheets(bytes)
  const {marks:summary}=sheetsInFile.pop()
  assert.ok(sheetsInFile.length>=1&&sheetsInFile.length<=6)
  const covered=new Set(), expected=new Set()
  const vec=[[1,0],[0,1],[1,1],[-1,1]]
  for(const {x,y,d} of p.edges)expected.add([x,y,x+vec[d][0],y+vec[d][1]].join(','))
  // Reconstruct each sheet's grid from its points, then use sheet joins to
  // measure the total number of physical grid intervals along each axis.
  let col=0,row=0,lastWidth=0,lastHeight=0
  const overlap=Math.ceil(4/p.pitch)*2
  for(const {marks,dims} of sheetsInFile){
    const ruler=marks.filter(m=>m.width===.2)
    assert.equal(ruler.length,52)
    close(ruler.at(-1).x-ruler[1].x,50)
    const grid=marks.filter(m=>[.59,.38,.43].includes(m.width))
    assert.ok(grid.length)
    const xs=[...new Set(grid.map(m=>m.x))].sort((a,b)=>a-b)
    const ys=[...new Set(grid.map(m=>m.y))].sort((a,b)=>a-b)
    assert.equal(grid.length,xs.length*ys.length)
    for(const a of [xs,ys])for(let i=1;i<a.length;i++)close(a[i]-a[i-1],p.pitch)
    if(lastWidth&&col+lastWidth===p.cols){row+=lastHeight-overlap;col=0}
    else if(lastWidth)col+=lastWidth-overlap
    lastWidth=xs.length-1;lastHeight=ys.length-1
    const lines=marks.filter(m=>m.width===.3)
    if(dotsOnly)assert.equal(lines.length,0)
    for(const m of lines){
      const xy=[m.x,m.y,m.x2,m.y2].map((v,i)=>Math.round((v-(i%2?ys[0]+.005:xs[0]))/p.pitch)+(i%2?row:col))
      covered.add(xy.join(','))
      assert.ok(expected.has(xy.join(',')))
    }
    assert.ok(marks.every(m=>m.x>6&&m.x<dims[0]-6&&m.y>6&&m.y<dims[1]-6))
  }
  assert.equal(col+lastWidth,p.cols)
  assert.equal(row+lastHeight,p.rows)
  if(!dotsOnly)assert.deepEqual(covered,expected)
  if(route.count && route.backMm){
    const expectedOrder=[...expectedColours(p,route,false),...expectedColours(p,route,true)]
    assert.deepEqual(summary.map(m=>m.rgb),expectedOrder.map(m=>m.rgb))
    // Compare the normalised geometry, not just the count of each colour.
    for(const [start,end] of [[0,route.count],[route.count,summary.length]]){
      const a=summary[start], b=expectedOrder[start]
      const scale=Math.hypot(a.x-a.x2,a.y-a.y2)/Math.hypot(b.x-b.x2,b.y-b.y2)
      for(let i=start;i<end;i++)for(const k of ['x','y','x2','y2']){
        const axis=k[0]
        assert.ok(Math.abs((summary[i][k]-a[axis])/scale-(expectedOrder[i][k]-b[axis]))<.002)
      }
    }
  }
  return sheetsInFile.length+1
}
export function verifySVG(text,p,route,reverse=false){
  const trim=Array.from(text.matchAll(/<line x1="(\d+)" y1="(\d+)" x2="(\d+)" y2="(\d+)" stroke="(#[0-9a-f]+)"/ig))
  const got=trim.map(([,x,y,x2,y2,rgb])=>({x:+x,y:+y,x2:+x2,y2:+y2,rgb:rgb.toLowerCase()}))
  assert.deepEqual(got,expectedColours(p,route,reverse))
}
