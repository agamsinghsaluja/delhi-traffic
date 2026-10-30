import {chromium} from '@playwright/test';
import {mkdir,readFile,writeFile,stat} from 'node:fs/promises';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
const root=new URL('../',import.meta.url), out=new URL('qa-screenshots/',root);
await mkdir(out,{recursive:true});await mkdir(new URL('qa-downloads/',root),{recursive:true});
const browser=await chromium.launch({channel:'msedge',headless:true});
const context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});const page=await context.newPage();
const errors=[],warnings=[],routes=[],downloads=[],interactions=[];
page.on('pageerror',e=>errors.push(String(e)));page.on('console',message=>{if(message.type()==='error')errors.push(message.text());if(message.type()==='warning')warnings.push(message.text());});
const names=['overview','dataset','cleaning','patterns','features','regimes','models','timeline','predictor','schema','sql','exports','about','guide'];
const base='http://127.0.0.1:4173';
async function loaded(){await page.waitForFunction(()=>document.querySelector('main h1')&&!document.querySelector('.loading-state'));await page.locator('main .panel').first().waitFor();await page.waitForTimeout(200);}
async function go(route){await page.goto(`${base}/${route}`);await loaded();}
async function downloadClick(locator,label){
 const pending=page.waitForEvent('download');await locator.click();const download=await pending;const name=download.suggestedFilename();const path=new URL(`qa-downloads/${name}`,root);await download.saveAs(path.pathname.replace(/^\/([A-Za-z]:)/,'$1'));const bytes=await readFile(path);assert.ok(bytes.length>0,label);
 if(name.endsWith('.json'))JSON.parse(bytes.toString());if(name.endsWith('.png'))assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');if(name.endsWith('.zip')){const zip=await JSZip.loadAsync(bytes);const manifest=JSON.parse(await readFile(new URL('public/data/manifest.json',root)));for(const f of manifest.files)assert.ok(zip.file(f.path),f.path);}
 downloads.push({label,file:name,bytes:bytes.length,result:'PASS'});
}
try{
 for(const width of [1440,768])for(const theme of ['dark','light']){
  await page.setViewportSize({width,height:1000});await page.goto(`${base}/overview`);await page.evaluate(theme=>localStorage.setItem('delhi-theme',theme),theme);await page.reload();await loaded();
  for(const route of names){
   // Navigate via the actual sidebar; mobile opens its drawer first.
   if(width===768)await page.getByRole('button',{name:'Open navigation',exact:true}).click();
   await page.locator(`nav a[href="/${route}"]`).click();await loaded();
   assert.equal(await page.locator('html').getAttribute('data-theme'),theme);
   const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);assert.equal(overflow,false,`${route} ${width} overflow`);
   assert.equal(await page.locator('main .error').count(),0,`${route}: panel errors`);
   const file=`${route}-${width}-${theme}.png`;await page.screenshot({path:new URL(file,out).pathname.replace(/^\/([A-Za-z]:)/,'$1'),fullPage:true});routes.push({route,width,theme,screenshot:file,overflow,result:'PASS'});
  }
 }
 await page.setViewportSize({width:1440,height:1000});
 for(const route of names){await go(route);
  if(route==='predictor'){await page.getByRole('button',{name:'Run prediction',exact:true}).click();await page.getByRole('button',{name:'Verify 20 test rows',exact:true}).click();await downloadClick(page.getByRole('button',{name:'Download scenario JSON',exact:true}),'Predictor scenario');}
  if(route==='sql'){
   const count=await page.locator('select[aria-label="SQL preset"] option').count();assert.equal(count,5);
   for(let i=0;i<count;i++){await page.getByLabel('SQL preset').selectOption(String(i));await page.getByRole('button',{name:'Run SQL',exact:true}).click();assert.equal(await page.locator('main .error').count(),0);assert.ok(await page.locator('#sql-results tbody tr').count());interactions.push({test:`SQL preset ${i+1}`,result:'PASS'});}
   await page.getByLabel('SQL editor').fill('SELECT hour, AVG(stop_mean) AS density FROM FactTrafficMinute JOIN DimTime USING(time_key) GROUP BY hour ORDER BY hour;');await page.getByRole('button',{name:'Run SQL',exact:true}).click();assert.ok(await page.locator('#sql-results .recharts-wrapper > svg.recharts-surface').count());interactions.push({test:'SQL two-column automatic chart',result:'PASS'});
  }
  const panels=page.locator('main section.panel');
  for(let i=0;i<await panels.count();i++){
   const panel=panels.nth(i), id=await panel.getAttribute('id');const menu=panel.locator('.export-menu');if(!await menu.count())continue;
   const count=await menu.locator('button').count();
   for(let j=0;j<count;j++){const button=menu.locator('button').nth(j);if(await button.isDisabled())continue;await menu.locator('summary').click();await downloadClick(button,`${route}/${id}/${j}`);}
  }
 }
 await go('exports');const links=page.locator('.download-card a');for(let i=0;i<await links.count();i++)await downloadClick(links.nth(i),await links.nth(i).getAttribute('href'));
 await downloadClick(page.getByRole('link',{name:'Summary report (Markdown)',exact:true}),'Summary report');
 await downloadClick(page.getByRole('button',{name:'Download everything (ZIP)',exact:true}),'Complete ZIP');
 await go('overview');await downloadClick(page.getByRole('button',{name:'Download report bundle',exact:true}),'Global report bundle');
 await page.getByRole('button',{name:'Raw',exact:false}).first().click();await downloadClick(page.getByRole('button',{name:'Save stage as JSON',exact:true}),'Pipeline stage');await page.getByLabel('Close stage details').click();
 await page.keyboard.press('Control+k');await page.getByLabel('Search sections and charts').fill('Prediction Timeline');await page.keyboard.press('Enter');await loaded();assert.ok(page.url().endsWith('/timeline'));interactions.push({test:'Command palette keyboard navigation',result:'PASS'});
 await page.locator('.filterbar label').filter({hasText:'Partition'}).locator('select').selectOption('train');assert.ok(await page.getByText('Only test predictions exist.',{exact:false}).count());await page.getByRole('button',{name:'Reset',exact:true}).click();
 await go('patterns');await page.locator('.filterbar label').filter({hasText:'Camera'}).locator('select').selectOption('3');await page.locator('.filterbar label').filter({hasText:'Partition'}).locator('select').selectOption('val');assert.equal(await page.locator('label').filter({hasText:'Series camera'}).locator('option').count(),1);interactions.push({test:'Camera and partition filters narrow observation data',result:'PASS'});
 await go('schema');await page.getByRole('button',{name:/DimCamera/}).first().click();assert.equal(await page.locator('#table-columns h2').innerText(),'DimCamera');interactions.push({test:'Interactive schema table selection',result:'PASS'});
 await go('guide');await page.getByRole('button',{name:'Next step',exact:true}).click();assert.ok(await page.getByText('Step 2 of 6',{exact:true}).count());interactions.push({test:'Guided tutorial stepper',result:'PASS'});
 await page.reload();await loaded();interactions.push({test:'Deep-link page refresh',result:'PASS'});
 assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);
}finally{await writeFile(new URL('qa-browser.json',root),JSON.stringify({routes,downloads,interactions,errors,warnings},null,2));await browser.close();}
console.log(`BROWSER QA: ${routes.length} route/viewport/theme checks, ${downloads.length} download buttons, ${interactions.length} interactions. Zero console errors or warnings.`);
