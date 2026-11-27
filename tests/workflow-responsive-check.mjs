import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {chromium} from "playwright";
const phase=process.env.WORKFLOW_AUDIT_PHASE||"after";
const dir=resolve("test-artifacts/workflow-responsive-20261127");
await mkdir(join(dir,phase),{recursive:true});
const base=process.env.TEST_BASE_URL||"http://127.0.0.1:3220";
const viewports=[{width:320,height:740},{width:375,height:812},{width:390,height:844},{width:430,height:932},{width:768,height:1024},{width:1024,height:768},{width:1280,height:800},{width:1440,height:900},{width:1920,height:1080}];
const browser=await chromium.launch({headless:true,...(process.platform==="win32"?{channel:"msedge"}:{})});
const results=[];
async function progress(page,value){await page.evaluate(value=>{const t=document.querySelector(".workflow-track");scrollTo({top:t.getBoundingClientRect().top+scrollY+(t.offsetHeight-innerHeight)*value,behavior:"instant"});},value);}
async function settle(page){await page.waitForTimeout(420);}
async function measurements(page){return page.evaluate(()=>{
 const t=document.querySelector(".workflow-track"),stack=t.querySelector(".capability-stack");
 return {stacked:t.hasAttribute("data-stack-ready"),trackHeight:t.offsetHeight,scrollDistance:t.offsetHeight-innerHeight,viewportHeight:innerHeight,overflow:document.documentElement.scrollWidth-innerWidth,
  cards:[...stack.children].map(card=>{const s=card.querySelector(".capability-surface"),copy=card.querySelector(".capability-copy"),r=s.getBoundingClientRect(),c=copy.getBoundingClientRect();return{id:card.dataset.processCard,active:card.hasAttribute("data-workflow-active"),width:r.width,height:r.height,left:r.left,top:r.top,bottom:r.bottom,copyClipped:copy.scrollHeight>copy.clientHeight+2||c.top<r.top-1||c.bottom>r.bottom+1,position:getComputedStyle(card).position};})};
 });}
try{
 for(const viewport of viewports){const page=await browser.newPage({viewport,...(viewport.width<500?{isMobile:true,hasTouch:true}:{})});const errors=[];page.on("pageerror",e=>errors.push(e.message));const row={viewport,phase,cards:[],errors};
 try{
  assert.equal((await page.goto(base)).status(),200);
  await page.locator(".workflow-track").scrollIntoViewIfNeeded();await settle(page);
  // Dependency initialization happens only near the section.
  if(phase==="after"||viewport.width>=1024)await page.waitForFunction(()=>document.querySelector(".workflow-track")?.hasAttribute("data-stack-ready"));
  row.geometry=await measurements(page);
  for(let index=0;index<4;index++){
   if(row.geometry.stacked){await progress(page,[.02,.29,.48,.68][index]);await settle(page);}
   else await page.locator(".capability-stack > .capability-card").nth(index).scrollIntoViewIfNeeded();
   if(phase==="after"){await page.waitForFunction(index=>{const c=document.querySelectorAll(".capability-stack > .capability-card")[index],v=c?.querySelector("[data-workflow-visual]");return v&&v.getBoundingClientRect().height>0;},index);await settle(page);}
   row.cards.push(await measurements(page));
   await page.screenshot({path:join(dir,phase,`${viewport.width}-card-${index+1}.png`)});
  }
  if(row.geometry.stacked){
   // RequestAnimationFrame intervals are a local diagnostic, not a hardware FPS guarantee.
   row.frames=await page.evaluate(async()=>{const t=document.querySelector(".workflow-track"),top=t.getBoundingClientRect().top+scrollY,range=t.offsetHeight-innerHeight,intervals=[];let last=performance.now();for(let i=0;i<150;i++){await new Promise(requestAnimationFrame);const now=performance.now();intervals.push(now-last);last=now;const cycle=i<60?i/59:i<120?1-(i-60)/59:(i%2);scrollTo({top:top+range*cycle,behavior:"instant"});}intervals.shift();intervals.sort((a,b)=>a-b);return{samples:intervals.length,p95ms:intervals[Math.floor(intervals.length*.95)],over50ms:intervals.filter(x=>x>50).length,maxMs:Math.max(...intervals)};});
   const indices=[];for(const value of [.02,.29,.48,.68,.99,.68,.48,.29,.02]){await progress(page,value);await settle(page);indices.push(await page.locator(".workflow-track [data-workflow-active]").evaluate(e=>e.dataset.processCard||"showreel"));}row.sequence=indices;
   if(phase==="after")assert.deepEqual(indices,["research","strategy","design","launch","showreel","launch","design","strategy","research"]);
  }
  if(phase==="after"){
   await progress(page,.02);await settle(page);
   const research=page.locator('[data-process-card="research"]');
   const tag=research.getByRole("button",{name:"Market Research",exact:true});if(viewport.width<500)await tag.tap();else await tag.click();
   await research.getByText("Find the gaps and opportunities in the market.",{exact:true}).waitFor();
   await progress(page,.48);await settle(page);
   const design=page.locator('[data-process-card="design"]');
   const slider=design.getByRole("slider");await slider.focus();await slider.press("End");await page.waitForFunction(()=>document.querySelector('[data-process-card="design"] [role="slider"]')?.getAttribute("aria-valuenow")==="40");
   await progress(page,.68);await settle(page);
   const launch=page.locator('[data-process-card="launch"]');await launch.getByRole("button",{name:"Run checks",exact:true}).click();await launch.getByText("All checks passed",{exact:true}).waitFor();
   row.interactiveControls=true;
  }
  if(phase==="after"){await page.evaluate(()=>scrollTo({top:0,behavior:"instant"}));await page.waitForFunction(()=>[...document.querySelectorAll('.workflow-track [class*="visualMount"]')].every(e=>e.hasAttribute("data-visual-paused")));row.offscreenVisualsPaused=true;}
  await page.reload();await page.locator(".workflow-track").scrollIntoViewIfNeeded();await settle(page);
  if(phase==="after"){
   assert.equal(row.geometry.stacked,true);
   assert.ok(row.geometry.overflow<=2,"Horizontal overflow");
   for(let i=0;i<4;i++){const metric=row.cards[i].cards[i];assert.equal(metric.copyClipped,false,`Clipped copy on card ${i+1}`);assert.ok(metric.left>=-1&&metric.left+metric.width<=viewport.width+1,"Card outside viewport");}
   assert.deepEqual(errors,[]);
  }
  row.passed=true;console.log("PASS",phase,viewport.width,`${row.geometry.scrollDistance}px scroll`);
 }catch(error){row.passed=false;row.error=error.message;console.log("FAIL",phase,viewport.width,error.message);if(phase==="after")process.exitCode=1;}
 finally{results.push(row);await page.close();await writeFile(join(dir,`${phase}-results.json`),JSON.stringify(results,null,2));}}
 if(phase==="after"){
  for(const options of [{viewport:{width:1440,height:900},reducedMotion:"reduce"},{viewport:{width:1024,height:500}}]){const p=await browser.newPage(options);try{await p.goto(base);await p.locator(".workflow-track").scrollIntoViewIfNeeded();await settle(p);if(!options.reducedMotion)await p.waitForFunction(()=>document.querySelector(".workflow-track")?.hasAttribute("data-stack-ready"));assert.equal((await measurements(p)).stacked,!options.reducedMotion);if(options.reducedMotion)assert.equal(await p.locator(".capability-card[inert]").count(),0);await p.screenshot({path:join(dir,phase,options.reducedMotion?"reduced-motion.png":"short-landscape.png")});results.push({check:options.reducedMotion?"reduced motion":"short landscape",passed:true});}finally{await p.close();}}
  const p=await browser.newPage({viewport:{width:1440,height:900}});try{await p.goto(base);for(const v of [{width:1440,height:900},{width:390,height:844},{width:1280,height:800},{width:768,height:1024},{width:1920,height:1080}]){await p.setViewportSize(v);await p.locator(".workflow-track").scrollIntoViewIfNeeded();await settle(p);assert.equal((await measurements(p)).stacked,true);}results.push({check:"repeated desktop/mobile/tablet resizing",passed:true});}finally{await p.close();}
  for(const viewport of [{width:1440,height:900},{width:768,height:1024},{width:390,height:844}])for(const route of ["/","/services","/about","/approach","/contact"]){const p=await browser.newPage({viewport});try{assert.equal((await p.goto(base+route)).status(),200);await p.locator("h1").first().waitFor();assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));results.push({check:`public ${viewport.width} ${route}`,passed:true});}finally{await p.close();}}
 }
}finally{await browser.close();await writeFile(join(dir,`${phase}-results.json`),JSON.stringify(results,null,2));}
