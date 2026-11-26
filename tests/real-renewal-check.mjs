// Real four-minute refresh against Production media; no routes mocked or clock advanced.
import assert from "node:assert/strict";
import {writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {chromium} from "playwright";
const dir=resolve(process.env.SPARKLAB_FUNCTIONAL_DIR);
const browser=await chromium.launch({headless:true,...(process.platform==="win32"?{channel:"msedge"}:{})});
const context=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:1440,height:1000}});
const page=await context.newPage();
const results=[];
try{
 await page.goto("https://127.0.0.1:3218");
 await page.locator(".service-overview-visual").scrollIntoViewIfNeeded();
 await page.waitForFunction(()=>document.querySelector(".service-overview-visual video")?.readyState>=2);
 await page.locator(".workflow-track").scrollIntoViewIfNeeded();
 await page.waitForFunction(()=>document.querySelector(".workflow-track")?.hasAttribute("data-stack-ready"));
 await page.evaluate(()=>{const t=document.querySelector(".workflow-track");scrollTo({top:t.getBoundingClientRect().top+scrollY+(t.offsetHeight-innerHeight)*.99,behavior:"instant"});});
 await page.waitForFunction(()=>document.querySelector(".project-showreel")?.readyState>=2);
 const selectors=[".project-showreel",".service-overview-visual video"];
 const before=await page.evaluate(selectors=>selectors.map(selector=>{const v=document.querySelector(selector);v.pause();v.currentTime=Math.min(3,v.duration/2);return{selector,url:v.currentSrc,time:v.currentTime};}),selectors);
 assert.ok(before.every(v=>v.url.includes("/storage/v1/object/sign/")),"Both sources must be actual signed Production URLs");
 console.log("Waiting for the real proactive signed-URL refresh interval...");
 await page.waitForFunction(before=>before.every(b=>{const v=document.querySelector(b.selector);return v.currentSrc!==b.url&&v.readyState>=2&&new URL(v.currentSrc).pathname===new URL(b.url).pathname;}),before,{timeout:330000,polling:200});
 for(const old of before){const current=await page.locator(old.selector).evaluate(v=>({time:v.currentTime,muted:v.muted,inline:v.playsInline}));assert.ok(Math.abs(current.time-old.time)<2,"Playback position was reset during real renewal");assert.ok(current.muted&&current.inline);results.push({feature:old.selector,result:"Passed",evidence:{realProductionSignedUrlRenewal:true,clockMocked:false,requestMocked:false,sameObjectPath:true,preservedPosition:true,muted:true,playsInline:true}});}
 console.log("PASS real proactive signed-URL renewal for both videos with position preserved");
}catch(error){results.push({feature:"Real proactive signed-URL renewal",result:"Failed",error:String(error.message).replace(/([?&]token=)[^\s"']+/g,"$1[redacted]")});console.log("FAIL real proactive signed-URL renewal",error.name);process.exitCode=1;}
finally{await browser.close();await writeFile(join(dir,"real-renewal-results.json"),JSON.stringify({results},null,2));}
