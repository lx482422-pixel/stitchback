import { paperLayout } from './paper.js'
import { cutList } from './cuts.js'
import { palettes, patterns } from './patterns.js'
import { icon } from './icons.js'
import { safeName,colourPattern,inkOn } from './project.js'
import { $,fillLibrary,labelColour } from './panels.js'

const colours = [
  '#fff2d6','#f7f8f6','#e6d3b6','#c7966f','#894d39','#332c31',
  '#ff8255','#e6ab52','#f4d870','#d55636','#9e3133','#651e35',
  '#f4bebd','#e48583','#9c6890','#543959','#28213c','#141c26',
  '#b5d6c2','#85d5d7','#4b988c','#246155','#184b45','#122d32',
  '#b7cfea','#8db4d5','#406eaa','#254967','#193457','#11233d'
]
export const close=()=>$('#modal').close()
export function dialog(title,body,wide=false) {
  const m=$('#modal')
  $('#modal-title').textContent=title
  $('#content').innerHTML=body
  m.classList.toggle('large',wide)
  if(!m.open) m.showModal()
  m.scrollTop=0
}
export function confirmChange(title,body,label,action,offerSave=false){
  dialog(title,'<p>'+body+'</p><div class="actions">'+(offerSave?'<button class="link" data-do="save">另存原工程</button>':'')+'<button data-do="close">取消</button><button class="primary" id="confirm"></button></div>')
  $('#confirm').textContent=label
  $('#confirm').onclick=()=>{close();action()}
}
export function rename(p,action) {
  dialog('作品名称',`<input class="text-input" id="newName" aria-label="作品名称" maxlength="48" autocomplete="off">
    <div class="actions"><span class="muted">最多 24 个字</span><button data-do="close">取消</button><button id="renameOK" class="primary">确定</button></div>`)
  const field=$('#newName'), save=$('#renameOK')
  field.value=p.name
  field.focus();field.select()
  field.oninput=()=>{save.disabled=!safeName(field.value)||Array.from(field.value).length>24}
  save.onclick=()=>{close();action(safeName(field.value))}
  field.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();save.click()}}
}
export function library(p) {
  dialog('选择图样','<p>套用图样和配色，保留当前格数、格距与裁线设置。可撤销。</p><div class="library" id="all-samples"></div>',true)
  fillLibrary($('#all-samples'),patterns,p)
}
export function palette(){
  dialog('选择配色','<p>从左到右依次为底布和 1 至 3 号线。只改变颜色，跟绣进度保留。</p>'+
    palettes.map(([name,...list],i)=>`<button class="palette" data-palette="${i}"><b>${name}</b>${list.map(c=>`<i style="--c:${c}"></i>`).join('')}</button>`).join(''))
}
export function pickColour(p,slot,action) {
  const current=(slot===-1?p.cloth:p.threads[slot]).toLowerCase()
  dialog('修改'+labelColour(slot)+'颜色',`<div class="colours">${colours.map(c=>`<button style="--c:${c};color:${inkOn(c)}" title="${c}" aria-label="使用颜色 ${c}" data-pick="${c}">${c===current?icon('check'):''}</button>`).join('')}</div>
    <div class="row"><input type="color" id="picker" aria-label="自定义颜色" value="${current}"><input id="hex" class="text-input" aria-label="十六进制色值" value="${current}" maxlength="7" spellcheck="false">
    <button id="applyColour" class="primary">应用</button></div>`)
  const picker=$('#picker'), field=$('#hex'), save=$('#applyColour')
  picker.oninput=()=>{field.value=picker.value;save.disabled=false}
  field.oninput=()=>{save.disabled=!colourPattern.test(field.value);if(!save.disabled)picker.value=field.value}
  save.onclick=()=>{close();action(picker.value)}
  field.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();save.click()}}
  $('.colours').onclick=e=>{
    const c=e.target.closest('[data-pick]')?.dataset.pick
    if(c){close();action(c)}
  }
}

export function exportDialog(p,route,back,hasCanvas){
  const {pages,totalPages}=paperLayout(p), face=back?'背面':'正面'
  const cuts=cutList(p,route)
  const choices=[
    ['transfer','paper','原寸针迹图 · PDF',`A4 共 ${totalPages} 页，正面转印 ${pages.length} 页，配线摘要 1 页`],
    ['dots','grid','原寸针孔纸 · PDF','只印网格点，附相同的配线摘要'],
    ['cuts','snip','裁线单 · PDF',`按线号和长度合成 ${cuts.rows.length} 组，整幅 ${cuts.pieces} 根 · ${cuts.pages} 页`],
    ['png','picture',face+'效果图 · PNG','长边 2600 像素，保留布纹和线色'],
    ['svg','swatch',face+'矢量图 · SVG','纯色布面与线段，可在矢量软件中继续编辑'],
    ['csv','table','逐针清单 · CSV','每针一行，含根号、裁线量、进度和正面孔位']
  ]
  const available=choices.filter(([id])=>(hasCanvas||['svg','csv'].includes(id))&&(route.count||!['cuts','transfer','csv'].includes(id)))
  dialog('导出图纸',available.map(([id,sym,title,desc])=>`<button class="output" data-export="${id}">${icon(sym,23)}<span><b>${title}</b><small>${desc}</small></span>${icon('export',17)}</button>`).join('')+
    `<div class="notice" id="export-note" role="status">${hasCanvas?'打印时选择「实际大小」或 100%，先核对 50 mm 标尺。':'此环境仅支持矢量图和清单。请用启用画布的浏览器导出 PDF 和 PNG。'}${back?' 背面效果已左右翻转。':''}</div>`)
}
export function explain(){
  dialog('怎么算线长',`<p>一针从出针孔到入针孔。正面沿格边走一格，或斜穿一格。5 mm 的方格，斜针约 7.07 mm。</p>
    <h3>两针之间的浮线</h3><p>同一根线从上一针的入针孔，在背面走到下一针的出针孔。只要两孔相同、间距超过上限或整根超长，逐行方案就会另起线。单针独立起收时，背面不画线尾。</p>
    <h3>逐行独立和相邻折返</h3><p>先横，再竖，再走两种斜线。同方向、同色在一直线上按顺序处理。折返会尝试反向走相邻行，减少起线次数。跨度按两孔直线距离，方向变化会影响背面。方案不保证全局最短。</p>
    <h3>手动分线</h3><p>点击背线或用「分线」从最长的开始查看，用箭头换一段，点「在此分线」让上一针收线、下一针另起。标记保存在这两针之间。若跨度上限或方案已使它们分开，标记会暂时停用。删去任一针或将两针改为不同线号，会移除该标记。</p>
    <h3>估算和实际裁线</h3><p>每根用量 = 正面长度 + 背面长度 + 两端预留。总量按未取整数据相加，单根裁线向上取整到毫米。实际松量、布厚、藏线和固定方法请另作考虑。预留设为 0 可只看几何长度。</p>
    <p>多个颜色可以经过相同位置，背面可能叠线。删除一针会改变跨距，若想阻断背线，请同时检查跨度上限。</p>`)
}
export function help(){
  dialog('里针使用指南 · 1.1.1',`<p>一目刺是沿着格点来回穿针的刺子绣。你在正面绣一针，再把线从背面带到下一针。里针帮你先看清两面，再决定从哪里换线。</p>
    <div class="lesson"><button class="link" data-do="practice">试做十二针 ${icon('arrow',16)}</button>
    <p>从三行针开始，试着缩短背线，再看折返能少起几根。练习不写入原稿，点「退出练习」返回原作品。若要保留练习，可先保存工程文件。</p></div>
    <h3>1　画一行针</h3><p>选下方的线色进入「下针」，点起点再点终点，或从一个孔拖到另一个孔。支持横、竖和 45° 斜线，走一格、空一格。只补一针就选相邻两孔。点已有针迹的中间换色，选「拆线」点按或划过针迹。</p>
    <p>触屏可以双指缩放或移动画布，再点起点可取消待画的一针。原图样改格数会重新铺满，自定义后只保留新范围内的针迹。尺寸按最外两孔计算，不含布面边缘和缝份。画布和纸样的行列数都从 1 开始，交叉线的中心没有针孔时无需穿针。</p>
    <h3>2　把布翻过来</h3><p>看「背面」时布会左右翻转。单根的线头不显示。进「走线」比较独立与折返，收紧跨度上限，或点某段背线让它单独分线。交叉处可再点一次切换目标。「正背对位」用虚线显示另一面。</p>
    <h3>3　从第一针开始</h3><p>「跟绣」按正面左上角第 1 列、第 1 行数孔。正面橙点出针，深色点入针。按「完成这一针」记录进度。选根号或拖动针位只会预览，点「回到进度」继续。想从指定位置续绣时，选择「从这针续绣」并确认。</p>
    <h3>4　把工程带走</h3><p>浏览器仅在本机记一份最近工程。移动程序、切换浏览器或清理站点数据可能无法恢复。点「保存」下载可重新打开的工程文件。「导出图纸」可另存原尺寸 PDF、分组裁线单和逐针清单。</p>
    <h3>快捷操作</h3><p><kbd>P</kbd> 下针　<kbd>E</kbd> 拆线　<kbd>H</kbd> 移动　<kbd>G</kbd> 网格　<kbd>F</kbd> 翻面　<kbd>1</kbd>–<kbd>3</kbd> 选线　<kbd>Esc</kbd> 取消起点。</p>
    <p>在画布上滚轮或 <kbd>+</kbd> <kbd>−</kbd> 缩放，<kbd>0</kbd> 适应。画布获焦时用方向键选孔、回车下针。跟绣时方向键左右退进。<kbd>Ctrl Z</kbd> 撤销，<kbd>Ctrl Y</kbd> 重做，<kbd>Ctrl S</kbd> 保存工程。</p>
    <button class="link" data-do="explain">走线和用量计算说明 ${icon('right',15)}</button>`,true)
  $('#content').append($('#license-template').content.cloneNode(true))
}
