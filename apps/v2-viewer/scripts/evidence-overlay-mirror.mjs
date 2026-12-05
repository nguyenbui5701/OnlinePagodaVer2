import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { WebSocket, WebSocketServer } from '../../../packages/v2-live-gateway/node_modules/ws/wrapper.mjs';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, writeFileSync, appendFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { Gateway } from '../../../packages/v2-live-gateway/gateway.mjs';
import { createGatewayServer } from '../../../packages/v2-live-gateway/server.mjs';
import { createIngress } from '../../../packages/v2-live-gateway/ingress.mjs';
import { SettingsStore, PresenceSettingsStore, AudioSettingsStore } from '../../../packages/v2-live-gateway/settings.mjs';
import { liveDefaults } from '../src/live-settings.ts';
import { audioDefaults } from '../src/live-audio-settings.ts';

const out=resolve(process.env.C2_OUTPUT ?? '../../packages/v2-live-gateway/evidence/p10c2');
const viewerPort=+(process.env.V2_VIEWER_PORT ?? 5189);
const gatewayPort=+(process.env.V2_GATEWAY_PORT ?? 5203);
const origin='http://127.0.0.1:'+viewerPort;
const operator=(path,body={})=>fetch('http://127.0.0.1:'+gatewayPort+path,{method:'POST',
  headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
const temp=mkdtempSync(join(tmpdir(),'pagoda-c2-'));
mkdirSync(out,{recursive:true});
const previewBudget = process.argv.includes('--preview-budget');
const log=join(out,previewBudget?'preview-budget.jsonl':'native.jsonl');
writeFileSync(log,'');
const note=(event,fields={})=>appendFileSync(log,JSON.stringify({event,...fields})+'\n');
async function poll(get,label,timeout=20000) {
  const until=Date.now()+timeout;
  while(Date.now()<until) {
    const value=await get();
    if(value) return value;
    await new Promise(resolve=>setTimeout(resolve,90));
  }
  throw Error(label);
}
const errors=[];
let callback,launches=0,stops=0;
const gateway=new Gateway((_,receive)=>{launches++;callback=receive;return ()=>{stops++;};});
const visual=new SettingsStore(join(temp,'visual.json'));
const audio=new AudioSettingsStore(join(temp,'audio.json'));
const presence=new PresenceSettingsStore(join(temp,'presence.json'));
assert.equal(visual.save(1,{...liveDefaults, profile:'quality',tree:'r18a',look:'gold',density:'lush',environment:'on',
  seats:'rings',ambience:'rich',shots:'cinematic',celestial:'full',mountainMist:'subtle',rootMist:'enhanced',seed:9}),undefined);
assert.equal(audio.patch(1,audio.muteFence,{'master.enabled':true,'water.enabled':true,'giftThanks.enabled':true}),undefined);
assert.equal(presence.patch(1,{seatExpiryEnabled:false}),undefined);
const server=createGatewayServer({gateway,settings:visual,audio,presence});
let viewer,browser,edge,relay;
try {
  server.listen(gatewayPort,'127.0.0.1');
  await once(server,'listening');
  viewer=await preview({preview:{host:'127.0.0.1',port:viewerPort,strictPort:true}});
  if (previewBudget) {
    const home=join(temp,'native-browser');
    edge=spawn(process.env.C0_EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
      ['--remote-debugging-port=0','--no-first-run','--no-default-browser-check',
        '--user-data-dir='+home,'about:blank'],{stdio:'ignore',windowsHide:true});
    const port=await poll(async()=>{
      try {return (await readFile(join(home,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0];}
      catch(error) {if(!['ENOENT','EBUSY'].includes(error.code)) throw error;}
    },'native Edge CDP');
    const remote=await fetch('http://127.0.0.1:'+port+'/json/version').then(r=>r.json());
    relay=new WebSocketServer({host:'127.0.0.1',port:0});
    await once(relay,'listening');
    relay.on('connection',client=>{
      const native=new WebSocket(remote.webSocketDebuggerUrl);
      const opened=once(native,'open');
      client.on('message',async data=>{
        const {id,sessionId,method}=JSON.parse(data);
        if(method==='Emulation.setFocusEmulationEnabled') return client.send(JSON.stringify({id,sessionId,result:{}}));
        await opened;
        if(native.readyState===WebSocket.OPEN) native.send(data.toString());
      });
      native.on('message',data=>{if(client.readyState===WebSocket.OPEN) client.send(data.toString());});
      native.on('close',()=>client.close());
      client.on('close',()=>native.close());
    });
    browser=await chromium.connectOverCDP('ws://127.0.0.1:'+relay.address().port);
  } else {
    browser=await chromium.launch({channel:process.env.C2_BROWSER ?? 'msedge',headless:false,
      args:['--disable-features=CalculateNativeWinOcclusion']});
  }
  note('browser',{version:browser.version(),actualObs:false,origin,gatewayPort});
  const base=new Map();
  async function page(name,role,obs=false) {
    const context=await browser.newContext({viewport:{width:720,height:1280}});
    await context.addInitScript(settings=>{
      if(settings.obs) Object.defineProperty(window,'obsstudio',{value:{getControlLevel(fn){fn(0);}}});
      const connect=AudioNode.prototype.connect;
      window.pcm=()=>null;
      AudioNode.prototype.connect=function(target,...args) {
        const result=connect.call(this,target,...args);
        if(target===this.context.destination && window.pcm()===null) {
          const analyser=this.context.createAnalyser(), raw=new Float32Array(1024);
          analyser.fftSize=raw.length; connect.call(this,analyser);
          window.pcm=()=>{analyser.getFloatTimeDomainData(raw);
            return {rms:Math.sqrt(raw.reduce((a,b)=>a+b*b,0)/raw.length),state:this.context.state};};
        }
        return result;
      };
      window.frames=[];
      let previous;
      function measure(){
        const v=window.viewerReport;
        if(v?.renderMs>previous && window.frames.length<2000)
          window.frames.push(v.renderMs-previous);
        if(v?.renderMs!==undefined) previous=v.renderMs;
        requestAnimationFrame(measure);
      }
      requestAnimationFrame(measure);
    },{obs});
    const p=await context.newPage();
    const stats={attach:0,poll:0,mirror:0,voice:0,publish:0,bytes:0,maxBytes:0};
    base.set(name,stats);
    p.on('request',r=>{
      if(r.method()!=='POST' || !r.url().startsWith('http://127.0.0.1:'+gatewayPort+'/')) return;
      const route=new URL(r.url()).pathname;
      if(route==='/presentation') {
        const bytes=r.postDataBuffer()?.length ?? 0;
        stats.publish++;stats.bytes+=bytes;stats.maxBytes=Math.max(stats.maxBytes,bytes);
      }
      if(route==='/attach')stats.attach++;
      if(route==='/poll')stats.poll++;
      if(route==='/mirror')stats.mirror++;
      if(route==='/named-voice')stats.voice++;
    });
    p.on('pageerror',e=>errors.push({name,message:e.message}));
    await p.goto(origin+'/overlay/'+(role?'?role='+role:''));
    return p;
  }
  const read=p=>p.evaluate(()=>{
    const r=window.viewerReport;
    return {role:r?.overlayRole,names:r?.community?.names?.map(n=>n.name)??[],actor:r?.focus?.actorId,
      phase:r?.routeSeconds,position:r?.position,request:r?.focus?.requestId,shown:r?.renderedGiftFocus,
      confirmed:r?.confirmedGiftCount,mode:r?.mode,ack:r?.liveReceipt?.ack,timing:r?.frameTiming,graphics:r?.graphics,
      audio:r?.audio,mirror:r?.mirrorStatus,repo:r?.repoRevision,world:r?.world,pcm:window.pcm(),errors:r?.errors};
  });
  const chrome=await page('directChrome');
  await poll(()=>gateway.overlayReady,'Chrome baseline ownership');
  assert.equal((await read(chrome)).role,'primary');
  const obs=await page('capture',undefined,true);
  await poll(()=>gateway.overlayRole==='capture'&&gateway.overlayReady,'capture priority while offline');
  await poll(async()=> (await read(chrome)).role==='mirror','previous owner mirrors');
  note('chrome-first',{owner:gateway.overlayRole,capture:(await read(obs)).role,mirror:(await read(chrome)).role});
  // A separate Preview never accesses attach, poll or audio.
  const mirror=await page('preview','mirror');
  await poll(async()=> (await read(mirror)).mirror==='FOLLOWING','waiting Preview follows');
  if (previewBudget) {
    await chrome.close();
    await fsPreviewBudget(obs,mirror);
  } else {

  assert.equal((await operator('/operate',{action:'connect',username:'fixture_overlay'})).status,204);
  const room='90028';
  callback({type:'connected',room});
  await obs.bringToFront();
  await obs.locator('#capture').click({force:true});
  const ingress=createIngress((m,done)=>{callback(m);done();return true;},()=>assert.fail('fixture IPC'));
  let seq=20;
  const send=(kind,id,name,fields={})=>{
    const at=Date.now();
    ingress.receive(kind,{common:{roomId:room,msgId:String(++seq),createTime:String(at)},user:{id:String(id),nickname:name},...fields},room,at,at);
    ingress.flush();
  };
  const gift=(id,name)=>send('gift',id,name,{giftId:'1',groupId:String(seq+1),repeatCount:1,repeatEnd:1,gift:{type:1}});
  const seen=async(p,name)=> (await read(p)).names.includes(name);
  send('member',11,'A');
  await poll(()=>gateway.acknowledged===2,'first member ACK');
  await mirror.reload();
  await poll(async()=>await seen(obs,'A') && await seen(mirror,'A'),'prior member reappears in Preview');
  send('member',22,'B'); send('member',33,'C');
  await poll(()=>gateway.presenceApplied?.occupied===3&&gateway.acknowledged===4,'three admitted');
  assert.equal(launches,1);
  note('members',{existing:'A',new:['B','C'],occupied:3,capture:(await read(obs)).names,preview:(await read(mirror)).names});
  const owner=gateway.owner;
  const sourceBegin=Date.now();
  const pushStart={...base.get('capture')};
  const fps=async(p,duration)=>{
    await p.evaluate(()=>window.frames.length=0);
    await new Promise(resolve=>setTimeout(resolve,duration));
    const frames=await p.evaluate(()=>window.frames);
    const times=frames.sort((a,b)=>a-b);return {frames:times.length,p95:times[Math.floor((times.length-1)*.95)]};
  };
  await chrome.close();
  note('with-one-mirror',{native:await fps(obs,2800),capture:(await read(obs)).graphics});
  await mirror.close();
  note('capture-alone',{native:await fps(obs,2800)});
  const second=await page('lateDirect');
  const previewPage=await page('previewAfter','mirror');
  await poll(async()=> (await read(second)).role==='mirror' && (await read(previewPage)).mirror==='FOLLOWING','capture-first order');
  note('capture-first',{capture:(await read(obs)).role,direct:(await read(second)).role,preview:(await read(previewPage)).role});
  await previewPage.bringToFront();
  await poll(async()=>await seen(previewPage,'A'),'late context name');
  const late=await page('lateCapture','primary');
  await poll(async()=> (await read(late)).mirror==='FOLLOWING','late capture follows active session');
  assert.equal(gateway.owner,owner);
  assert.equal(launches,1);
  await late.close();
  await second.close();
  await obs.bringToFront();
  for(const [id,name] of [[11,'A'],[22,'B'],[33,'C']]) gift(id,name);
  const order=[];
  for(const name of ['A','B','C']) {
    const found=await poll(async()=>{
      const [a,b]=await Promise.all([read(obs),read(previewPage)]);
      if(a.shown && a.shown.request===b.request && a.actor===b.actor && a.shown.actorId===b.actor &&
          a.names.includes(name) && b.names.includes(name) && b.mode==='GIFT_FOCUS') return {a,b};
    },'matching Gift Focus '+name,25000);
    order.push({name,request:found.a.request,seat:found.a.shown.seatId,phase:found.a.phase,mirrorPhase:found.b.phase,
      eyeDistance:Math.hypot(...found.a.position.map((v,i)=>v-found.b.position[i])),actor:found.a.actor});
    if(name==='A') {
      await obs.screenshot({path:join(out,'primary.png')});
      await previewPage.screenshot({path:join(out,'mirror.png')});
    }
  }
  await poll(()=>gateway.acknowledged===7,'contiguous gift ACK');
  assert.deepEqual(order.map(g=>g.seat),['seat-1','seat-2','seat-3']);
  const r=await read(obs), m=await read(previewPage);
  assert.equal(m.audio,undefined);assert.equal(m.pcm,null);assert.equal(m.ack,undefined);
  await poll(async()=> (await read(obs)).pcm?.rms>0,'real Web Audio PCM');
  note('gifts',{order,ack:gateway.acknowledged,total:r.confirmed,mirrorTotal:m.confirmed,primaryPcm:r.pcm,
    mirrorPcm:m.pcm,marks:r.audio?.marks?.map(x=>x.event)});
  assert.equal((await operator('/mute-audio')).status,200);
  await poll(async()=> (await read(obs)).pcm?.rms===0,'master mute PCM');
  assert.equal((await operator('/operate',{action:'disconnect'})).status,204);
  await poll(()=>gateway.acknowledged===8,'disconnect ACK');
  await poll(async()=> (await read(previewPage)).names.length===0,'clears old room');
  assert.deepEqual(errors,[]);
  for(const name of ['preview','previewAfter']) {
    const s=base.get(name);
    assert.equal(s.attach+s.poll+s.publish+s.voice,0);
  }
  const saved=await operator('/save-settings',{revision:visual.snapshot.revision,
    settings:{...visual.snapshot.settings,seed:71}});
  assert.equal(saved.status,200);
  assert.equal((await operator('/apply',{revision:visual.snapshot.revision})).status,204);
  await poll(()=>gateway.overlayReady && gateway.appliedRevision===visual.snapshot.revision,'offline Apply ready');
  await poll(async()=> (await read(previewPage)).mirror==='FOLLOWING','Preview follows new layout revision');
  note('apply-recovery',{revision:gateway.appliedRevision,launches});
  note('complete',{execution:r.repo,launches,stops,requests:Object.fromEntries(base),sampleSeconds:(Date.now()-sourceBegin)/1000,
    sampledPrimary:{publish:base.get('capture').publish-pushStart.publish,bytes:base.get('capture').bytes-pushStart.bytes}});
  }
} catch(err) {
  note('failed',{message:err.message,errors,ownerRole:gateway.overlayRole,ack:gateway.acknowledged});
  throw err;
} finally {
  if(edge && browser?.isConnected()) {
    const root=await browser.newBrowserCDPSession();
    await root.send('Browser.close').catch(()=>{});
  }
  await browser?.close();
  if(edge && edge.exitCode===null && edge.signalCode===null) {edge.kill(); await once(edge,'exit');}
  if(relay) await new Promise(done=>relay.close(done));
  await viewer?.close();
  server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
}

async function fsPreviewBudget(primary, mirror) {
  const canvas = page => page.evaluate(()=>{
    const r=window.viewerReport, c=document.querySelector('canvas');
    return {body:[c.width,c.height],css:[c.clientWidth,c.clientHeight],hidden:document.hidden,
      drawn:r.renderMs,phase:r.routeSeconds,revision:r.repoRevision,follower:r.mirrorStatus,errors:r.errors};
  });
  assert.deepEqual((await canvas(primary)).body,[720,1280]);
  assert.deepEqual((await canvas(mirror)).body,[360,640]);
  const cdp=await mirror.context().newCDPSession(mirror);
  await cdp.send('Emulation.setFocusEmulationEnabled',{enabled:false});
  const tabReady=mirror.context().waitForEvent('page');
  await mirror.evaluate(()=>{ window.open('about:blank','_blank'); });
  const tab=await tabReady;
  const measure=async label=>{
    const before=await canvas(mirror);
    await primary.evaluate(()=>window.frames.length=0);
    await mirror.evaluate(()=>window.frames.length=0);
    await new Promise(done=>setTimeout(done,3700));
    const samples=await primary.evaluate(()=>window.frames);
    const times=[...samples].sort((a,b)=>a-b);
    assert(times.length>10,label);
    const mirrorFrames=await mirror.evaluate(()=>window.frames.length);
    const after=await canvas(mirror);
    if(before.hidden) { assert(after.hidden); assert.equal(before.drawn,after.drawn); assert.equal(mirrorFrames,0); }
    else { assert(!after.hidden); assert(after.drawn>before.drawn); assert(mirrorFrames<=32); }
    assert.deepEqual((await canvas(primary)).body,[720,1280]);
    note(label,{preview:after,mirrorFrames,baselineFrames:times.length,p95:times[Math.floor((times.length-1)*.95)],
      primary:await canvas(primary),samples});
  };
  await mirror.bringToFront();
  await poll(async()=> !(await canvas(mirror)).hidden, 'Preview visible');
  await measure('visible');
  await tab.bringToFront();
  const {windowId}=await cdp.send('Browser.getWindowForTarget');
  let minimized=false;
  try { await poll(async()=> (await canvas(mirror)).hidden, 'native Preview hidden',2500); }
  catch {
    await cdp.send('Browser.setWindowBounds',{windowId,bounds:{windowState:'minimized'}});
    minimized=true;
    await poll(async()=> (await canvas(mirror)).hidden, 'native Preview minimized',5000);
  }
  await measure('hidden');
  if(minimized) await cdp.send('Browser.setWindowBounds',{windowId,bounds:{windowState:'normal'}});
  await mirror.bringToFront();
  await poll(async()=> !(await canvas(mirror)).hidden, 'Preview restored');
  await measure('restored');
  assert.deepEqual(errors,[]);
  note('budget-complete',{revision:(await canvas(primary)).revision,owner:gateway.overlayRole,launches});
}
