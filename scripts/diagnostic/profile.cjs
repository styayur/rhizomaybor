const fs=require('fs'),{pathToFileURL}=require('url'),{chromium}=require(process.cwd()+'/node_modules/playwright');
const root=process.cwd(),dest=process.argv[2],dirs=process.argv.slice(3);
(async()=>{
const {createStaticServer}=await import(pathToFileURL(root+'/scripts/serve-static.mjs'));
const browser=await chromium.launch(),report={browser:browser.version(),node:process.version,time:new Date().toISOString(),builds:[],samples:[]},servers=[];
try{
for(const dir of dirs){
 const server=createStaticServer(dir+'/out');await new Promise(ok=>server.listen(0,'127.0.0.1',ok));servers.push(server);
 report.builds.push({sha:require('child_process').execFileSync('git',['rev-parse','HEAD'],{cwd:dir,encoding:'utf8'}).trim(),html:require('crypto').createHash('sha256').update(fs.readFileSync(dir+'/out/editor/index.html')).digest('hex')});
}
for(let j=0;j<21;j++)for(let k=0;k<dirs.length;k++){
 const i=(k+j)%dirs.length;
 const p=await browser.newPage({viewport:{width:1440,height:900}}), f=p.frameLocator('[data-testid=site-preview]');
 p.setDefaultTimeout(15000);
 let s={i,j};report.samples.push(s);
 try{
 const t=performance.now();await p.goto('http://127.0.0.1:'+servers[i].address().port+'/editor/',{waitUntil:'commit'});await f.locator('h1').first().waitFor();s.ready=performance.now()-t;
 const click=async()=>{const a=performance.now();await f.locator('.collection h2').first().click();s.click=performance.now()-a;await f.locator('.component-collection.rhizomaybor-editor-active').first().waitFor();s.selection=performance.now()-a}
 if(j<20)await click();
 else{
 const c=await p.context().newCDPSession(p),events=[];
 c.on('Tracing.dataCollected',e=>events.push(...e.value));
 await c.send('Profiler.enable');await c.send('Profiler.setSamplingInterval',{interval:150});
 await c.send('Tracing.start',{categories:'devtools.timeline,blink.user_timing,v8,disabled-by-default-devtools.timeline',transferMode:'ReportEvents'});
 await c.send('Profiler.start');
 for(let x=0;x<18;x++){await click();await f.locator('h1').first().click()}
 const {profile}=await c.send('Profiler.stop');fs.writeFileSync(dest+'/'+i+'.cpuprofile',JSON.stringify(profile));
 const done=new Promise(ok=>c.once('Tracing.tracingComplete',ok));await c.send('Tracing.end');await done;
 fs.writeFileSync(dest+'/'+i+'.trace.json',JSON.stringify({traceEvents:events}));
 const sums={};for(const e of events)if(e.dur && ['Layout','UpdateLayoutTree','Paint','PrePaint','EventDispatch','FunctionCall','RunTask'].includes(e.name)){const l=e.name+(e.args.data?.type||'');let a=sums[l]??={n:0,ms:0};a.n++;a.ms+=e.dur/1000}
 s.timing=sums;s.hot=profile.nodes.sort((a,b)=>b.hitCount-a.hitCount).slice(0,30).map(n=>[n.hitCount,n.callFrame.functionName,n.callFrame.url.split('/').pop(),n.callFrame.columnNumber]);
 }
 }catch(e){s.error=String(e)}
 finally{await p.close();fs.writeFileSync(dest+'/profile.json',JSON.stringify(report,null,2))}
}
}finally{await browser.close();servers.forEach(s=>s.close())}
})();
