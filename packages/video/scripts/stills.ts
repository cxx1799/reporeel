import path from 'node:path';
import fs from 'node:fs/promises';
import { bundle } from '@remotion/bundler';
import { selectComposition,renderStill } from '@remotion/renderer';
import { arg,readJson,root,within } from './common';
import type { Manifest } from '../src/schema';
const folder=await within(path.join(root,'storage'),arg('--job','m1'));
const manifest:Manifest=await readJson(path.join(folder,'manifest.json'));
const serveUrl=await bundle({entryPoint:path.join(root,'packages/video/src/Root.tsx'),publicDir:path.join(folder,'public'),outDir:path.join(folder,'still-bundle')});
const browserExecutable=process.env.BROWSER_EXECUTABLE??(process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':undefined);
const inputProps={manifest};const composition=await selectComposition({serveUrl,id:'RepoReel',inputProps,browserExecutable});
await fs.mkdir(path.join(folder,'stills'),{recursive:true});
for(const scene of manifest.scenes){await renderStill({serveUrl,composition,inputProps,browserExecutable,frame:scene.startFrame+Math.min(60,scene.durationInFrames-1),output:path.join(folder,'stills',`${scene.scene.id}.png`)});console.log(`Still: ${scene.scene.id}`);}
