import { between, keyOf, vectors } from './patterns.js'

export const clamp = (v,min,max) => Math.max(min,Math.min(max,v))
export const samePoint = (a,b) => a[0]===b[0]&&a[1]===b[1]

export function straight(a,b,c) {
  const x=b[0]-a[0], y=b[1]-a[1]
  if(x && y && Math.abs(x)!==Math.abs(y)) return null
  const u=Math.sign(x), v=Math.sign(y)
  const output=[]
  for(let i=0;i<Math.max(Math.abs(x),Math.abs(y));i+=2){
    output.push(between([a[0]+u*i,a[1]+v*i],[a[0]+u*(i+1),a[1]+v*(i+1)],c))
  }
  return output
}
export function snapped(a,b) {
  const x=b[0]-a[0], y=b[1]-a[1]
  if(Math.abs(x)>2*Math.abs(y))return [b[0],a[1]]
  if(Math.abs(y)>2*Math.abs(x))return [a[0],b[1]]
  const n=Math.min(Math.abs(x),Math.abs(y))
  return [a[0]+Math.sign(x)*n,a[1]+Math.sign(y)*n]
}
export function amend(edges,changes,remove) {
  const map=new Map(edges.map(e=>[keyOf(e),e]))
  let changed=false
  for(const edge of changes) {
    const id=keyOf(edge)
    if(remove) { if(map.delete(id)) changed=true }
    else if(map.get(id)?.c!==edge.c) {map.set(id,edge);changed=true}
  }
  return changed?[...map.values()]:edges
}

// Minimise distance to the ink rather than to the bounding box. At an
// intersection the pointer can disambiguate by moving toward an endpoint.
export function closest(edges,[mx,my]) {
  let best=.31, result=null
  for(const e of edges){
    const [dx,dy]=vectors[e.d]
    const x=mx-e.x, y=my-e.y
    if(Math.abs(x) > 1.32 || Math.abs(y) > 1.32) continue
    const t=clamp((dx*x+dy*y)/(dx*dx+dy*dy),0,1)
    const distance=Math.hypot(x-t*dx,y-t*dy)+.03*Math.abs(.5-t)
    if(distance<=best) {best=distance;result=e}
  }
  return result
}

// A quick stroke can travel across many cells between pointer events.
// Sample the swept path, but let the caller commit it as a single undo step.
export function eraseSweep(edges,from,to,changes) {
  const dx=to[0]-from[0], dy=to[1]-from[1]
  const n=Math.max(1,Math.ceil(Math.hypot(dx,dy)*5))
  for(let i=1;i<=n;i++){
    const e=closest(edges,[from[0]+dx*i/n,from[1]+dy*i/n])
    if(e)changes.set(keyOf(e),e)
  }
}
