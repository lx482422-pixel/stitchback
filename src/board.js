import { geometry, renderFabric, flatPreview } from './fabric.js'
import { threadLines } from './routing.js'
import { vectors, keyOf } from './patterns.js'
import { inkOn, lineLength } from './project.js'
import { amend, clamp, closest, eraseSweep, samePoint, snapped, straight } from './edit.js'

const $=s=>document.querySelector(s)
const stroke=(x,y,u,v,colour,w,dash='')=>`<line x1="${x}" y1="${y}" x2="${u}" y2="${v}" stroke="${colour}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${dash||'none'}"/>`
const dot=(x,y,r,fill,edge='none',w=0)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${edge}" stroke-width="${w}"/>`
const edgeLine=(edge,colour,w)=>{
  const {x,y,d}=edge,[dx,dy]=vectors[d]
  return stroke(x,y,x+dx,y+dy,colour,w)
}
const freshZoom=()=>({z:1,dx:0,dy:0})

export class Board {
  stage=$('#stage')
  piece=$('#piece')
  zoom=freshZoom()
  anchor=null
  cursor=[0,0]
  painting=null
  keyboard=false
  touches=new Map()
  gesture=null

  constructor(actions) {
    this.actions=actions
    const events={pointerdown:'down', pointermove:'move',pointerup:'up',pointercancel:'interrupted',lostpointercapture:'interrupted',keydown:'key'}
    for(const [name,method] of Object.entries(events)) this.stage.addEventListener(name,e=>this[method](e))
    this.stage.addEventListener('pointerleave',()=>{if(!this.painting&&!this.keyboard)this.preview()})
    this.stage.addEventListener('blur',()=>{this.keyboard=false;this.preview()})
    this.stage.addEventListener('wheel',e=>{
      if(e.ctrlKey||this.painting||!e.deltaY) return
      e.preventDefault()
      this.changeZoom(e.deltaY<0?1.16:1/1.16,e)
    },{passive:false})
    new ResizeObserver(()=>{if(this.p)this.layout(true)}).observe(this.stage)
  }

  show(p,route,time,ui,{fit=false}={}) {
    const back=ui.face==='back'
    if (this.ui?.tool!==ui.tool || this.ui?.face!==ui.face || this.ui?.tab!==ui.tab || this.p?.edges!==p.edges) this.cancel()
    if (fit) this.zoom=freshZoom()
    else if(this.ui&&this.ui.face!==ui.face) this.zoom.dx*=-1
    this.p=p;this.route=route;this.time=time;this.ui={...ui}
    this.tool=ui.tab==='design'&&!back?ui.tool:'hand'
    this.stage.dataset.tool=this.tool
    this.g=geometry(p)
    this.cursor=this.round(this.cursor)
    const {width,height,pad}=this.g
    $('#overlay').setAttribute('viewBox',[-pad,-pad,width,height].join(' '))
    this.lines=threadLines(p,route,back)
    this.ink=inkOn(p.cloth)
    this.stage.setAttribute('aria-label',`${p.name}，${p.cols} 乘 ${p.rows} 格，${back?'背面已左右翻转':'正面'}，${this.lines.length} 段。问号查看快捷键`)
    this.layout()
    if(ui.tab==='guide')this.locate()
    if(ui.pick)this.frameSpan(ui.pick.x,ui.pick.y,ui.pick.x2,ui.pick.y2)
    this.paint()
    this.indicators()
    this.preview()
  }

  paint() {
    const {p,lines}=this
    const canvas=$('#fabric'), fallback=$('#fallback')
    const resolution=Math.min(2400,Math.max(900,Math.ceil(Math.max(this.w,this.h)*Math.max(2,devicePixelRatio))))
    const last=this.drawn,face=this.ui.face
    if(last && last.resolution===resolution && last.face===face && last.p.edges===p.edges &&
       last.p.cloth===p.cloth && last.p.threads===p.threads && last.p.cols===p.cols && last.p.rows===p.rows &&
       last.p.pitch===p.pitch && (!this.ui || face==='front'||last.route===this.route)) return
    this.drawn={p,face,route:this.route,resolution}
    const ok=renderFabric(canvas,p,lines,{size:resolution})
    canvas.hidden=!ok;fallback.hidden=ok
    if(!ok) fallback.innerHTML=flatPreview(p,lines)
  }

  layout(refresh=false) {
    const {width,height,pad}=this.g, vw=this.stage.clientWidth,vh=this.stage.clientHeight
    const small=window.innerWidth<=820, W=small?68:112, H=small?44:76
    const {z}=this.zoom
    this.stage.style.overflow=z>1?'clip':'visible'
    this.unit=Math.max(1,Math.min((vw-W)/width,(vh-H)/height))*z
    this.w=this.unit*width;this.h=this.unit*height
    const limX=Math.max(0,(this.w-vw+W)/2), limY=Math.max(0,(this.h-vh+H)/2)
    const dx=this.zoom.dx=clamp(this.zoom.dx,-limX,limX)
    const dy=this.zoom.dy=clamp(this.zoom.dy,-limY,limY)
    Object.assign(this.piece.style,{width:this.w+'px',height:this.h+'px',left:((vw-this.w)/2+dx)+'px',top:((vh-this.h)/2+dy+(small?7:10))+'px'})
    const edge=pad*this.unit
    const len=$('.length'), ht=$('.height')
    Object.assign(len.style,{left:edge+'px',right:edge+'px'})
    ht.style.width=(this.h-edge*2)+'px'
    len.hidden=z>1 || this.w-edge*2<80
    ht.hidden=z>1 || this.h-edge*2<74
    len.firstElementChild.textContent=this.p.cols*this.p.pitch+' mm'
    ht.firstElementChild.textContent=this.p.rows*this.p.pitch+' mm'
    $('#zoom').textContent=Math.round(z*100)+'%'
    $('#zoom').setAttribute('aria-label',$('#zoom').textContent+'，恢复适应大小')
    $('[data-do="in"]').disabled=z>=6
    $('[data-do="out"]').disabled=z<=.5
    if(refresh){this.paint();this.indicators()}
  }

  changeZoom(k,e) {
    const q=this.zoom, old=q.z, z=clamp(q.z*k,.5,6)
    const rect=this.stage.getBoundingClientRect()
    const x=e?e.clientX-rect.left-rect.width/2:0,y=e?e.clientY-rect.top-rect.height/2:0
    this.zoom=k?{z,dx:x+(q.dx-x)*z/old,dy:y+(q.dy-y)*z/old}:freshZoom()
    this.layout(true)
  }

  center(x,y,force=false) {
    const offsetX=(this.p.cols/2-x)*this.unit, offsetY=(this.p.rows/2-y)*this.unit
    const screenX=this.zoom.dx-offsetX,screenY=this.zoom.dy-offsetY
    if(force||Math.abs(screenX)>this.stage.clientWidth/2-32||Math.abs(screenY)>this.stage.clientHeight/2-32){
      this.zoom.dx=offsetX;this.zoom.dy=offsetY
      this.layout()
    }
  }
  locate(force=false) {
    const s=this.time.steps[this.ui.peek??this.p.done]
    if(!s)return
    const back=this.ui.face==='back'
    const endX=back?(s.prev?.x2??s.x):s.x2, endY=back?(s.prev?.y2??s.y):s.y2
    this.frameSpan(back?this.p.cols-s.x:s.x,s.y,back?this.p.cols-endX:endX,endY,force)
  }
  frameSpan(startX,startY,endX,endY,force=false) {
    const spanX=Math.abs(startX-endX), spanY=Math.abs(startY-endY)
    const unitMax=Math.min((this.stage.clientWidth-50)/Math.max(1,spanX),
      (this.stage.clientHeight-50)/Math.max(1,spanY))
    const size=Math.min(unitMax,force?Math.max(36,this.unit):this.unit)
    if (Math.abs(size-this.unit)>.01 && size>0) {
      const old=this.zoom.z
      this.zoom.z=clamp(old*size/this.unit,.5,6)
      if(this.zoom.z!==old){this.layout();this.paint()}
    }
    const x=(startX+endX)/2, y=(startY+endY)/2
    const pastEdge=Math.abs(this.zoom.dx+(x-this.p.cols/2)*this.unit)+spanX*this.unit/2>this.stage.clientWidth/2-18
      ||Math.abs(this.zoom.dy+(y-this.p.rows/2)*this.unit)+spanY*this.unit/2>this.stage.clientHeight/2-22
    this.center(x,y,force||pastEdge)
  }

  indicators() {
    const {p,ui,unit,ink}=this
    let markup=''
    const guide=ui.tab==='guide', back=ui.face==='back'
    const grid=ui.grid||this.tool==='pen'||guide
    if(grid){
      const radius=Math.max(.046,1.2/unit)
      markup=`<defs><pattern id="pointFill" width="1" height="1" x="-.5" y="-.5" patternUnits="userSpaceOnUse">`+
        dot(.5,.5,radius,ink)+`</pattern></defs><rect x="-.5" y="-.5" width="${p.cols+1}" height="${p.rows+1}" fill="url(#pointFill)" opacity="${guide ? .4 : .59}"/>`
      if(this.g.pad*unit>14 && unit>6){
        const font=Math.min(12/unit,this.g.pad*.54)
        markup+=`<g font-family="Segoe UI, sans-serif" font-size="${font}" text-anchor="middle" fill="${ink}" opacity=".85">`
        for(let n=0;n<=Math.max(p.rows,p.cols);n++){
          if(n && (n+1)%5)continue
          if(n<=p.cols) markup+=`<text x="${back?p.cols-n:n}" y="${-.56*this.g.pad+font*.33}">${n+1}</text>`
          if(n<=p.rows) markup+=`<text x="${back?p.cols+.56*this.g.pad:-.56*this.g.pad}" y="${n+font*.33}">${n+1}</text>`
        }
        markup+='</g>'
      }
    }
    const selected=ui.peek??p.done
    if(guide && selected<this.time.steps.length) {
      const {pad,width,height}=this.g
      markup=`<rect x="${-pad}" y="${-pad}" width="${width}" height="${height}" fill="${p.cloth}" opacity=".72"/>`+markup
    }
    $('#grid').innerHTML=markup
    markup=''
    if(guide && selected<this.time.steps.length) {
      const cur=this.time.steps[selected]
      const run=this.route.runs[cur.index]
      const flip=x=>back?p.cols-x:x
      for(const [i,s] of run.stitches.entries()){
        const prev=run.stitches[i-1]
        if(back&&!prev) continue
        const x=back?prev.x2:s.x, y=back?prev.y2:s.y, u=back?s.x:s.x2, v=back?s.y:s.y2
        markup+=stroke(flip(x),y,flip(u),v,p.threads[cur.c],.17,i>cur.i?'.16 .16':'')
      }
      const {x,y,x2,y2,prev}=cur
      const focus=(x,y,u,v)=>{
        const r=clamp(5/unit,.17,.35)
        return stroke(flip(x),y,flip(u),v,'#111e31',r*1.6)+stroke(flip(x),y,flip(u),v,'#ffb333',r*.9)+
          dot(flip(u),v,r,'#182938','#fff',.065)+dot(flip(x),y,r,'#ff682d','#fff',.07)
      }
      if(back&&!prev) markup+=dot(flip(x),y,.24,'#ff682d','#fff',.07)
      else markup+=back?focus(x,y,prev.x2,prev.y2):focus(x,y,x2,y2)
    } else if(ui.pick && back) {
      const s=ui.pick
      const r=clamp(4/unit,.13,.32)
      const {pad,width,height}=this.g
      markup=`<rect x="${-pad}" y="${-pad}" width="${width}" height="${height}" fill="${p.cloth}" opacity=".44"/>`
      for(const cut of this.route.cuts){
        markup+=stroke(p.cols-cut.x,cut.y,p.cols-cut.x2,cut.y2,'#fa7255',.13,'.12 .28')
      }
      markup+=stroke(s.x,s.y,s.x2,s.y2,'#111a29',r*2.5)+
        stroke(s.x,s.y,s.x2,s.y2,s.cut?'#ff8464':'#ffbf46',r*1.65,s.cut?'.15 .33':'')+
        dot(s.x,s.y,r,'#18283f','#fff',.065)+dot(s.x2,s.y2,r,'#ff7736','#fff',.065)
    } else if(ui.ghost && !guide) {
      markup+='<g opacity=".5">'
      for(const s of threadLines(p,this.route,!back)){
        markup+=stroke(p.cols-s.x,s.y,p.cols-s.x2,s.y2,ink,.085,'.14 .16')
      }
      markup+='</g>'
    } else if(ui.highlight && back) {
      for(const s of this.lines){
        if(Math.abs(lineLength(s)*p.pitch-this.route.longest)>1e-7) continue
        markup+=stroke(s.x,s.y,s.x2,s.y2,'#172742',.36)+stroke(s.x,s.y,s.x2,s.y2,'#ffbb40',.24)
      }
    }
    $('#marks').innerHTML=markup
  }
  point(e){
    const box=this.piece.getBoundingClientRect()
    return [(e.clientX-box.left)/box.width*this.g.width-this.g.pad,(e.clientY-box.top)/box.height*this.g.height-this.g.pad]
  }
  round(a) {return [clamp(Math.round(a[0]),0,this.p.cols),clamp(Math.round(a[1]),0,this.p.rows)]}
  inside([x,y]){return x>=-.48&&y>=-.48&&x<=this.p.cols+.48&&y<=this.p.rows+.48}
  preview(point) {
    const {anchor,painting}=this
    let content=''
    if(this.tool==='pen'||this.tool==='erase'){
      const to=point?this.round(point):this.keyboard?this.cursor:null
      if(this.tool==='pen'){
        if(anchor && to){
          const projected=painting&&!painting.fixed?snapped(anchor,to):to
          const line=straight(anchor,projected,this.ui.colour)
          if(line)for(const edge of line)content+=edgeLine(edge,'#ff9d36',.23)
          else content+=dot(...to,.29,'#bd4427','#fff',.05)
        }
        if(anchor) content+=dot(...anchor,.21,'#ff7438','#fff',.07)
        if(to) content+=dot(...to,.18,'#162c46','#fff',.06)
      } else {
        const set=painting?.changes??new Map()
        if(painting&&point){
          const here=[clamp(point[0],-1,this.p.cols+1),clamp(point[1],-1,this.p.rows+1)]
          eraseSweep(this.p.edges,painting.last??here,here,set)
          painting.last=here
        }else if(point||to){
          const chosen=closest(this.p.edges,point||to)
          if(chosen)set.set(keyOf(chosen),chosen)
        }
        for(const edge of set.values())content+=edgeLine(edge,'#f04b30',.28)
        if(this.keyboard&&to)content+=dot(...to,.16,'#f04b30','#fff',.07)
      }
    }
    $('#preview').innerHTML=content
  }
  touchPair(){
    const [a,b]=this.touches.values()
    const rect=this.stage.getBoundingClientRect()
    return {
      x:(a.clientX+b.clientX-rect.width)/2-rect.left,
      y:(a.clientY+b.clientY-rect.height)/2-rect.top-(innerWidth<=820?7:10),
      distance:Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY))
    }
  }
  endTouch(e){
    if(!this.touches.delete(e.pointerId)||!this.gesture)return false
    // Suppress the remaining finger until every touch has ended.
    if(!this.touches.size){
      this.gesture=null
      this.layout(true)
      this.actions.hint()
    }else if(this.touches.size===2){
      this.gesture={...this.zoom,...this.touchPair()}
    }
    return true
  }
  interrupted(e){
    if(this.endTouch(e)||this.painting?.id===e.pointerId)this.cancel()
  }
  down(e){
    if(e.pointerType==='touch'){
      this.stage.setPointerCapture(e.pointerId)
      this.touches.set(e.pointerId,e)
      if(this.touches.size>=2){
        this.cancel()
        this.gesture={...this.zoom,...this.touchPair()}
        this.actions.hint('双指缩放或移动，松开后继续操作')
        return
      }
    }
    if(!e.isPrimary || e.button!==0 || this.painting) return
    const p=this.point(e)
    if(this.tool!=='hand'&&!this.inside(p)) {this.cancel();return}
    this.keyboard=false
    this.stage.setPointerCapture(e.pointerId)
    this.painting={id:e.pointerId,x:e.clientX,y:e.clientY,dx:this.zoom.dx,dy:this.zoom.dy,changes:new Map(),fixed:!!this.anchor}
    if(this.tool==='hand') this.stage.classList.add('pan')
    else if(this.tool==='pen'&&!this.anchor) this.anchor=this.round(p)
    this.preview(p)
  }
  move(e) {
    if(this.touches.has(e.pointerId))this.touches.set(e.pointerId,e)
    if(this.gesture){
      if(this.touches.size===2){
        const a=this.gesture,b=this.touchPair()
        const z=clamp(a.z*b.distance/a.distance,.5,6)
        this.zoom={z,dx:b.x+(a.dx-a.x)*z/a.z,dy:b.y+(a.dy-a.y)*z/a.z}
        this.layout()
      }
      return
    }
    if(!e.isPrimary)return
    const a=this.painting
    if(a&&a.id!==e.pointerId)return
    if(this.tool==='hand'){
      if(a){
        this.zoom.dx=a.dx+e.clientX-a.x;this.zoom.dy=a.dy+e.clientY-a.y
        this.layout()
      }
      return
    }
    const p=this.point(e)
    this.keyboard=false
    this.preview(a||this.inside(p)?p:null)
  }
  up(e) {
    if(this.endTouch(e))return
    const a=this.painting
    if(!a||a.id!==e.pointerId)return
    const point=this.point(e),to=this.round(point)
    this.stage.classList.remove('pan')
    if(this.tool==='erase')this.preview(point)
    this.painting=null
    if(this.tool==='hand'){
      if (this.ui.tab!=='guide' && this.ui.face==='back' && Math.hypot(e.clientX-a.x,e.clientY-a.y)<5) {
        this.actions.pick(point,clamp(7/this.unit,.22,.43))
      }
      return
    }
    this.cursor=to
    if(this.tool==='erase') {
      this.apply([...a.changes.values()],true)
    } else if(a.fixed&&samePoint(this.anchor,to)) this.cancel()
    else if(a.fixed || !samePoint(this.anchor,to)) this.lineTo(to,!a.fixed)
    else {
      const hit=closest(this.p.edges,point)
      if(hit&&Math.hypot(point[0]-to[0],point[1]-to[1])>.28) this.apply([{...hit,c:this.ui.colour}],false)
      else {this.preview(point);this.actions.hint('再选一个针孔落针，点回起点或按 Esc 取消')}
    }
  }
  lineTo(to,snap){
    const dest=snap?snapped(this.anchor,to):to
    const changes=straight(this.anchor,dest,this.ui.colour)
    if(!changes){this.actions.toast('请选择同一行、同一列或 45° 斜线上的针孔。'); return}
    this.apply(changes,false)
  }
  apply(changes,remove){
    this.cancel()
    const result=amend(this.p.edges,changes,remove)
    if(result!==this.p.edges)this.actions.edit(result)
    else if(remove||changes.length)this.actions.toast(remove?'这里没有可拆的针迹。':'这些针迹已是所选线色。')
  }
  cancel(){
    this.anchor=null;this.painting=null;this.stage.classList.remove('pan')
    $('#preview').innerHTML=''
    this.actions.hint()
  }
  key(e) {
    if(e.ctrlKey||e.altKey||e.metaKey)return
    const shift={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
    if(this.tool==='hand') {
      if(shift&&this.ui.tab!=='guide'&&!this.ui.pick){
        this.zoom.dx-=shift[0]*44;this.zoom.dy-=shift[1]*44
        this.layout();e.preventDefault()
      }
      return
    }
    this.keyboard=true
    if(e.key==='Escape')this.cancel()
    else if(shift) {
      this.cursor=this.round(this.cursor.map((v,i)=>v+shift[i]))
      this.center(...this.cursor)
    } else if(e.key==='Enter'||e.key===' '){
      if(this.tool==='erase'){
        const chosen=closest(this.p.edges,this.cursor)
        if(chosen)this.apply([chosen],true)
      }else if(!this.anchor)this.anchor=this.cursor
      else this.lineTo(this.cursor,false)
    } else return
    e.preventDefault();e.stopPropagation();this.preview()
    const [x,y]=this.cursor
    this.actions.hint(`第 ${x+1} 列 · 第 ${y+1} 行　${this.tool==='erase'?'回车拆线':this.anchor?'回车落针，Esc 取消':'方向键移动，回车起针'}`)
  }
}
