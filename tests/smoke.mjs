import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';

const html = new URL('../index.html', import.meta.url);
const plain = new URL('../specifications.html', import.meta.url);
const localChrome = process.env.CHROME_PATH || (process.platform === 'win32' && [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
].find(existsSync)) || undefined;
const browser = await chromium.launch({executablePath:localChrome, headless:true,
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  const context = await browser.newContext({ viewport:{width:1000,height:690} });
  const external = [], errors = [];
  await context.route(/^https?:/,r=>{external.push(r.request().url());return r.abort()});
  const page=await context.newPage(); page.setDefaultTimeout(60000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(html.href); await page.waitForFunction(()=>document.querySelectorAll('#facts dd').length>0);
  const cases=['compact','medium','large'], all=[];
  for(const size of cases){
    await page.locator('#sizes [data-value="'+size+'"]').click();
    await page.waitForFunction(s=>document.querySelector('#sizes [data-value="'+s+'"]').getAttribute('aria-pressed')==='true',size);
    const info=await page.evaluate(()=>({
      name:document.querySelector('#facts-title').textContent,
      values:[...document.querySelectorAll('#facts dd')].map(x=>x.textContent),
      verdict:document.querySelector('#verdict').textContent,
    }));
    assert.ok(info.values.length>=7); all.push(info);
  }
  assert.equal(new Set(all.map(x=>x.values[0])).size,3);
  for(const b of await page.locator('#views button').all()){
    await b.click(); assert.equal(await b.getAttribute('aria-pressed'),'true');
  }
  const designs=page.locator('#designs button'); assert.equal(await designs.count(),3);
  for(const b of await designs.all()){
    await b.click(); assert.equal(await b.getAttribute('aria-pressed'),'true');
  }
  await page.locator('[data-action="full"]').click(); await page.locator('#step:not([hidden])').waitFor();
  await page.locator('[data-action="pause"]').click(); assert.match(await page.locator('[data-action="pause"]').innerText(),/Продолжить/);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log('PASS: offline viewer, 3 cabinet sizes, 5 camera positions, 3 designs and demo pause');
  const expected=all.map(x=>[x.name,x.values[0],x.values[4],x.values[5],x.values[6],x.verdict]);
  const fallback=await browser.newContext({javaScriptEnabled:false,viewport:{width:375,height:667}});
  const phone=await fallback.newPage();await phone.goto(plain.href);
  assert.equal(phone.url(),plain.href);
  const rows=await phone.locator('tbody tr').evaluateAll(rows=>rows.map(tr=>[...tr.children].map(td=>td.textContent.trim())));
  assert.deepEqual(rows,expected);
  assert.equal(await phone.locator('html').evaluate(el=>el.scrollWidth<=innerWidth),true);
  await fallback.close();console.log('PASS: all 18 fallback cells match the real viewer; 375px no-script page fits');
  const models = await context.newPage();
  await models.setViewportSize({width:375,height:667});
  models.on('pageerror',e=>errors.push(e.message));
  await models.goto(plain.href);
  await models.getByRole('link',{name:'К сравнению в 3D',exact:true}).click();
  assert.equal(models.url(),new URL('../viewer/index.html',import.meta.url).href);
  assert.equal(await models.locator('svg[role="img"]').count(),3);
  const procedural=await models.locator('#cards article').evaluateAll(els=>els.map(el=>[
    el.querySelector('svg').getAttribute('aria-label'),el.querySelector('p:last-child').className,
  ]));
  for(let i=0;i<all.length;i++){
    assert.equal(procedural[i][0],all[i].name.replace(' корпус','')+': '+all[i].values[0].replaceAll(' x ',' × ')+' мм');
    assert.equal(procedural[i][1],all[i].verdict.startsWith('Проходит')?'yes':'no');
  }
  await models.getByRole('button',{name:'Спереди',exact:true}).click();
  const heights=await models.locator('polygon[data-surface=front]').evaluateAll(els=>els.map(e=>e.getBBox().height));
  assert.equal(heights.length,3);
  assert.ok(heights.every((h,i)=>Math.abs(h-[1780,1830,1970][i]*.094)<.03));
  assert.equal(await models.locator('polygon[data-surface=roof]').count(),0);
  await models.getByRole('button',{name:'Под углом',exact:true}).click();
  assert.equal(await models.locator('polygon[data-surface=right]').count(),3);
  assert.equal(await models.locator('polygon[data-surface=roof]').count(),3);
  await models.getByRole('button',{name:'Сверху',exact:true}).click();
  assert.equal(await models.locator('polygon[data-surface=front]').count(),0);
  await models.getByRole('button',{name:'Справа',exact:true}).click();
  assert.equal(await models.locator('polygon[data-surface=right]').count(),3);
  const yaw=models.locator('#yaw');
  await yaw.focus();await yaw.press('ArrowLeft');
  assert.equal(await yaw.inputValue(),'89');
  assert.equal(await models.getByRole('button',{name:'Справа',exact:true}).getAttribute('aria-pressed'),'false');
  assert.equal(await models.locator('html').evaluate(el=>el.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log('PASS: procedural 3D, public dimensions and fit, equal scale, four views, keyboard rotation, offline 375px');
}finally{await browser.close()}
