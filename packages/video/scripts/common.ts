import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs/promises';
export const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../..');
export function command(program:string,args:string[],timeout=120000):Promise<string>{
 return new Promise((resolve,reject)=>{
  const child=spawn(program,args,{stdio:['ignore','pipe','pipe']});let out='',err='';
  const timer=setTimeout(()=>{child.kill('SIGKILL');reject(new Error(`${program} timed out`));},timeout);
  child.stdout.on('data',d=>{out+=d;});child.stderr.on('data',d=>{err=(err+d).slice(-12000);});
  child.on('error',e=>{clearTimeout(timer);reject(e);});child.on('close',code=>{clearTimeout(timer);code===0?resolve(out):reject(new Error(`${program} failed (${code}): ${err}`));});
 });
}
export const readJson=async(p:string)=>JSON.parse(await fs.readFile(p,'utf8'));
export const writeJson=async(p:string,data:unknown)=>fs.writeFile(p,JSON.stringify(data,null,2)+'\n');
export async function within(base:string,requested:string){
 const resolved=await fs.realpath(path.resolve(base,requested));const safeBase=await fs.realpath(base);
 if(resolved!==safeBase&&!resolved.startsWith(safeBase+path.sep))throw new Error('Input path escapes project directory');
 return resolved;
}
export const arg=(name:string,fallback:string)=>{const i=process.argv.indexOf(name);if(i<0)return fallback;const value=process.argv[i+1];if(!value||value.startsWith('--'))throw new Error(`Missing value for ${name}`);return value;};
export async function assertEmptyOutput(output:string){
 await fs.mkdir(output,{recursive:true});
 if((await fs.readdir(output)).length)throw new Error('Output directory is not empty. Choose a new --out directory; existing work is never overwritten.');
}
