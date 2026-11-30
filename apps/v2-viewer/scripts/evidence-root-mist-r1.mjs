import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { Vector3 } from 'three';
import { createRotationRoute } from '../src/cinematic-rotation.ts';

const out = resolve(process.env.C1_R1_OUTPUT ?? '../../packages/v2-live-gateway/evidence/p10c1/r1');
const baseApp = resolve(process.env.C1_R1_BASE_VIEWER ?? '../../../.p10c1-r1-base/apps/v2-viewer');
const base = '678704a59fc71b7722ca6248131f5fc2d5684eda';
assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:baseApp,encoding:'utf8'}).trim(),base);
const app = process.cwd();
const execution = execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const settings = {profile:'quality',tree:'r18a',density:'lush',look:'gold',environment:'on',seats:'rings',ambience:'rich',
  shots:'cinematic',seed:'9',clean:'1',fx:'on',celestial:'full',mountainMist:'subtle',presence:'on'};
const viewport = {width:720,height:1280};
const phases = {HERO_WIDE:0,UNDER_TREE_GOLD:49};
const mode = process.argv[2] ?? 'compare';
assert(['compare','perf','video'].includes(mode));
const receipt = {base,execution,settings,viewport,mode,results:{},errors:[]};
const digest = input => createHash('sha256').update(input).digest('hex');
mkdirSync(out,{recursive:true});
const serve = (root,port) => preview({root,configFile:resolve(root,'vite.config.ts'),
  preview:{host:'127.0.0.1',port,strictPort:true}});

let baseline,candidate,browser;
try {
  baseline=await serve(baseApp,5198);
  candidate=await serve(app,5199);
  browser=await chromium.launch({channel:'msedge',headless:false,args:['--disable-features=CalculateNativeWinOcclusion']});
  receipt.browser=browser.version();
  const page=await browser.newPage({viewport,deviceScaleFactor:1});
  page.on('pageerror',error=>receipt.errors.push(error.message));
  const capture = name => page.screenshot({path:resolve(out,name+'.png')});
  async function open(port,rootMist,manual=true) {
    await page.goto('http://127.0.0.1:'+port+'/?'+new URLSearchParams({...settings,rootMist,...(manual && {inspect:'1'})}),
      {waitUntil:'domcontentloaded'});
    await page.waitForFunction(manual
      ? ()=>!!window.p08Review || window.viewerReport?.errors?.length
      : ()=>window.viewerReport?.drawCalls > 0 || window.viewerReport?.errors?.length,
      null,{timeout:60000});
    assert.deepEqual(await page.evaluate(()=>window.viewerReport.errors),[]);
  }
  async function step(phase,pose) {
    const data=await page.evaluate(({phase,pose})=>{
      const r=window.p08Review.step(phase,true,undefined,undefined,undefined,pose);
      return {revision:r.repoRevision,graphics:r.graphics,tree:r.asset.sha256,pond:r.pond.assets,
        layout:r.lotusLayout.instances, camera:r.cameraRotation, position:r.position,target:r.target,fov:r.fov,
        root:r.atmosphere.rootMist, calls:r.drawCalls, triangles:r.trianglesDrawn, points:r.pointsDrawn,
        appearance:r.appearance,errors:r.errors};
    },{phase,pose});
    assert.deepEqual(data.errors,[]);
    const {layout,...report}=data;
    return {...report,layoutSha256:digest(JSON.stringify(layout))};
  }

  await open(5198,'enhanced');
  const first=await step(0);
  assert.equal(first.revision,base);
  assert.equal(first.camera.effective,'cinematic');
  receipt.graphics=first.graphics;
  const side=first.camera.route.includes('east') ? 1 : -1;
  const route=createRotationRoute(new Vector3(),9,side);
  const poseAt=t=>{
    const {position,target,fov}=route.sample(t);
    return {position:position.toArray(),target:target.toArray(),fov};
  };
  const pairs=[['existing',5198,'existing'],['reviewed',5198,'enhanced'],
    ['refined',5199,'enhanced'],['candidate-existing',5199,'existing']];

  if(mode==='compare') for(const [name,port,variant] of pairs) {
    await open(port,variant);
    const shots={};
    for(const [shot,time] of Object.entries(phases)) {
      const pose=poseAt(time), r=await step(time,pose);
      assert.equal(r.revision,port===5198?base:execution);
      assert.equal(r.layoutSha256,first.layoutSha256);
      assert.equal(r.tree,first.tree);
      assert.deepEqual(r.pond,first.pond);
      const png=await capture(name+'-'+shot);
      shots[shot]={time,pose,...r,pngSha256:digest(png)};
    }
    receipt.results[name]=shots;
  }
  if(mode==='compare') for(const shot of Object.keys(phases)) {
    const {existing,reviewed,refined,'candidate-existing':off}=receipt.results;
    assert.equal(existing[shot].pngSha256,off[shot].pngSha256);
    assert.deepEqual(existing[shot].appearance,reviewed[shot].appearance);
    assert.deepEqual(reviewed[shot].appearance,refined[shot].appearance);
    assert.notEqual(reviewed[shot].pngSha256,refined[shot].pngSha256);
    const counters=r=>[r.calls,r.triangles,r.points];
    assert.deepEqual(counters(reviewed[shot]),counters(refined[shot]));
    assert.equal(refined[shot].root.added,12);
  }
  if(mode==='compare') {
    await open(5199,'enhanced');
    const pose=poseAt(0);
    await step(0,pose); await capture('drift-start');
    await step(10,pose); await capture('drift-end');
  }
  if(mode==='perf') {
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Performance.enable');
    const metrics=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(({name,value})=>[name,value]));
    const sequence=[pairs[1],pairs[2],pairs[2],pairs[1]];
    for(const [name,port,variant] of sequence) {
      await open(port,variant);
      const windows=[];
      for(const [shot,phase] of Object.entries(phases)) {
        const pose=poseAt(phase), before=await metrics();
        const samples=await page.evaluate(async ({phase,pose})=>{
          const samples=[];
          let start, previous;
          await new Promise(resolve=>{
            function frame(now) {
              start??=now;
              const dt=now-start;
              const r=window.p08Review.step(phase+dt/1000,true,undefined,undefined,undefined,pose);
              if(previous!==undefined && dt>=1000) samples.push({ms:r.renderMs-previous,calls:r.drawCalls,
                triangles:r.trianglesDrawn,points:r.pointsDrawn});
              previous=r.renderMs;
              if(dt<5500) requestAnimationFrame(frame);
              else resolve();
            }
            requestAnimationFrame(frame);
          });
          return samples;
        },{phase,pose});
        const after=await metrics();
        assert.deepEqual(await page.evaluate(()=>window.viewerReport.errors),[]);
        windows.push({shot,phase,pose,samples,threadTaskMs:(after.TaskDuration-before.TaskDuration)*1000,
          wallMs:(after.Timestamp-before.Timestamp)*1000,heapBytes:after.JSHeapUsedSize});
      }
      (receipt.results[name]??=[]).push(...windows);
    }
  }
  if(mode==='video') {
    await open(5199,'enhanced',false);
    const data=await page.evaluate(async()=>{
      const trace=[];
      const start=performance.now();
      const stream=document.querySelector('canvas').captureStream(20);
      const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:1_500_000});
      const chunks=[];
      recorder.ondataavailable=event=>chunks.push(event.data);
      const encoded=new Promise(resolve=>{
        recorder.onstop=()=>{
          stream.getTracks().forEach(track=>track.stop());
          const reader=new FileReader();
          reader.onload=()=>resolve(String(reader.result).split(',')[1]);
          reader.readAsDataURL(new Blob(chunks,{type:recorder.mimeType}));
        };
      });
      recorder.start(1000);
      await new Promise(resolve=>{
        function frame(now) {
          const r=window.viewerReport;
          if(r.renderMs!==trace.at(-1)?.renderMs) trace.push({renderMs:r.renderMs,phase:r.routeSeconds,
            position:r.position,target:r.target,shot:r.shot});
          if(now-start<16700) requestAnimationFrame(frame);
          else resolve();
        }
        requestAnimationFrame(frame);
      });
      recorder.stop();
      return {encoded:await encoded,trace,errors:window.viewerReport.errors};
    });
    assert.deepEqual(data.errors,[]);
    const source=resolve(mkdtempSync(resolve(tmpdir(),'pagoda-c1-r1-')),'mist.webm');
    writeFileSync(source,Buffer.from(data.encoded,'base64'));
    const target=resolve(out,'root-mist-motion.mp4');
    execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',source,
      '-c:v','libx264','-crf','28','-pix_fmt','yuv420p',target],{stdio:'inherit'});
    const {streams:[video]}=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0',
      '-show_entries','stream=width,height,duration','-of','json',target],{encoding:'utf8'}));
    assert.deepEqual([video.width,video.height],[720,1280]);
    assert(Number(video.duration)>15);
    receipt.results={video,trace:data.trace};
  }
  assert.deepEqual(receipt.errors,[]);
} catch(error) {
  receipt.errors.push(String(error));
  throw error;
} finally {
  writeFileSync(resolve(out,mode+'.json'),JSON.stringify(receipt,null,2)+'\n');
  await browser?.close();
  baseline?.httpServer.close();
  candidate?.httpServer.close();
}
