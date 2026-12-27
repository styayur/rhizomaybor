const fs=require('fs'),{pathToFileURL}=require('url'),{chromium}=require(process.cwd()+'/node_modules/playwright');
const dest=process.argv[2],dirs=process.argv.slice(3);
(async()=>{
 const {createStaticServer}=await import(pathToFileURL(process.cwd()+'/scripts/serve-static.mjs'));
 const browser=await chromium.launch(),servers=[],all=[];
 try{
 for(const dir of dirs){const s=createStaticServer(dir+'/out');await new Promise(ok=>s.listen(0,'127.0.0.1',ok));servers.push(s)}
 for(let j=0;j<30;j++)for(let k=0;k<dirs.length;k++){
 const i=(j+k)%dirs.length,p=await browser.newPage({viewport:{width:1440,height:900}}),f=p.frameLocator('[data-testid=site-preview]'),c=await p.context().newCDPSession(p);
 const rate=Number(process.env.PROFILE_RATE||1);
 if(rate>1)await c.send('Emulation.setCPUThrottlingRate',{rate});
 let a=performance.now(),events=[],rec=false;
 const emit=process.stderr.write.bind(process.stderr);
 process.stderr.write=(msg,...rest)=>{if(rec&&String(msg).includes('pw:api'))events.push([performance.now()-a,String(msg).replace(/\x1B\[.*?m/g,'').trim()]);return true};
 try{
 await p.goto('http://127.0.0.1:'+servers[i].address().port+'/editor/',{waitUntil:'commit'});
 await f.locator('h1').first().waitFor();
 const ready=performance.now()-a; a=performance.now();rec=true;
 await f.locator('.collection h2').first().click();let click=performance.now()-a;
 await f.locator('.component-collection.rhizomaybor-editor-active').first().waitFor();
 let ms=performance.now()-a;rec=false;
 await p.reload({waitUntil:'commit'});await f.locator('h1').first().waitFor();let reloadTimeline=await p.evaluate(()=>({nav:performance.getEntriesByType('navigation')[0].toJSON(),res:performance.getEntriesByType('resource').map(e=>[e.name.split('/').pop(),e.responseEnd,e.decodedBodySize])}));
 all.push({i,j,rate,ready,ms,click,events,reloadTimeline});fs.writeFileSync(dest,JSON.stringify(all,null,2))
 }finally{process.stderr.write=emit;await p.close()}
 }
 }finally{await browser.close();servers.forEach(s=>s.close())}
})()

