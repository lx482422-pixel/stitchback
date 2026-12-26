// Use the same whole-millimetre cut length on the workbench, order form and CSV.
export const cutMm = run => Math.ceil(run.totalMm - 1e-9)
export function cutList(p,route) {
  const groups=new Map()
  const byThread=p.threads.map(()=>({pieces:0,mm:0}))
  let mm=0
  for(const [index,run] of route.runs.entries()){
    const len=cutMm(run)
    const key=run.c+'-'+len
    if(!groups.has(key))groups.set(key,{c:run.c,len,count:0,first:index+1})
    groups.get(key).count++
    byThread[run.c].pieces++
    byThread[run.c].mm+=len
    mm+=len
  }
  const rows=[...groups.values()].sort((a,b)=>a.c-b.c||b.len-a.len)
  const pages=Math.ceil(rows.length/20)
  return {byThread,rows,mm,pieces:route.runs.length,pages,perPage:Math.ceil(rows.length/(pages||1))}
}
