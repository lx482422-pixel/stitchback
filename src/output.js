import { makePDF,makeCutPDF } from './paper.js'
import { cutMm } from './cuts.js'
import { renderFabric,flatPreview,geometry } from './fabric.js'
import { threadLines } from './routing.js'
import { fileStem,strMm } from './project.js'

export function download(blob,filename) {
  const a=document.createElement('a')
  const url=URL.createObjectURL(blob)
  a.href=url; a.download=filename
  document.body.append(a)
  a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(url),6000)
}
export const slug=p=>'里针-'+fileStem(p)
export function saveProject(p) {
  download(new Blob([JSON.stringify(p)],{type:'application/json'}),slug(p)+'.stitchback.json')
}

export function stitchCSV(p,route) {
  const rows=[['根号','线号','线色','本根裁线建议mm(含预留)','本根针序','总针序','状态','出针列','出针行','入针列','入针行','针前背线mm','正面长度mm','每端预留mm']]
  let index=0
  for (const [ri,r] of route.runs.entries()) {
    for (const [i,s] of r.stitches.entries()) {
      const prev=r.stitches[i-1]
      index++
      rows.push([ri+1,r.c+1,p.threads[r.c],cutMm(r),i+1,index,index<=p.done?'已完成':'待绣',
        s.x+1,s.y+1,s.x2+1,s.y2+1,
        prev?strMm(Math.hypot(s.x-prev.x2,s.y-prev.y2)*p.pitch):0,
        strMm(Math.hypot(s.x-s.x2,s.y-s.y2)*p.pitch),p.tail])
    }
  }
  return '\ufeff'+rows.map(row=>row.join(',')).join('\r\n')+'\r\n'
}

export async function exportWork(p,route,format,back) {
  let blob, title
  if (format==='transfer'||format==='dots') {
    const dotsOnly=format==='dots'
    blob=await makePDF(p,route,{dotsOnly})
    title=(dotsOnly?'针孔点阵':'针迹转印')+'-A4.pdf'
  } else if(format==='cuts'){
    blob=await makeCutPDF(p,route)
    title='裁线单-A4.pdf'
  } else if(format==='csv') {
    blob=new Blob([stitchCSV(p,route)],{type:'text/csv;charset=utf-8'})
    title='逐针清单.csv'
  } else {
    const lines=threadLines(p,route,back)
    const side=back?'背面':'正面'
    if(format==='png'){
      const c=document.createElement('canvas')
      if(!renderFabric(c,p,lines,{size:2600})) throw Error('当前浏览器无法绘制布纹，请使用 SVG。')
      blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'))
      if(!blob)throw Error('生成效果图失败，请尝试 SVG。')
      title=side+'-效果图.png'
    } else {
      const g=geometry(p)
      const svg=flatPreview(p,lines).replace('<svg ',`<svg width="${g.width*p.pitch}mm" height="${g.height*p.pitch}mm" `)
      blob=new Blob([svg],{type:'image/svg+xml;charset=utf-8'})
      title=side+'-矢量.svg'
    }
  }
  download(blob,slug(p)+'-'+title)
  return title
}
