if(!process.argv.includes('--allow-paid-models'))throw new Error('Web smoke tests now call paid cloud models. Configure the cloud provider and pass --allow-paid-models explicitly.');
import { spawn } from 'node:child_process';
import { root } from './test-support';
for(const stage of ['prepare-smoke','render-smoke','inspect-smoke'])await new Promise<void>((resolve,reject)=>{const child=spawn(process.execPath,['--import','tsx',`packages/studio/scripts/${stage}.ts`],{cwd:root,env:process.env,stdio:'inherit'});child.on('error',reject);child.on('exit',code=>code===0?resolve():reject(new Error(`${stage} exited ${code}`)));});
