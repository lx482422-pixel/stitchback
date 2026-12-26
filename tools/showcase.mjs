// Build first. All evidence and example files here are produced in an isolated,
// offline browser from the actual standalone application.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { mkdir,readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createProject,readProject,storageKey } from '../src/project.js'
import { plan } from '../src/routing.js'
import { cutList } from '../src/cuts.js'
import { verifyPDF } from '../tests/check-paper.mjs'

const example={...createProject('wind',17,17),name:'晴窗杯垫',cloth:'#154c4b',
  threads:['#f7edd1','#ff9e5c','#87dcda'],join:true,pitch:5,limit:12,maxLength:650,tail:40}
const target=pathToFileURL(resolve('打开里针.html')).href
const browser=await chromium.launch({channel:process.env.CHANNEL||'msedge'})
const output='示例', shots='docs/evidence'
for(const folder of [output,shots])await mkdir(folder,{recursive:true})
try{
  const page=await browser.newPage({offline:true,viewport:{width:1440,height:900},locale:'zh-CN',reducedMotion:'reduce'})
  page.setDefaultTimeout(5000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const click=selector=>page.locator(selector).first().click()
  const grab=async name=>{
    await page.evaluate(()=>document.fonts.ready)
    await page.mouse.move(4,5)
    await page.screenshot({type:'jpeg',quality:95,path:shots+'/'+name+'.jpg'})
  }
  const take=async (selector,filename)=>{
    const [download]=await Promise.all([page.waitForEvent('download'),click(selector)])
    const path=output+'/'+filename
    await download.saveAs(path)
    assert.equal(await download.failure(),null)
    return path
  }
  await page.goto(target)
  await grab('studio')
  await click('#quick-practice')
  await grab('practice')
  await click('[data-do=leaveLesson]')
  await click('[data-tab="route"]')
  await click('[data-join="1"]')
  await click('[data-do="highlight"]')
  await grab('back')
  await click('[data-tab="guide"]')
  await click('[data-run="1"]')
  await grab('preview')
  await click('[data-tab="design"]')
  await page.setViewportSize({width:390,height:844})
  await grab('narrow')
  await page.setViewportSize({width:667,height:375})
  await click('[data-tab="guide"]')
  await grab('landscape')
  await click('[data-tab="design"]')
  await page.setViewportSize({width:1280,height:800})
  await page.locator('#openFile').setInputFiles({name:'sample.stitchback.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(example))})
  await click('#confirm')
  await page.locator('#toast').waitFor({state:'hidden'})
  await grab('sample')
  const actual=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),storageKey)
  assert.deepEqual(actual,example)
  const base=example.name
  const project=await take('nav [data-do=save]',base+'.stitchback.json')
  assert.deepEqual(readProject(await readFile(project,'utf8')),example)
  const route=plan(example)
  const list=cutList(example,route)
  await click('[data-do=export]')
  const pdf=await take('[data-export=transfer]',base+'-原寸纸样.pdf')
  assert.equal(verifyPDF(await readFile(pdf),example,route),2)
  await click('[data-do=export]')
  const cuts=await take('[data-export=cuts]',base+'-裁线单.pdf')
  assert.ok((await readFile(cuts)).toString('latin1').includes('/Type /Pages /Count '+list.pages+' '))
  assert.deepEqual(errors,[])
  console.log({name:base,count:route.count,totalMm:route.totalMm,cutMm:list.mm,groups:list.rows.length,roots:route.runs.length,backMax:route.longest})
}finally{await browser.close()}
