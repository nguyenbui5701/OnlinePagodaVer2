import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { discoverVoice } from '../discover-live-voice.mjs';

const folder = mkdtempSync(join(tmpdir(),'pagoda-voice-detection-'));
function create(...parts) {
  const file=join(folder,...parts);
  mkdirSync(dirname(file),{recursive:true});
  writeFileSync(file,'');
  return file;
}

test('uses the documented installed venv and WinGet FFmpeg when startup has no overrides',()=>{
  const python=create('OnlinePagodaV2','voice-venv','Scripts','python.exe');
  const ffmpeg=create('Microsoft','WinGet','Packages','Gyan.FFmpeg_fixture','ffmpeg-1','bin','ffmpeg.exe');
  const settings=discoverVoice({LOCALAPPDATA:folder},(actual,env)=>{
    assert.equal(actual,python);
    assert.equal(env.FFMPEG_PATH,ffmpeg);
    return {gttsReady:true,ffmpegReady:true,python,ffmpeg};
  });
  assert.deepEqual(settings,{state:'READY',python,ffmpeg});
});

test('explicit disable bypasses probing, and explicit unavailable dependency uses generic',()=>{
  assert.deepEqual(discoverVoice({V2_LIVE_GTTS_ENABLED:'0'},()=>assert.fail('probe')), {state:'DISABLED'});
  const attempted=[];
  const env={LOCALAPPDATA:folder,TTS_PYTHON:'chosen-python',FFMPEG_PATH:'chosen-ffmpeg'};
  assert.deepEqual(discoverVoice(env,(python,{FFMPEG_PATH})=>{
    attempted.push([python,FFMPEG_PATH]);
    return {gttsReady:true,ffmpegReady:false};
  }),{state:'MISSING'});
  assert.deepEqual(attempted,[['chosen-python','chosen-ffmpeg']]);
});
