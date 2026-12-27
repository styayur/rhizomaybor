const fs=require('fs'),{pathToFileURL}=require('url'),{chromium}=require(process.cwd()+'/node_modules/playwright');
const dest=process.argv[2],dirs=process.argv.slice(3),width=1440,height=900;
(async()=>{
 const {createStaticServer}=await import(pathToFileURL(process.cwd()+'/scripts/serve-static.mjs'));
 const servers=[],browser=await chromium.launch(),all=[];
 try{
 for(const dir of dirs){const s=createStaticServer(dir+'/out');await new Promise(ok=>s.listen(0,'127.0.0.1',ok));servers.push(s)}
 for(let j=0;j<10;j++)for(let k=0;k<dirs.length;k++){
 const i=(j+k)%dirs.length,p=await browser.newPage({viewport:{width,height}}),f=p.frameLocator('[data-testid=site-preview]'),c=await p.context().newCDPSession(p),events=[];
 c.on('Tracing.dataCollected',e=>events.push(...e.value));
 await c.send('Tracing.start',{categories:'devtools.timeline,blink.user_timing,loading,v8',transferMode:'ReportEvents'});
 await p.goto('http://127.0.0.1:'+servers[i].address().port+'/editor/',{waitUntil:'commit'});
 await f.locator('h1').first().waitFor();
 await p.evaluate(()=>{performance.mark('editor-ready',{detail:{}});performance.mark('fonts-'+document.fonts.status)});
 await f.locator('.collection h2').first().click();
 await f.locator('.component-collection.rhizomaybor-editor-active').first().waitFor();
 const timeline=await p.evaluate(()=>{performance.mark('selected');return {resources:performance.getEntriesByType('resource').map(e=>[e.name.split('/').at(-1),e.startTime,e.responseEnd,e.transferSize]),navigation:performance.getEntriesByType('navigation')[0].toJSON(),marks:performance.getEntriesByType('mark').map(e=>[e.name,e.startTime])}});
 const done=new Promise(ok=>c.once('Tracing.tracingComplete',ok));await c.send('Tracing.end');await done;await p.close();
 const start=events.find(e=>e.name==='editor-ready'),end=events.find(e=>e.name==='selected');
 const e=events.filter(e=>e.tid===start.tid&&e.pid===start.pid),clk=e.find(e=>e.name==='EventDispatch'&&e.args.data.type==='click');
 const a=e.filter(v=>v.ts>=start.ts&&v.ts<clk.ts);
 all.push({i,j,ms:(end.ts-start.ts)/1000,pre:(clk.ts-start.ts)/1000,dispatch:clk.dur/1000,after:(end.ts-clk.ts-clk.dur)/1000,timeline,
 raf:a.filter(x=>x.name==='FireAnimationFrame').map(x=>[(x.ts-start.ts)/1000,x.dur]),work:a.filter(x=>x.dur>300).map(x=>[x.name,(x.ts-start.ts)/1000,x.dur,x.args?.data?.url?.split('/').at(-1),x.args?.data?.functionName])});
 fs.writeFileSync(dest+'/startup.json',JSON.stringify(all,null,2));fs.writeFileSync(dest+'/'+i+'-'+j+'.json',JSON.stringify({traceEvents:e}));
 }
 }finally{await browser.close();servers.forEach(s=>s.close())}
})();
