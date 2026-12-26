import { initPanels,showPanels,setRange,$,all } from './panels.js'
import { Board } from './board.js'
import { patterns,pattern,drawPattern,paletteAt } from './patterns.js'
import { plan } from './routing.js'
import { createProject,practiceProject,readProject,storageKey,ranges,validNumber,timeline,resize,keepCuts,strMm,maxCuts } from './project.js'
import { inspectLinks,hitLink } from './inspect.js'
import { hydrateIcons,icon } from './icons.js'
import { clamp } from './edit.js'
import { saveProject,exportWork } from './output.js'
import * as modal from './modals.js'

const message=$('#toast')
let toastTimeout
function dismissToast(){
  clearTimeout(toastTimeout)
  message.hidden=true
}
document.addEventListener('pointerdown',dismissToast,true)
document.addEventListener('keydown',dismissToast,true)
function toast(text){
  clearTimeout(toastTimeout)
  message.textContent=text
  message.hidden=false
  toastTimeout=setTimeout(dismissToast,2700)
}
hydrateIcons(document)
let p=createProject(), stored=null, unavailable=false, invalidDraft=false, conflict=false
try{
  stored=localStorage.getItem(storageKey)
  if(stored) {
    try{p=readProject(stored)}catch{invalidDraft=true}
  }
}catch{unavailable=true}
const ui={tab:p.done?'guide':'design',face:'front',tool:'hand',grid:false,highlight:false,ghost:false,colour:0,peek:null}
let undo=[],redo=[],practice=null
let plans,cache,time,route,links

function savedStatus(){
  const el=$('#saved')
  if(practice){
    el.classList.remove('error')
    el.innerHTML=icon('info',15)+'练习不改原稿'
    el.title='退出或刷新可回到原稿。要保留练习，请使用保存。'
    $('#draft-alert').hidden=true
    return
  }
  const warn=unavailable||invalidDraft||conflict
  el.classList.toggle('error',warn)
  el.innerHTML=warn?icon('warn',15)+'请手动保存':icon('done',15)+'本机草稿'
  el.title=warn?'当前作品未写入本机草稿，请另存工程':'当前浏览器保留最近一份工程。点保存可下载文件。'
  $('#draft-alert').hidden=!conflict&&!unavailable&&!invalidDraft
  $('#draft-issue').textContent=conflict?'另一个窗口已更改草稿。此窗口暂停自动保存。':invalidDraft?'上次草稿无法读取，已保留原数据。当前作品请手动保存。':'此处无法自动保存。关闭窗口前请保存工程文件。'
  $('[data-do=reopen]').hidden=!conflict
  $('[data-do=recover]').hidden=!invalidDraft||conflict
}
function checkConflict(){
  try{if(localStorage.getItem(storageKey)!==stored) conflict=true}
  catch{unavailable=true}
  savedStatus()
}
window.addEventListener('storage',e=>{if(e.key===null||e.key===storageKey)checkConflict()})
function persist(){
  if(practice)return
  try{
    checkConflict()
    if(conflict||invalidDraft)return
    const text=JSON.stringify(p)
    localStorage.setItem(storageKey,text)
    stored=text
    unavailable=invalidDraft=false
  }catch{unavailable=true}
  savedStatus()
}
function hint(text) {
  const el=$('#hint')
  if(text) {el.textContent=text;return}
  if(ui.tab==='guide'){
    if(ui.peek!=null){el.textContent=`预览第 ${ui.peek+1} 针 · 已完成 ${p.done} 针，进度不变`;return}
    const s=time.steps[p.done]
    el.textContent=!s?(p.done?'已经绣完，翻面检查成品。':'先添加针迹。'):
      ui.face==='back'?(s.prev?'背面从深色点走到橙点 · 列号从右向左数':'另起一根，从背面的橙点出针'):
      '橙点出针，深色点入针。完成后点「完成这一针」。'
  }else if(ui.pick){
    const s=ui.pick
    const diff=(p.tail*2-s.length)*(s.cut?-1:1)
    const cost=Math.abs(diff)<.001?'总长不变':(diff>0?'多用 ':'少用 ')+strMm(Math.abs(diff))+' mm'
    el.textContent=`第 ${s.step+1} 针前 · ${s.cut?'恢复后少一根':'分线后多一根'}，${cost}`
  }else if(ui.ghost){
    el.textContent=ui.face==='back'?'虚线是正面针迹在背面的对应位置':'虚线是背面浮线在正面的对应位置'
  }else if(ui.face==='back'){
    el.textContent=route?.longest?ui.highlight?'金色标出最长的背线 · 点线段可局部分线':'已左右翻转 · 点一段背线查看长度或在此分线':'当前没有背面连线。线头和藏线不在预览中。'
  }else if(ui.tab==='route')el.textContent='两种方案的正面一致，翻到背面查看走线差别。'
  else el.textContent=ui.tool==='hand'?(innerWidth<=820?'点色点下针，双指缩放或移动布面':'点工具栏的色点开始下针，滚轮放大查看细节'):
    ui.tool==='erase'?'点按或划过针迹拆线，按 Ctrl + Z 撤销':
    '点两孔绣针，拖动可隔格连绣，点针迹中间换色'
}
const board=new Board({
  toast,hint,
  pick:(point,radius)=>{
    const match=hitLink(links,point,radius,ui.pick?.id)
    if(match||ui.pick)selectLink(match)
  },
  edit:edges=>change({...p,edges,motif:null},{reset:true})
})
matchMedia('(max-width:820px)').addEventListener('change',()=>hint())
initPanels(p)
function draw({fit=false}={}){
  const deps=[p.edges,p.cols,p.rows,p.pitch,p.limit,p.maxLength,p.tail,p.cuts]
  if(!cache||deps.some((value,i)=>cache[i]!==value)){
    plans=[plan({...p,join:false}),plan({...p,join:true})]
    cache=deps
  }
  if(route!==plans[+p.join]){
    route=plans[+p.join]
    time=timeline(route)
    links=inspectLinks(p,route)
  }
  if(ui.pick)ui.pick=ui.face==='back'&&ui.tab!=='guide'?links.find(s=>s.id===ui.pick.id):null
  if(ui.face==='front'&&ui.tab==='design')ui.ghost=ui.highlight=false
  if(!route.longest)ui.highlight=false
  showPanels(p,ui,plans,time)
  renderLesson()
  $('[data-do=undo]').disabled=!canTravel(undo)
  $('[data-do=redo]').disabled=!canTravel(redo)
  board.show(p,route,time,ui,{fit})
  hint()
}

function change(next,{reset=false,fit=false,after=null,progress=false,warning=null}={}) {
  if(next.edges!==p.edges&&next.cuts.length)next.cuts=keepCuts(next.cuts,next.edges)
  if(reset&&p.done&&p.edges===next.edges&&next.pitch===p.pitch){
    const updated=plan(next)
    // Adjusting a limit need not change the sequence or the cut positions.
    if(updated.runs.length===route.runs.length && updated.runs.every((r,i)=>
      JSON.stringify(r.stitches)===JSON.stringify(route.runs[i].stitches))) reset=false
  }
  const apply=()=>{
    undo.push({state:p,progress})
    if(undo.length>100)undo.shift()
    redo.length=0
    ui.peek=null
    p=reset?{...next,done:0}:next
    if(after)after()
    persist()
    draw({fit})
  }
  if((reset&&p.done)||warning){
    draw()
    const resetNote=reset&&p.done?`已记录的 ${p.done} 针将归零，因为原顺序可能不再适用。`:''
    modal.confirmChange(warning?.title||'更改后需要重新跟绣',(warning?.text||'')+resetNote+'更改后可在本窗口撤销。',
      warning?.label||'更改并重置',apply,true)
  } else apply()
}
function canTravel(stack){
  return stack.length>0 && (ui.tab!=='guide'||stack.at(-1).progress)
}
function travel(from,to) {
  if(!canTravel(from))return
  const {state:last,progress}=from.pop()
  const fit=p.cols!==last.cols||p.rows!==last.rows
  to.push({state:p,progress});p=last;ui.peek=null
  board.cancel()
  persist();draw({fit})
}
function setTab(tab) {
  if(tab===ui.tab)return
  ui.tab=tab;ui.face=tab==='route'?'back':'front';ui.highlight=false;ui.ghost=false;ui.peek=null;ui.pick=null
  $('#side-scroll').scrollTop=0
  draw({fit:true})
}
function setFace(face){
  ui.face=face
  if(face==='front'){ui.highlight=false;ui.ghost=false}
  draw()
}
function tool(key,colour=ui.colour){
  ui.face='front';ui.tool=key;ui.colour=colour;ui.highlight=false;ui.ghost=false
  draw()
}
function setting(id,value){
  if(!validNumber(id,value)){
    draw()
    toast('请输入 '+ranges[id][0]+' 到 '+ranges[id][1]+' 之间的'+(ranges[id][2]===1?'整数。':'数值，最小间隔为 0.5 mm。'))
    return
  }
  if(p[id]===value) {draw();return}
  const fit=id==='cols'||id==='rows'
  const next=fit?resize(p,{[id]:value}):{...p,[id]:value}
  const lost=fit&&!p.motif?p.edges.length-next.edges.length:0
  change(next,{reset:true,fit,warning:lost?{title:'缩小范围会裁去针迹',text:`有 ${lost} 针超出新范围。缩小后再放大不会补回这些针。`,label:'裁去并调整'}:null})
}
function choose(id){
  modal.close()
  const tile=pattern(id)
  if(!tile) return
  const name=patterns.some(([,n])=>n+'小巾'===p.name)||p.name==='未命名绣样'?tile[1]+'小巾':p.name
  const next={...p,...paletteAt(tile[2]),name,motif:id,edges:drawPattern(id,p.cols,p.rows),cuts:[]}
  const source=pattern(p.motif)
  const original=paletteAt(source?.[2]??0)
  const custom=p.cuts.length||(!source&&p.edges.length)||p.cloth!==original.cloth||p.threads.join()!==original.threads.join()
  if(!custom&&id===p.motif)return
  const warning=custom?{title:'替换当前图样和配色？',text:'当前针迹、配色和分线标记会被替换。本机只保留最近一份草稿。',label:'替换图样'}:null
  change(next,{reset:true,fit:true,warning,after:()=>{Object.assign(ui,{face:'front',tool:'hand',colour:0,grid:false,highlight:false,ghost:false})}})
}
function advance(value){
  const done=clamp(Math.round(value),0,route.count)
  if(!Number.isFinite(done))return
  if(p.done===done){peek(null);return}
  change({...p,done},{progress:true})
}
function peek(index){
  ui.peek=index==null?null:clamp(index,0,route.count-1)
  draw()
}
function selectLink(link){
  Object.assign(ui,{face:'back',ghost:false,highlight:false,pick:link})
  draw()
}
function stepLink(delta){
  if(!links.length)return
  const i=links.indexOf(ui.pick)
  selectLink(links[(i+delta+links.length)%links.length])
}
function split(){
  const s=ui.pick
  if(!s)return
  if(!s.cut&&p.cuts.length>=maxCuts){
    toast('分线标记已达上限。请先恢复部分连接或清除标记。')
    return
  }
  const cuts=s.cut?p.cuts.filter(id=>id!==s.id):[...p.cuts,s.id]
  change({...p,cuts},{reset:true,after:()=>toast(s.cut?'已恢复两针之间的连接。':'已在此处另起一根，正面图样不变。')})
}
function goRun(index) {
  if(index<0||!Number.isInteger(index)||index>=time.starts.length){
    draw();toast('请选择有效的根号。');return
  }
  peek(time.starts[index])
}
function forward(){
  if(ui.tab==='design')setTab('route')
  else if(ui.tab==='route')setTab('guide')
  else if(ui.peek!=null){
    const index=ui.peek
    if(index===p.done)peek(null)
    else modal.confirmChange('调整跟绣进度',`已完成针数将从 ${p.done} 改为 ${index}。下一针是第 ${index+1} 针。`,'确认续绣',()=>advance(index))
  }
  else if(p.done===route.count)actions.export()
  else advance(time.starts[time.steps[p.done].index+1]??route.count)
}

$('#openFile').addEventListener('change',async e=>{
  const file=e.target.files[0]
  e.target.value=''
  if(!file)return
  try{
    if(file.size>1000000)throw Error('文件超过 1 MB，请检查是否为里针工程。')
    const incoming=readProject(await file.text())
    modal.confirmChange('打开工程',`将切换到选中的工程（${incoming.edges.length} 针，已绣 ${incoming.done} 针）。当前作品会被替换，可在图样页撤销。`,'打开工程',()=>{
      change(incoming,{fit:true,after:()=>{
        Object.assign(ui,{tab:incoming.done?'guide':'design',tool:'hand',colour:0,face:'front',highlight:false,grid:false,ghost:false,pick:null})
        $('#side-scroll').scrollTop=0
      }})
      toast('已打开 '+p.name)
    },true)
  }catch(err){toast(err.message+' 当前作品未改变。')}
})
async function produce(format){
  const items=all('[data-export]')
  for(const el of items)el.disabled=true
  const note=$('#export-note')
  note.textContent='正在本机生成文件…'
  try{
    const output=await exportWork(p,route,format,ui.face==='back')
    if(note.isConnected)modal.close()
    toast('已请求下载 '+output)
  }catch{
    note.textContent='此环境无法生成该文件，工程仍在。请尝试其他格式。'
  }finally{
    for(const el of items)el.disabled=false
  }
}

// Keep the lesson and its undo history entirely out of the user's draft.
function enterLesson(){
  modal.close()
  if(practice){setTab('route');return}
  practice={p,undo,redo,ui:{...ui},zoom:{...board.zoom},scroll:$('#side-scroll').scrollTop}
  p=practiceProject()
  practice.sample=p.edges
  undo=[];redo=[]
  Object.assign(ui,{face:'back',tab:'route',tool:'hand',grid:false,colour:0,pick:null,ghost:false,highlight:true,peek:null})
  $('#side-scroll').scrollTop=0
  savedStatus()
  draw({fit:true})
}
function leaveLesson(){
  if(!practice)return
  const previous=practice
  practice=null
  p=previous.p;undo=previous.undo;redo=previous.redo
  Object.assign(ui,{pick:null},previous.ui)
  board.zoom=previous.zoom
  checkConflict()
  draw()
  $('#side-scroll').scrollTop=previous.scroll
  toast('已回到原作品，练习未改动草稿。')
}
function renderLesson(){
  const active=!!practice
  document.body.classList.toggle('learning',active)
  $('#quick-practice').hidden=active
  $('[data-do=leaveLesson]').hidden=!active
  const lesson=$('#walkthrough')
  lesson.hidden=!active
  if(!active)return
  const original=p.edges===practice.sample
  const messages=[
    ['先缩短浮线','金色的三段背线各长 15 mm。把上限设为 10 mm，看看中间会怎样。','改为 10 mm'],
    ['再减少起线次数','长浮线已经断开。现在试试让同色的相邻行共用一根线。','试用折返'],
    ['正面 12 针不变','最长浮线缩到 5 mm，折返后只需两根线。可以开始逐针跟绣了。','试着跟绣'],
    ['自由练习中','练习只保存在当前窗口。退出后回到原作品。','重试十二针']
  ]
  const standard=original&&!p.cuts.length&&p.pitch===5&&p.maxLength===800&&p.tail===40
  const step=standard&&p.limit===18&&!p.join?0:standard&&p.limit===10?1+Number(p.join):3
  const [title,text,label]=messages[step]
  $('#walkthrough h2').textContent=title
  $('#walkthrough p').textContent=step===0&&(!ui.highlight||ui.face==='front'||ui.pick)
    ?'背面中间的三段浮线各长 15 mm。试着缩小跨度上限。':text
  const button=$('[data-do=lessonStep]')
  button.dataset.index=step
  button.textContent=label
}
function lessonStep(){
  const step=Number($('[data-do=lessonStep]').dataset.index)
  if(step===2){setTab('guide');return}
  const next=step===0?{...p,limit:10}:step===1?{...p,join:true}:practiceProject()
  change(next,{reset:true,fit:step===3,after:()=>{
    if(step===3)practice.sample=next.edges
    Object.assign(ui,{face:'back',highlight:true,pick:null,ghost:false})
  }})
}
const actions={
  undo:()=>travel(undo,redo),redo:()=>travel(redo,undo),
  in:()=>board.changeZoom(1.25),out:()=>board.changeZoom(.8),fit:()=>board.changeZoom(0),
  grid:()=>{if(ui.tool!=='pen'){ui.grid=!ui.grid;draw()}},
  rename:()=>modal.rename(p,name=>{if(name!==p.name)change({...p,name})}),
  practice:enterLesson,startLesson:enterLesson,leaveLesson,lessonStep,
  blank:()=>modal.confirmChange('新建空白绣样',`沿用当前 ${p.cols} × ${p.rows} 格、配色和走线设置，清除针迹与进度。原作品可用撤销恢复。`,'新建',()=>{
    change({...p,edges:[],motif:null,name:'未命名绣样',done:0,cuts:[]},{fit:true,after:()=>{ui.face='front';ui.tool='pen';ui.ghost=ui.highlight=false}})
    board.stage.focus({preventScroll:true})
  },true),
  library:()=>modal.library(p), palette:modal.palette, help:modal.help,
  close:modal.close, explain:modal.explain,
  save:()=>{
    saveProject(p)
    const btn=$('#modal[open] .actions [data-do=save]')
    if(btn)btn.textContent='已请求下载'
    else toast('已请求下载可编辑的工程文件。')
  },
  open:()=>{
    if(!practice){$('#openFile').click();return}
    modal.confirmChange('退出练习并打开工程？','练习未写入本机草稿。如需保留练习，可先另存。','退出并打开',()=>{
      leaveLesson()
      $('#openFile').click()
    },true)
  },
  recover:()=>modal.confirmChange('改用当前作品作为草稿？','上次草稿无法读取。确认后会用当前作品覆盖原始缓存。','使用当前作品',()=>{invalidDraft=false;persist()}),
  reopen:()=>modal.confirmChange('载入最新草稿','本窗口中尚未另存的修改将丢失。可以先把本窗口工程下载到本机。','载入草稿',()=>location.reload(),true),
  export:()=>modal.exportDialog(p,route,ui.face==='back',!$('#fabric').hidden),
  ghost:()=>{ui.ghost=!ui.ghost;ui.highlight=false;draw()},
  inspect:()=>selectLink(links.find(s=>!s.cut)||links[0]),split,unpick:()=>selectLink(null),
  linkPrev:()=>stepLink(-1),linkNext:()=>stepLink(1),
  clearCuts:()=>change({...p,cuts:[]},{reset:true,after:()=>{ui.pick=null}}),
  highlight:()=>{ui.face='back';ui.highlight=!ui.highlight;ui.ghost=false;draw()},
  forward,prev:()=>ui.peek==null?advance(p.done-1):peek(ui.peek-1),
  next:()=>ui.peek==null?advance(p.done+1):peek(null),
  ahead:()=>peek(ui.peek+1),
  locate:()=>board.locate(true),
  restart:()=>modal.confirmChange('从第一针重新跟绣','仅清除完成进度，保留图样和走线设置。','重置进度',()=>advance(0))
}

document.addEventListener('click',e=>{
  const btn=e.target.closest('button')
  if(!btn||btn.disabled)return
  const d=btn.dataset
  if(d.do) actions[d.do]?.()
  else if(d.face)setFace(d.face)
  else if(d.tab)setTab(d.tab)
  else if(d.tool)tool(d.tool)
  else if(d.colour!=null)tool('pen',+d.colour)
  else if(d.motif)choose(d.motif)
  else if(d.step)setting(d.step,clamp(p[d.step]+Number(d.stepby),...ranges[d.step]))
  else if(d.join!=null&&p.join!==!!+d.join){
    change({...p,join:!!+d.join},{reset:true,after:()=>{ui.face='back'}})
  }else if(d.run)goRun(time.steps[ui.peek??p.done].index+Number(d.run))
  else if(d.swatch!=null){
    const slot=+d.swatch
    modal.pickColour(p,slot,c=>{
      if(slot===-1)change({...p,cloth:c})
      else change({...p,threads:p.threads.map((v,i)=>i===slot?c:v)})
    })
  }else if(d.palette!=null){
    modal.close()
    change({...p,...paletteAt(Number(d.palette))})
  }else if(d.export)produce(d.export)
})
document.addEventListener('change',({target:el})=>{
  if(el.matches('[data-setting],#pitch,#limit,[data-exact]'))setting(el.dataset.exact||el.id,el.valueAsNumber)
  else if(el.id==='goRun')goRun(Number(el.value)-1)
})
document.addEventListener('input',({target:el})=>{
  if(el.matches('#pitch,#limit'))setRange(el.id,el.valueAsNumber)
  else if(el.id==='seek')peek(el.valueAsNumber-1)
})

document.addEventListener('keydown',e=>{
  if(e.isComposing||e.altKey||$('#modal').open)return
  const key=e.key.toLowerCase()
  const meta=e.ctrlKey||e.metaKey
  if(e.target.matches('input,select,textarea')){
    if(meta&&(key==='s'||key==='o')){
      e.preventDefault();e.target.blur()
      if(!$('#modal').open)(key==='s'?actions.save:actions.open)()
    }
    if(e.key==='Enter'&&e.target.type==='number'){e.preventDefault();e.target.blur()}
    return
  }
  let action
  if(meta){
    if(key==='z')action=e.shiftKey?actions.redo:actions.undo
    else action={y:actions.redo,s:actions.save,o:actions.open}[key]
  }else{
    if(key==='f')action=()=>setFace(ui.face==='front'?'back':'front')
    else if(key==='?') action=actions.help
    else if(key==='+'||key==='=')action=actions.in
    else if(key==='-')action=actions.out
    else if(key==='0')action=actions.fit
    else if(key==='escape')action=()=>ui.pick?selectLink(null):ui.peek==null?board.cancel():peek(null)
    else if(ui.pick)action={arrowleft:actions.linkPrev,arrowright:actions.linkNext}[key]
    else if(ui.tab==='guide')action={arrowleft:actions.prev,arrowright:ui.peek==null?actions.next:actions.ahead}[key]
    else if(ui.tab==='design'){
      if(['1','2','3'].includes(key)) action=()=>tool('pen',Number(key)-1)
      else if(key==='g')action=actions.grid
      else if(['h','p','e'].includes(key))action=()=>tool({h:'hand',p:'pen',e:'erase'}[key])
    }
  }
  if(action){e.preventDefault();action()}
})
$('#modal').addEventListener('click',e=>{
  if(e.target!==$('#modal'))return
  const b=e.target.getBoundingClientRect()
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom) modal.close()
})
draw({fit:true})
if(invalidDraft){savedStatus()}
else if(unavailable){savedStatus();toast('浏览器缓存不可用。请点保存下载工程文件。')}
else if(!stored)persist()
else savedStatus()
