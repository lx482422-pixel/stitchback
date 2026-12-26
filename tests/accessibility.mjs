import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'

const browser=await chromium.launch({channel:process.env.CHANNEL||'msedge',headless:true})
try {
  // A new offline context. Only this test context lets the local checker run.
  const page=await browser.newPage({offline:true,bypassCSP:true,locale:'zh-CN',reducedMotion:'reduce',viewport:{width:1366,height:768}})
  await page.goto(pathToFileURL('打开里针.html').href)
  await page.addScriptTag({content:await readFile('node_modules/axe-core/axe.min.js','utf8')})
  const failures=[]
  const inspect=async name=>{
    const issues=await page.evaluate(async()=>(await axe.run(document)).violations.map(v=>({id:v.id,nodes:v.nodes.map(x=>x.target.join(' ')),cause:v.nodes[0].failureSummary})))
    if(issues.length) failures.push({name,issues})
    else console.log('PASS',name)
  }
  await inspect('default workspace')
  const click=selector=>page.locator(selector).first().click()
  await click('#quick-practice')
  await inspect('standalone practice')
  await click('[data-do=leaveLesson]')
  for(const [name,selector] of Object.entries({
    'help':'[data-do=help]', 'patterns':'[data-do=library]', 'colours':'[data-swatch="0"]',
    'palette':'[data-do=palette]', 'export':'[data-do=export]', 'name':'[data-do=rename]',
    'confirmation':'[data-do=blank]'
  })){
    await click(selector)
    await inspect(name)
    await page.keyboard.press('Escape')
  }
  for(const [name,selector] of Object.entries({
    'drawing':'[data-tool=pen]', 'back':'[data-face=back]', 'planning':'[data-tab=route]', 'split a float':'[data-do=inspect]',
    'guide':'[data-tab=guide]', 'view ahead':'[data-run="1"]'
  })){
    await click(selector)
    await inspect(name)
  }
  const client=await page.context().newCDPSession(page)
  await client.send('DOM.enable');await client.send('CSS.enable')
  const {root}=await client.send('DOM.getDocument')
  for(const selector of ['#title','.wordmark','#hint']){
    const {nodeId}=await client.send('DOM.querySelector',{nodeId:root.nodeId,selector})
    const {fonts}=await client.send('CSS.getPlatformFontsForNode',{nodeId})
    console.log(selector,fonts.map(f=>f.familyName).join(', '))
  }
  assert.deepEqual(failures,[])
}finally{await browser.close()}
