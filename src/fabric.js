// A swatch has a small visual margin. The print area is exactly cols × rows.
export const border = p => Math.min(2, Math.max(0.75, Math.min(p.cols,p.rows) * .12))
export function geometry(p, pad = border(p)) {
  return {pad, width:p.cols+2*pad, height:p.rows+2*pad}
}
function random(seed) {
  return () => {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5
    return (seed>>>0) / 4294967296
  }
}
function rgb(hex) {
  return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16))
}
function tone(base,scale,glow=0) {
  return 'rgb('+base.map(c=>Math.max(0,Math.min(255, Math.round(c*scale+glow)))).join(',')+')'
}
const fabrics = new Map()
function fabricTile(colour) {
  if (fabrics.has(colour)) return fabrics.get(colour)
  const tile=document.createElement('canvas')
  const n=480
  tile.width=tile.height=n
  const ctx=tile.getContext('2d'), rnd=random(43281)
  const data=ctx.createImageData(n,n), base=rgb(colour)
  const variation=Array.from({length:160},()=>rnd()-.5)
  const pi=2*Math.PI/n
  const warp=Array.from({length:n},(_,i)=>.24*Math.sin(pi*i*3)+.11*Math.sin(pi*i*11))
  const bias=Array.from({length:n},()=>rnd()-.5)
  // Plain weave at thread crossings. Long wisps follow the warp or the weft.
  for (let y=0; y<n; y++) {
    for (let x=0; x<n; x++) {
      const a=(x+warp[y]+.16*rnd()+6)/6, b=(y+warp[x]+.16*rnd()+6)/6
      const i=Math.floor(a), j=Math.floor(b), u=a-i, v=b-j
      const isUp=(i+j)%2
      const s=isUp?u:v, t=isUp?v:u
      const fibre = isUp ? variation[i-1] : variation[j+79]
      const rib=Math.pow(Math.max(0,Math.sin(s*Math.PI)),.52)
      const height=rib*(.78+.22*Math.sin(t*Math.PI))
      const noise=(height-.61)*.57+.1*(rnd()-.5)+.12*fibre+.078*bias[isUp?x:y]+.08*(.5-s)
      const pos=(y*n+x)*4
      const light=(rnd()-.5)*11+noise*28
      for(let k=0;k<3;k++) data.data[pos+k]=base[k]*(1+noise)+light
      data.data[pos+3]=255
    }
  }
  ctx.putImageData(data,0,0)
  if(fabrics.size>=9) fabrics.delete(fabrics.keys().next().value)
  fabrics.set(colour,tile)
  return tile
}

function makeCloth(w,h,unit,colour,mini) {
  const layer=document.createElement('canvas')
  layer.width=w; layer.height=h
  const ctx=layer.getContext('2d'), rnd=random(751)
  const base=rgb(colour), seam=mini?0:Math.max(2,Math.min(11,unit*.16))
  const tile=fabricTile(colour)
  const weave=ctx.createPattern(tile,'repeat')
  const k=mini ? .47 : Math.min(2, Math.max(.5,unit/42))
  weave.setTransform(new DOMMatrix().scale(k))
  ctx.fillStyle=weave
  ctx.fillRect(seam,seam,w-2*seam,h-2*seam)
  const soft=ctx.createLinearGradient(0,0,w*.7,h)
  soft.addColorStop(0,'rgba(255,248,225,.065)')
  soft.addColorStop(.45,'rgba(238,248,255,.005)')
  soft.addColorStop(1,'rgba(4,13,33,.14)')
  ctx.fillStyle=soft
  ctx.fillRect(seam,seam,w-2*seam,h-2*seam)
  if(mini) return layer
  // Faint irregularity in the dye. Seeded so that zooming never changes the design.
  for (let i=0;i<190;i++) {
    const dx=seam+rnd()*(w-2*seam), dy=seam+rnd()*(h-2*seam)
    const len=(.3+rnd()*4)*unit
    ctx.fillStyle=rnd()>.46?'rgba(255,243,223,.08)':'rgba(4,12,32,.10)'
    if(i%2) ctx.fillRect(dx,dy,Math.min(w-seam-dx,len),.8+rnd())
    else ctx.fillRect(dx,dy,.8+rnd(),Math.min(h-seam-dy,len))
  }
  for(let side=0;side<4;side++) {
    ctx.save()
    const length=side%2?h:w
    ctx.translate([0,w,w,0][side],[0,0,h,h][side])
    ctx.rotate(side*Math.PI/2)
    const edge=ctx.createLinearGradient(0,seam,0,seam+.53*unit)
    edge.addColorStop(0,'rgba(13,17,22,.35)')
    edge.addColorStop(.09,'rgba(246,243,224,.07)')
    edge.addColorStop(.36,'rgba(16,19,31,.08)')
    edge.addColorStop(1,'transparent')
    ctx.fillStyle=edge; ctx.fillRect(seam,seam,length-2*seam,.53*unit)
    for(let i=seam;i<length-seam;i+=Math.max(.6,seam*.18)){
      const lift=seam*(.11+Math.pow(rnd(),3)*.82)
      ctx.strokeStyle=tone(base,.7+.48*rnd(),rnd()*12)
      ctx.lineWidth=seam*(.08+.25*rnd())
      ctx.beginPath()
      ctx.moveTo(i,seam+seam*.3); ctx.lineTo(i+(rnd()-.45)*seam*.8,seam-lift);ctx.stroke()
    }
    ctx.restore()
  }
  return layer
}

// An individual cotton stitch, plied and slightly rounded. Cache identical
// lengths inside a render to avoid a gradient and many strokes per grid edge.
function makeThread(unit, length, colour, pitch, mini, vertical) {
  const width=unit*Math.min(.27,Math.max(.125,.85/pitch))*(mini?1.26:1)
  const thick=Math.max(mini?2.4:2.1,width)
  const m=Math.ceil(thick*1.55+1), n=Math.ceil(length+2*m)
  const canvas=document.createElement('canvas')
  canvas.width=n; canvas.height=m*2
  const ctx=canvas.getContext('2d')
  const base=rgb(colour)
  ctx.translate(m,m)
  ctx.lineCap='round'
  const q=Math.min(thick*.53,length*.15)
  const bend=Math.min(unit*.035,thick*.19)
  function path(offset=0) {
    ctx.beginPath();ctx.moveTo(q,offset)
    ctx.quadraticCurveTo(length*.52,offset-bend,length-q,offset)
  }
  for(const x of [0,length]){
    const pit=ctx.createRadialGradient(x,0,0,x,0,thick*.97)
    pit.addColorStop(0,'rgba(3,8,16,.76)')
    pit.addColorStop(.52,'rgba(2,10,22,.28)')
    pit.addColorStop(1,'rgba(3,8,16,0)')
    ctx.fillStyle=pit;ctx.fillRect(x-thick,-thick,thick*2,thick*2)
  }
  ctx.strokeStyle='rgba(0,6,17,.27)';ctx.lineWidth=thick*1.33
  path(thick*.21);ctx.stroke()
  const lift=vertical?-1:1, tint=ctx.createLinearGradient(0,-thick*.61*lift,0,thick*.45*lift)
  tint.addColorStop(0,tone(base,.7))
  tint.addColorStop(.18,tone(base,.97,5))
  tint.addColorStop(.4,tone(base,1.08,6))
  tint.addColorStop(.69,tone(base,.95))
  tint.addColorStop(1,tone(base,.67))
  ctx.strokeStyle=tint;ctx.lineWidth=thick
  path();ctx.stroke()
  if(!mini && thick>3) {
    ctx.lineWidth=Math.max(.55,thick*.085)
    for(let x=q;x<length-q;x+=thick*.48) {
      const lift=-2*bend*(x/length)*(1-x/length)
      ctx.strokeStyle='rgba(32,11,0,.18)'
      ctx.beginPath();ctx.moveTo(x-.23*thick,lift-.38*thick)
      ctx.quadraticCurveTo(x+.08*thick,lift-.04*thick,x+.22*thick,lift+.36*thick)
      ctx.stroke()
      ctx.strokeStyle='rgba(255,252,234,.36)'
      ctx.beginPath();ctx.moveTo(x-.12*thick,lift-.35*thick)
      ctx.lineTo(x+.15*thick,lift+.13*thick); ctx.stroke()
    }
  }
  return {canvas,m}
}

const surfaces=new WeakMap()
export function renderFabric(canvas,p,lines,{size=1400,mini=false,pad=border(p)}={}) {
  const ctx=canvas.getContext('2d')
  if(!ctx) return false
  const g=geometry(p,pad)
  const unit=size/Math.max(g.width,g.height)
  const w=Math.round(unit*g.width), h=Math.round(unit*g.height)
  const key=[w,h,p.cloth,mini,unit].join(':')
  if(canvas.width!==w||canvas.height!==h) {canvas.width=w;canvas.height=h}
  let surface=surfaces.get(canvas)
  if(!surface || key!==surface.key) {
    surface={key,layer:makeCloth(w,h,unit,p.cloth,mini)}
    surfaces.set(canvas,surface)
  }
  ctx.clearRect(0,0,w,h)
  ctx.drawImage(surface.layer,0,0)
  const threads=new Map()
  for (let {x,y,x2,y2,c} of lines) {
    if(y>y2 || (y===y2 && x>x2)) [x,y,x2,y2]=[x2,y2,x,y]
    const a=x2-x, b=y2-y, vertical=b>a
    const key=[a,b,c].join(':')
    if(!threads.has(key)) threads.set(key,makeThread(unit,Math.hypot(a,b)*unit,p.threads[c],p.pitch,mini,vertical))
    const {canvas:thread,m}=threads.get(key)
    ctx.save()
    ctx.translate((x+pad)*unit,(y+pad)*unit)
    ctx.rotate(Math.atan2(b,a))
    ctx.drawImage(thread,-m,-m)
    ctx.restore()
  }
  return true
}
export function flatPreview(p,lines, pad=border(p)) {
  const {width,height}=geometry(p,pad)
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+width+' '+height+'"><rect width="100%" height="100%" fill="'+p.cloth+'"/><g transform="translate('+pad+' '+pad+')" stroke-linecap="round" stroke-width=".17">'+
    lines.map(({x,y,x2,y2,c})=>'<line x1="'+x+'" y1="'+y+'" x2="'+x2+'" y2="'+y2+'" stroke="'+p.threads[c]+'"/>').join('')+'</g></svg>'
}
