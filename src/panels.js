import { drawPattern,patterns,paletteAt } from './patterns.js'
import { renderFabric,flatPreview } from './fabric.js'
import { plan,threadLines } from './routing.js'
import { amount,strMm,ranges } from './project.js'
import { icon } from './icons.js'
import { cutMm } from './cuts.js'

export const $=s=>document.querySelector(s)
export const all=s=>[...document.querySelectorAll(s)]
export const press=(node,on)=>node.setAttribute('aria-pressed',String(!!on))
export const labelColour=i=>i===-1?'底布':(i+1)+' 号线'
export const indicator=c=>`<i class="dot" style="--c:${c}"></i>`
const colourButtons=[-1,0,1,2]
function numberField(id,label,bump=1) {
  const [min,max,step]=ranges[id]
  return `<div><label for="${id}">${label}</label><div class="number">
    <button class="ib" data-step="${id}" data-stepby="-${bump}" aria-label="减少${label}">${icon('minus',15)}</button>
    <input type="number" inputmode="numeric" min="${min}" max="${max}" step="${step}" id="${id}" data-setting="${id}" title="${min}–${max}">
    <button class="ib" data-step="${id}" data-stepby="${bump}" aria-label="增加${label}">${icon('add',15)}</button>
  </div></div>`
}
export function fillLibrary(el,list,p) {
  el.innerHTML=list.map(([id,name])=>`<button data-motif="${id}" aria-pressed="${p.motif===id}"><span class="sample"></span>${name}</button>`).join('')
  for(const slot of el.querySelectorAll('.sample')){
    const [id,,palette]=list.find(row=>row[0]===slot.parentElement.dataset.motif)
    const sample={cols:12,rows:8,edges:drawPattern(id,12,8),...paletteAt(palette),pitch:4.6}
    const canvas=document.createElement('canvas')
    canvas.setAttribute('aria-hidden','true')
    const lines=threadLines(sample,plan({...sample,limit:18,tail:40,maxLength:800}))
    if(renderFabric(canvas,sample,lines,{size:324,mini:true,pad:.7}))slot.append(canvas)
    else slot.innerHTML=flatPreview(sample,lines,.7)
  }
}
export function initPanels(p){
  $('#size-fields').innerHTML=numberField('cols','横向格数')+numberField('rows','纵向格数')
  $('#cut-fields').innerHTML=numberField('maxLength','每根上限',50)+numberField('tail','每端预留',5)
  $('#swatches').innerHTML=colourButtons.map(i=>`<button data-swatch="${i}" aria-label="修改${labelColour(i)}颜色"><span class="dye ${i<0?'cloth':''}"></span>${labelColour(i)}</button>`).join('')
  $('#pens').innerHTML=[0,1,2].map(i=>`<button data-colour="${i}" title="使用${labelColour(i)} (${i+1})" aria-label="使用${labelColour(i)}"></button>`).join('')
  fillLibrary($('#samples'),patterns.slice(0,6),p)
}
export function setRange(id,value,unit=' mm'){
  const el=$('#'+id)
  el.value=value
  el.style.setProperty('--value',100*(value-Number(el.min))/Math.max(1,Number(el.max)-Number(el.min))+'%')
  const out=$('[data-exact="'+id+'"]')
  if(out)out.value=value
  el.setAttribute('aria-valuetext',value+unit)
}

function controls(p,ui,route) {
  const editing=ui.tab==='design'&&ui.face==='front'
  $('.editing').hidden=!editing
  $('.following').hidden=ui.tab!=='guide'||!route.count
  $('#needle-now').hidden=ui.tab!=='guide'||!route.count
  $('.inspect').hidden=editing||ui.tab==='guide'||!!ui.pick
  $('.picking').hidden=!ui.pick
  $('[data-do=inspect]').disabled=!route.longest&&!route.cuts.length
  if(ui.pick){
    const sel=ui.pick
    $('#selected-link').innerHTML=indicator(p.threads[sel.c])+`${sel.c+1} 号 · ${strMm(sel.length)} mm`
    $('[data-do=split]').innerHTML=sel.cut?'恢复连接':icon('snip',16)+'在此分线'
    const one=route.count-route.runs.length+route.cuts.length<2
    $('[data-do=linkPrev]').disabled=one
    $('[data-do=linkNext]').disabled=one
  }
  const highlight=$('[data-do=highlight]')
  press(highlight,ui.highlight)
  highlight.disabled=!route.longest
  press($('[data-do=ghost]'),ui.ghost)
  $('#max-float').textContent=strMm(route.longest)+' mm'
  for(const btn of all('[data-tool]')) if(btn.nodeName==='BUTTON')press(btn,btn.dataset.tool===ui.tool)
  for(const btn of all('[data-face]')) press(btn,btn.dataset.face===ui.face)
  for(const btn of all('[data-tab]')) {
    const t=btn.dataset.tab
    press(btn,ui.tab===t)
    $('#'+t).hidden=ui.tab!==t
  }
  for(const btn of all('[data-colour]')){
    const c=+btn.dataset.colour
    btn.style.setProperty('--c',p.threads[c])
    press(btn,ui.colour===c)
  }
  const grid=$('[data-do=grid]')
  press(grid,ui.grid||ui.tool==='pen')
  grid.disabled=ui.tool==='pen'
  grid.title=grid.disabled?'下针时自动显示网格':'针孔网格 (G)'
  $('#title').textContent=p.name
  $('#name').title=p.name+' · 点击改名'
  $('#name').setAttribute('aria-label',p.name+'，修改作品名')
  document.title=p.name+' · 里针'
  const [total,unit]=amount(route.totalMm).split(' ')
  $('#summary').innerHTML=`<span><b>${route.count}</b> 针</span><i></i><span><b>${route.runs.length}</b> 根线</span><i></i><span title="估算用线，含两端预留">约 <b>${total}</b> ${unit}</span>`
  const btn=$('[data-do=forward]')
  const guide=ui.tab==='guide'
  btn.hidden=guide&&!route.count
  btn.innerHTML=ui.tab==='design'?'查看走线 '+icon('arrow'):!guide?
    (p.done===route.count&&p.done?'查看进度':p.done?'继续跟绣':'开始跟绣')+' '+icon('arrow'):
    ui.peek!=null?'从这针续绣 '+icon('arrow'):p.done===route.count?'导出成品 '+icon('export'):'这一根已绣完 '+icon('check')
  btn.disabled=!route.count
}

function updateDesign(p){
  $('#dimensions').textContent=p.cols*p.pitch+' × '+p.rows*p.pitch+' mm'
  const currentSet=all('#samples [data-motif]')
  if(p.motif&&!currentSet.some(b=>b.dataset.motif===p.motif)){
    const group=Math.floor(patterns.findIndex(([id])=>id===p.motif)/6)
    fillLibrary($('#samples'),patterns.slice(group*6,(group+1)*6),p)
  }
  for(const b of all('#samples [data-motif]'))press(b,p.motif===b.dataset.motif)
  for(const el of all('[data-swatch]')){
    const i=+el.dataset.swatch, colour=i<0?p.cloth:p.threads[i]
    el.style.setProperty('--c',colour)
    el.title=labelColour(i)+'  '+colour.toUpperCase()
  }
  const values=c=>c.slice(1).match(/../g).map(h=>parseInt(h,16))
  const base=values(p.cloth), close=p.threads.findIndex((c,i)=>p.edges.some(e=>e.c===i)&&Math.hypot(...values(c).map((v,k)=>v-base[k]))<62)
  const warn=$('#contrast')
  warn.hidden=close===-1
  warn.textContent=close!==-1?`${labelColour(close)}接近底布颜色，针迹可能看不清。`:''
}
function updateRoute(p,plans) {
  const [a,b]=plans, route=plans[+p.join]
  if(!$('#options').childElementCount){
    $('#options').innerHTML=['逐行独立','相邻折返'].map((title,i)=>`<button class="option" data-join="${i}">
      <span><b>${title}</b><small>${i?'同色邻行尽量连绣':'每条直线重新起线'}</small></span>
      <span class="result"></span></button>`).join('')
  }
  for(const el of all('[data-join]')){
    const i=+el.dataset.join, opt=plans[i]
    press(el,i===+p.join)
    el.lastElementChild.innerHTML=`<b>${opt.runs.length} 根</b><small>约 ${amount(opt.totalMm)}</small>`
  }
  const d=a.runs.length-b.runs.length, diff=b.totalMm-a.totalMm
  const length=amount(Math.abs(diff))
  $('#delta').innerHTML=d?`折返少起 <b>${d} 根</b>，含预留${Math.abs(diff)<.01?'用量相同':(diff>0?'多用':'少用')+'约 <b>'+length+'</b>'}。`:
    '当前条件下没有可合并的邻行。'
  $('#float-info').innerHTML=`最长 <b>${strMm(route.longest)} mm</b> · 超限自动分线。点背线可单独分线。`
  $('#manual').hidden=!p.cuts.length
  $('#manual span').textContent=`手动分线 ${route.cuts.length} 处生效（共 ${p.cuts.length} 处）`
  $('#back-count').textContent=(route.count-route.runs.length)+' 段背线'
  const used=p.threads.map((c,i)=>{
    const runs=route.runs.filter(r=>r.c===i)
    return `<div class="row"><span>${indicator(c)} ${labelColour(i)}</span><span class="muted">${runs.length} 根</span><b>${amount(runs.reduce((sum,r)=>sum+r.totalMm,0))}</b></div>`
  })
  $('#lengths').innerHTML=used.join('')
}
function updateGuide(p,route,time,ui){
  const peeking=ui.peek!=null, position=ui.peek??p.done
  const finished=position===route.count, cur=time.steps[position]
  const focused=document.activeElement
  const refocus=focused.id==='goRun'?'#goRun':focused.dataset.run?'[data-run="'+focused.dataset.run+'"]':null
  const percent=Math.floor(1000*p.done/(route.count||1))/10
  const now=$('#needle-now')
  now.hidden=finished
  if(!finished){
    const run=route.runs[cur.index]
    const mark=peeking?'预览':cur.i?'':'起线'
    const path=ui.face==='front'?`出 ${cur.x+1}列${cur.y+1}行 → 入 ${cur.x2+1}列${cur.y2+1}行`:
      `从右数 · 出 ${cur.x+1}列${cur.y+1}行`
    now.innerHTML=`<b>${mark} ${indicator(p.threads[cur.c])} ${cur.c+1} 号 ${cutMm(run)} mm</b><span>${path}</span>`
  }
  $('#status').innerHTML=`<div class="split"><span><b>${p.done}</b> / ${route.count} 针</span><span>${percent===0&&p.done?'&lt;0.1':percent}%</span></div>`
  $('#seek').max=Math.max(1,route.count)
  $('#seek').disabled=!route.count
  setRange('seek',Math.min(position+1,Math.max(1,route.count)),' 针')
  $('[data-do=restart]').disabled=p.done===0
  const next=$('[data-do=next]'),prev=$('[data-do=prev]'),ahead=$('[data-do=ahead]')
  next.disabled=finished
  next.innerHTML=peeking?icon('spin',16)+'回到进度':finished?icon('done')+'已绣完':icon('check')+'完成这一针'
  prev.disabled=position===0
  prev.setAttribute('aria-label',peeking?'上针，预览前一针':'上针，退回一针')
  ahead.hidden=!peeking
  ahead.disabled=position===route.count-1
  $('[data-do=locate]').disabled=finished
  if(finished) {
    $('#where').innerHTML=route.count?'<h2>最后一针完成了</h2><p>在背面收线，轻轻理平布面。可以切换到背面核对，或保存作品与进度。</p>':
      '<h2>还没有针迹</h2><p>请先在图样中选一款，或在空白布上画一行针。</p><button class="link" data-tab="design">回到图样</button>'
    $('#instructions').hidden=true
    return
  }
  const run=route.runs[cur.index]
  const qty=route.runs.length
  const select=qty>350?`<input class="text-input" id="goRun" type="number" value="${cur.index+1}" min="1" max="${qty}" aria-label="跳到指定根号">`:
    `<select id="goRun" aria-label="跳到指定根号">${route.runs.map((r,i)=>`<option value="${i+1}" ${i===cur.index?'selected':''}>第 ${i+1} 根 · ${labelColour(r.c)} · ${r.stitches.length} 针</option>`).join('')}</select>`
  $('#where').innerHTML=`<div class="split"><h2>${peeking?'<span class="viewing">预览 · </span>':''}第 ${cur.index+1} / ${qty} 根</h2><span class="muted">${cur.i+1} / ${run.stitches.length} 针</span></div>
    <div class="nav-run"><button class="ib" data-run="-1" aria-label="上一根" ${cur.index===0?'disabled':''}>${icon('left')}</button>
    ${select}<button class="ib" data-run="1" aria-label="下一根" ${cur.index===qty-1?'disabled':''}>${icon('right')}</button></div>
    <h3 class="row">${indicator(p.threads[cur.c])} ${labelColour(cur.c)}　约 ${cutMm(run)} mm</h3>
    <p>${cur.i===0?'另起一根。':'沿用手中这根线。'}长度含每端 ${p.tail} mm 预留。</p>`
  const back=ui.face==='back'
  $('#instructions').hidden=false
  const point=(x,y)=>`第 ${x+1} 列 · 第 ${y+1} 行`
  $('#instructions').innerHTML=`<h3>第 ${position+1} 针</h3>
    <div class="step"><span>出针</span><b>${point(cur.x,cur.y)}</b></div>
    <div class="step"><span>入针</span><b>${point(cur.x2,cur.y2)}</b></div>
    <p>按正面左上角第 1 列、第 1 行数孔。${back?'背面左右翻转，从右向左数列。':'橙点出针，深色点入针。'}</p>
    <p>${cur.prev?'先从上一针的落点在背面走 '+strMm(Math.hypot(cur.x-cur.prev.x2,cur.y-cur.prev.y2)*p.pitch)+' mm。':'这一针不接上一根的背线。'}${cur.i===run.stitches.length-1?'本针后收线。':''}</p>`
  if(refocus)$(refocus)?.focus({preventScroll:true})
}

export function showPanels(p,ui,plans,time) {
  const route=plans[+p.join]
  controls(p,ui,route)
  for(const input of all('[data-setting]')) {
    const id=input.id
    input.value=p[id]
    const [min,max]=ranges[id]
    input.previousElementSibling.disabled=p[id]<=min
    input.nextElementSibling.disabled=p[id]>=max
  }
  for(const id of ['pitch','limit'])setRange(id,p[id])
  if(ui.tab==='design')updateDesign(p)
  if(ui.tab==='route') updateRoute(p,plans)
  if(ui.tab==='guide')updateGuide(p,route,time,ui)
}
