import { drawPattern, pattern, paletteAt, fits, keyOf } from './patterns.js'
export const storageKey = 'stitchback.work.v1'
export const maxCuts=30000
export const ranges = {
  cols: [4,48,1], rows: [4,48,1], pitch: [2,8,.5],
  limit: [3,60,.5], maxLength: [300,1600,1], tail: [0,100,1]
}

export function createProject(id='hanabishi',cols=25,rows=17) {
  const tile=pattern(id)
  return {app:'stitchback',version:1,name:tile?tile[1]+'小巾':'未命名绣样',cols,rows,
    pitch:5,...paletteAt(tile?.[2]??0),motif:tile?id:null,edges:drawPattern(id,cols,rows),
    limit:18,join:false,maxLength:800,tail:40,done:0,cuts:[]}
}
export function practiceProject() {
  const edges=[1,2,3].flatMap(y=>[1,3,7,9].map(x=>({x,y,d:0,c:0})))
  return {...createProject(null,11,4),name:'十二针练习',edges}
}
export function resize(p,changes) {
  const next={...p,...changes}
  next.edges = p.motif ? drawPattern(p.motif,next.cols,next.rows) : p.edges.filter(e=>fits(next,e))
  return next
}
export function safeName(str) {
  return Array.from(str.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/gu,'').trim()).slice(0,24).join('')
}
export function validNumber(key,x) {
  const [min,max,step]=ranges[key]
  return Number.isFinite(x) && x>=min && x<=max && Number.isInteger((x-min)/step)
}
export const colourPattern = /^#[0-9a-f]{6}$/i

export function keepCuts(cuts,edges) {
  if(!cuts.length)return []
  const map=new Map(edges.map(e=>[keyOf(e),e]))
  return cuts.filter(id=>{
    if(typeof id!=='string'||!/^\d{1,5}:\d{1,5}$/.test(id))return false
    const [a,b]=id.split(':').map(Number)
    const x=map.get(a),y=map.get(b)
    return a<b && id===a+':'+b && x && y && x.d===y.d && x.c===y.c
  })
}

// Read only documented fields into a new object. File contents never supply markup.
export function readProject(text) {
  const invalid=msg=>{throw Error(msg)}
  if(typeof text!=='string'||text.length>1000000) invalid('工程文件过大，请选择里针导出的 JSON 文件。')
  let src
  try { src=JSON.parse(text) } catch { invalid('文件不是完整的 JSON，请重新选择工程文件。') }
  if(src?.app!=='stitchback' || src.version!==1) invalid('无法识别该工程版本。请使用里针 1 的工程文件。')
  if(typeof src.name!=='string' || !safeName(src.name)) invalid('缺少有效的作品名。')
  const p={app:'stitchback',version:1,name:safeName(src.name)}
  for(const key of Object.keys(ranges)) {
    if(!validNumber(key,src[key])) invalid('尺寸或走线设置超出支持范围。')
    p[key]=src[key]
  }
  if(typeof src.join!=='boolean') invalid('无法识别走线选择。')
  p.join=src.join
  if(!Array.isArray(src.threads)||src.threads.length!==3||
      ![src.cloth,...src.threads].every(c=>typeof c==='string'&&colourPattern.test(c))) invalid('布色或线色无效。')
  p.threads=src.threads; p.cloth=src.cloth
  if(!Array.isArray(src.edges)||src.edges.length>9312) invalid('针迹列表缺失或过长。')
  const map=new Map()
  for(const e of src.edges) {
    if(!e || ![e.x,e.y,e.d,e.c].every(Number.isInteger)||e.c<0||e.c>2||e.d<0||e.d>3||!fits(p,e)) {
      invalid('有针迹超出网格或方向、线号无效。')
    }
    const k=keyOf(e)
    if(map.has(k)) invalid('文件中有重复针迹。')
    map.set(k,{x:e.x,y:e.y,d:e.d,c:e.c})
  }
  p.edges=[...map.values()]
  const cuts=src.cuts===undefined?[]:src.cuts
  if(!Array.isArray(cuts)||cuts.length>maxCuts||new Set(cuts).size!==cuts.length)invalid('手动分线标记无效。')
  p.cuts=keepCuts(cuts,p.edges)
  if(p.cuts.length!==cuts.length)invalid('有手动分线标记找不到对应的两针。')
  if(!Number.isInteger(src.done)||src.done<0||src.done>p.edges.length) invalid('跟绣位置无效。')
  p.done=src.done
  p.motif=null
  if(pattern(src.motif)) {
    const ref=drawPattern(src.motif,p.cols,p.rows)
    if(ref.length===map.size && ref.every(e=>map.get(keyOf(e))?.c===e.c)) p.motif=src.motif
  }
  return p
}

export function timeline(route) {
  const steps=[], starts=[]
  for(const [index,run] of route.runs.entries()){
    starts.push(steps.length)
    run.stitches.forEach((s,i)=>{
      const prev=i?run.stitches[i-1]:null
      steps.push({...s,c:run.c,index,i,prev})
    })
  }
  return {steps,starts}
}

export function fileStem(p) {
  return p.name.replace(/[<>:"/\\|?*]/g,'_').replace(/[ .]+$/,'').slice(0,48)||'绣样'
}
export const strMm=x=>String(Number(x.toFixed(1)))
export const strM=x=>(x/1000).toFixed(2)
export const amount=mm=>mm<1000?strMm(mm)+' mm':strM(mm)+' m'
export function lineLength(s) { return Math.hypot(s.x2-s.x,s.y2-s.y) }
export function inkOn(hex) {
  const [r,g,b]=hex.slice(1).match(/../g).map(n=>parseInt(n,16)/255).map(x=>x<.04045?x/12.92:((x+.055)/1.055)**2.4)
  return .2126*r+.7152*g+.0722*b>.179?'#162030':'#ffffff'
}
