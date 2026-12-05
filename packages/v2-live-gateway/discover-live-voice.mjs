import { existsSync, readdirSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { probeVoiceDependencies } from './check-live-gtts.mjs';

const root = fileURLToPath(new URL('../../',import.meta.url));
const existing = paths => [...new Set(paths.filter(path => path && existsSync(path)))];
const beneath = (base,...parts) => base ? join(base,...parts) : undefined;
function windowsPackages(localAppData) {
  const packages = beneath(localAppData,'Microsoft','WinGet','Packages');
  if (!packages) return [];
  try {
    return readdirSync(packages).filter(name => /^(Gyan\.FFmpeg|BtbN\.FFmpeg)/i.test(name)).flatMap(name => {
      const dir = join(packages,name);
      return [join(dir,'bin','ffmpeg.exe'), ...readdirSync(dir,{withFileTypes:true})
        .filter(entry=>entry.isDirectory() && /^ffmpeg[-_]/i.test(entry.name))
        .map(entry=>join(dir,entry.name,'bin','ffmpeg.exe'))];
    });
  } catch { return []; }
}

export function discoverVoice(env = process.env, probe = probeVoiceDependencies) {
  if (env.V2_LIVE_GTTS_ENABLED !== undefined && env.V2_LIVE_GTTS_ENABLED !== '1') return {state:'DISABLED'};
  const path = (env.PATH ?? '').split(delimiter).filter(dir => dir && !/WindowsApps[\\/]?$/i.test(dir));
  const venvs = [env.VIRTUAL_ENV, beneath(env.LOCALAPPDATA,'OnlinePagodaV2','voice-venv'),
    beneath(env.TEMP,'onlinepagoda-p10b4b-python'),join(root,'.venv'),join(root,'packages','v2-voice','.venv')];
  const python = env.TTS_PYTHON ? [env.TTS_PYTHON] : existing([
    ...venvs.map(dir=>beneath(dir,'Scripts','python.exe')), ...path.map(dir=>join(dir,'python.exe')),
  ]);
  const ffmpeg = env.FFMPEG_PATH ? [env.FFMPEG_PATH] : existing([
    ...path.map(dir=>join(dir,'ffmpeg.exe')), beneath(env.LOCALAPPDATA,'Microsoft','WinGet','Links','ffmpeg.exe'),
    beneath(env.USERPROFILE,'scoop','apps','ffmpeg','current','bin','ffmpeg.exe'),
    beneath(env.SystemDrive ? env.SystemDrive+'/' : undefined,'ffmpeg','bin','ffmpeg.exe'), ...windowsPackages(env.LOCALAPPDATA),
  ]);
  if (!python.length || !ffmpeg.length) return {state:'MISSING'};
  for (const interpreter of python.slice(0,6)) {
    for (const executable of ffmpeg.slice(0,4)) {
      const result = probe(interpreter,{...env,FFMPEG_PATH:executable});
      if (!result?.gttsReady) break;
      if (result.ffmpegReady) return {state:'READY',python:result.python,ffmpeg:result.ffmpeg};
    }
  }
  return {state:'MISSING'};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(discoverVoice()));
}
