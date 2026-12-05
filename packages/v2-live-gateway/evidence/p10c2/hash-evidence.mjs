import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { relative, resolve } from 'node:path';
const dir=fileURLToPath(new URL('.',import.meta.url));
const root=execFileSync('git',['rev-parse','--show-toplevel'],{cwd:dir,encoding:'utf8'}).trim();
const ref=process.argv[2] ?? '';
const files=readdirSync(dir,{recursive:true,withFileTypes:true}).filter(entry=>entry.isFile() && entry.name!=='sha256.json')
  .map(entry=>relative(dir,resolve(entry.parentPath,entry.name)).replaceAll('\\','/')).sort();
console.log(JSON.stringify(files.map(path=>{
  const gitPath=relative(root,resolve(dir,path)).replaceAll('\\','/');
  const data=execFileSync('git',['show',ref+':'+gitPath],{cwd:root,maxBuffer:16*1024*1024});
  return {path,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')};
}),null,2));
