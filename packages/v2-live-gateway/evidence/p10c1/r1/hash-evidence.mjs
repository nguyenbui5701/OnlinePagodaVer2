import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { relative, resolve } from 'node:path';

const directory = fileURLToPath(new URL('.',import.meta.url));
const root = execFileSync('git',['rev-parse','--show-toplevel'],{cwd:directory,encoding:'utf8'}).trim();
const ref = process.argv[2] ?? '';
const files = readdirSync(directory,{withFileTypes:true}).filter(file=>file.isFile() && file.name!=='sha256.json');
const manifest = files.sort((a,b)=>a.name.localeCompare(b.name)).map(file=>{
  const path=relative(root,resolve(directory,file.name)).replaceAll('\\','/');
  const data=execFileSync('git',['show',ref+':'+path],{cwd:root,maxBuffer:64*1024*1024});
  return { path:file.name, bytes:data.byteLength, sha256:createHash('sha256').update(data).digest('hex') };
});
console.log(JSON.stringify(manifest,null,2));
