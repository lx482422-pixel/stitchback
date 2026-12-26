import { pairKey } from './routing.js'

// Inspection coordinates are in the user's mirrored, back-of-cloth view.
export function inspectLinks(p,route) {
  const spans=[]
  function add(id,x,y,x2,y2,c,run,step,cut) {
    const length=Math.hypot(x2-x,y2-y)*p.pitch
    spans.push({id,x:p.cols-x,y,x2:p.cols-x2,y2,c,run,step,cut,length})
  }
  const starts=[]
  let n=0
  for(const [run,{c,d,stitches:s}] of route.runs.entries()){
    starts.push(n)
    for(let i=1;i<s.length;i++){
      const a=s[i-1],b=s[i]
      add(pairKey(a,b,d),a.x2,a.y2,b.x,b.y,c,run,n+i,false)
    }
    n+=s.length
  }
  for(const a of route.cuts)add(a.id,a.x,a.y,a.x2,a.y2,a.c,a.at,starts[a.at],true)
  spans.sort((a,b)=>b.length-a.length || a.step-b.step)
  return spans
}

export function hitLink(spans,[x,y],radius,active=null) {
  const hits=[]
  let best=Infinity
  for(const span of spans){
    const u=span.x2-span.x,v=span.y2-span.y
    const t=Math.max(0,Math.min(1,((x-span.x)*u+(y-span.y)*v)/(u*u+v*v)))
    const dist=Math.hypot(span.x+t*u-x,span.y+t*v-y)
    if(dist<=radius) {
      hits.push({span,dist})
      best=Math.min(best,dist)
    }
  }
  const ties=hits.filter(h=>h.dist<=best+.045)
  if(!ties.length)return null
  const index=ties.findIndex(h=>h.span.id===active)
  return ties[(index+1)%ties.length].span
}
