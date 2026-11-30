import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { PerspectiveCamera, Vector3 } from 'three';
import { moonDirection } from '../src/celestial.ts';
import { createRotationRoute } from '../src/cinematic-rotation.ts';

const out = resolve(process.env.C1_OUTPUT ?? '../../packages/v2-live-gateway/evidence/p10c1');
const baselineRoot = resolve(process.env.C1_BASELINE_VIEWER ?? '../../../.p10c0/apps/v2-viewer');
const pinned = '0170657c8798ef022c33c9ff882dfcd272ee1ab2';
const revision = root => execFileSync('git', ['rev-parse','HEAD'], {cwd:root,encoding:'utf8'}).trim();
assert.equal(revision(baselineRoot),pinned);
const app = process.cwd();
const viewport = {width:720,height:1280};
const images = !process.argv.includes('--perf');
const bench = !process.argv.includes('--images');
const shots = { HERO_WIDE:5, COMMUNITY:18, LOW_WATER_KOI:28, AERIAL_RING:42, UNDER_TREE_GOLD:52, FAR_ATMOSPHERE:62 };
const common = { profile:'quality', tree:'r18a', density:'lush', environment:'on', look:'gold', seats:'rings',
  ambience:'rich', shots:'cinematic', seed:'9', inspect:'1', clean:'1', presence:'on', fx:'on' };
const on = { celestial:'full', rootMist:'enhanced', mountainMist:'subtle' };
const receipts = { baseline:pinned, execution:revision(app), viewport, common, shots, runs:{}, errors:[] };
const digest = data => createHash('sha256').update(JSON.stringify(data)).digest('hex');
await mkdir(out,{recursive:true});

const baseline = await preview({root:baselineRoot, configFile:resolve(baselineRoot,'vite.config.ts'),
  preview:{host:'127.0.0.1',port:5198,strictPort:true}});
const candidate = await preview({root:app,preview:{host:'127.0.0.1',port:5199,strictPort:true}});

let browser;
try {
  browser=await chromium.launch({channel:'msedge',headless:false,args:['--disable-features=CalculateNativeWinOcclusion']});
  receipts.browser=browser.version();
  const page=await browser.newPage({viewport,deviceScaleFactor:1});
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const metrics=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(({name,value})=>[name,value]));
  page.on('pageerror', err=>receipts.errors.push(err.message));
  const capture = (name) => page.screenshot({path:resolve(out,name+'.png')});
  async function open(port,settings) {
    await page.goto('http://127.0.0.1:'+port+'/?'+new URLSearchParams({...common,...settings}),{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>!!window.p08Review || window.viewerReport?.errors?.length, null, {timeout:90000});
    assert.deepEqual(await page.evaluate(()=>window.viewerReport.errors),[]);
  }
  async function step(seconds, fixed) {
    const data = await page.evaluate(({seconds,fixed})=>{
      const r=window.p08Review.step(seconds,true,undefined,undefined,undefined,fixed);
      return {revision:r.repoRevision,graphics:r.graphics, asset:r.asset, world:r.world, camera:r.cameraRotation,
        layout:r.lotusLayout?.instances, pondAssets:r.pond?.assets, pair:r.pair, botanicals:r.botanicals,
        target:r.target, position:r.position, fov:r.fov, draw:r.drawCalls, tris:r.trianglesDrawn, points:r.pointsDrawn,
        renderMs:r.renderMs, errors:r.errors, atmosphere:r.atmosphere, bounds:r.terrainBounds, rich:r.richAmbience};
    },{seconds,fixed});
    assert.deepEqual(data.errors,[]);
    const {layout,...report}=data;
    return {...report,layoutSha256:digest(layout ?? [])};
  }

  await open(5198,{});
  const base=await step(0);
  assert.equal(base.revision,pinned);
  assert.equal(base.camera.effective,'cinematic');
  assert.equal(base.world.pond,true);
  const route=base.camera.route.includes('east') ?
    createRotationRoute(new Vector3(),9,1) : createRotationRoute(new Vector3(),9,-1);
  const fixed = t => {
    const pose=route.sample(t);
    return {position:pose.position.toArray(),target:pose.target.toArray(),fov:pose.fov};
  };
  const moonPose=fixed(0);
  const rootPose=fixed(0);
  // A fixed bank-facing inspection pose exercises the ridge mist independently of canopy framing.
  const mountainPose={position:[32,13,34],target:[46,5,-131],fov:47};
  receipts.base=base;
  const sides = [
    ['baseline',5198,{}],
    ['all-on',5199,on],
    ['candidate-off',5199,{}],
  ];
  const baselineImages = new Map();
  for (const [name,port,settings] of sides) {
    await open(port,settings);
    const series=[];
    for(const [shot,time] of Object.entries(shots)) {
      const pose=fixed(time);
      const report=await step(time,pose);
      assert.equal(report.layoutSha256,base.layoutSha256);
      assert.deepEqual(report.pondAssets,base.pondAssets);
      const {loadMs:_load,totalLoadMs:_total,...asset}=report.asset;
      const {loadMs:_baseLoad,totalLoadMs:_baseTotal,...expectedAsset}=base.asset;
      assert.deepEqual(asset,expectedAsset);
      assert.deepEqual(report.pair,base.pair);
      assert.deepEqual(report.botanicals,base.botanicals);
      if (images && name === 'baseline') baselineImages.set(shot,await capture(name+'-'+shot));
      if (images && name === 'all-on') await capture(name+'-'+shot);
      if (images && name === 'candidate-off') {
        const screenshot = shot === 'HERO_WIDE' ? await capture(name+'-'+shot) : await page.screenshot();
        assert(screenshot.equals(baselineImages.get(shot)),'C1 OFF pixel parity for '+shot);
      }
      series.push({shot,time,pose,report});
    }
    receipts.runs[name]={series};
  }

  if (images) {
    for (const [name,settings,time,pose] of [
      ['moon-crescent',{celestial:'crescent'},0,moonPose],
      ['moon-gibbous',{celestial:'gibbous'},0,moonPose],
      ['moon-full',{celestial:'full'},0,moonPose],
      ['roots-existing',{},0,rootPose],
      ['roots-enhanced',{rootMist:'enhanced'},0,rootPose],
      ['mountains-off',{},5,mountainPose],
      ['mountains-subtle',{mountainMist:'subtle'},5,mountainPose],
    ]) {
      await open(5199,settings);
      receipts.runs[name]=await step(time,pose);
      await capture(name);
    }
    receipts.offParity = { identicalPng: [...baselineImages.keys()] };
    await open(5199,{celestial:'full'});
    const translatedPose={...moonPose,position:moonPose.position.map((v,i)=>i===0?v+.65:v),
      target:moonPose.target.map((v,i)=>i===0?v+.65:v)};
    const yawPose={...moonPose,target:moonPose.target.map((v,i)=>i===0?v+3.5:v)};
    const anchoring=[];
    for (const [name,time,pose] of [
      ['moon-full',0,moonPose], ['moon-later',60,moonPose], ['moon-translated',60,translatedPose], ['moon-yaw',60,yawPose],
    ]) {
      await step(time,pose);
      if (name!=='moon-full') await capture(name);
      const camera=new PerspectiveCamera(pose.fov,720/1280,.05,500);
      camera.position.fromArray(pose.position);
      camera.lookAt(new Vector3().fromArray(pose.target));
      camera.updateMatrixWorld();
      const p=camera.position.clone().addScaledVector(moonDirection,120).project(camera);
      anchoring.push({name,time,pose,expectedMoonPx:[(1+p.x)*360,(1-p.y)*640]});
    }
    receipts.anchoring=anchoring;
    await page.route('**/distant_terrain_quality.glb',route=>route.fulfill({status:404}));
    await open(5199,on);
    const missing=await step(0);
    assert.deepEqual(missing.atmosphere.mountainMist,{reason:'TERRAIN_UNAVAILABLE'});
    assert.equal(missing.camera.effective,'hero');
    receipts.fallback=missing;
    await page.unroute('**/distant_terrain_quality.glb');
  }

  if (bench) for (const [name,port,settings] of [sides[0],sides[1],sides[1],sides[0]]) {
    await open(port,settings);
    const samples=[];
    for (const phase of [5,28,42,52,62]) {
      const pose=fixed(phase);
      const start=await metrics();
      const data=await page.evaluate(async ({pose,phase})=>{
        const samples=[];
        const begin=performance.now();
        let previous;
        await new Promise(resolve=>{
          function run(at) {
            const elapsed=at-begin;
            const r=window.p08Review.step(phase+Math.max(0,elapsed)/1000,true,undefined,undefined,undefined,pose);
            if (previous!==undefined && elapsed>=800) samples.push({
              dt:r.renderMs-previous, calls:r.drawCalls, triangles:r.trianglesDrawn, points:r.pointsDrawn,
              heap:performance.memory?.usedJSHeapSize, shaders:r.shaderPrograms, textures:r.textures, geometries:r.geometries,
            });
            previous=r.renderMs;
            if(elapsed < 3500) requestAnimationFrame(run);
            else resolve();
          }
          requestAnimationFrame(run);
        });
        return {phase,samples,errors:window.viewerReport.errors};
      },{pose,phase});
      assert.deepEqual(data.errors,[]);
      const end=await metrics();
      samples.push({...data,rendererTaskMs:(end.TaskDuration-start.TaskDuration)*1000,
        rendererTimeMs:(end.Timestamp-start.Timestamp)*1000,heapBytes:end.JSHeapUsedSize});
    }
    (receipts.runs[name].bench ??= []).push(samples);
  }
  assert.deepEqual(receipts.errors,[]);
} catch (error) {
  receipts.errors.push(String(error));
  throw error;
} finally {
  await writeFile(resolve(out,images&&!bench?'gallery.json':bench&&!images?'benchmark.json':'visual.json'),
    JSON.stringify(receipts,null,2)+'\n');
  await browser?.close();
  baseline.httpServer.close();
  candidate.httpServer.close();
}
