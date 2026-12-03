import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs/promises';
import { root } from './common';
const directory=path.join(root,'examples/assets');await fs.mkdir(directory,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE??(process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':undefined),headless:true});
try{const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
 await page.goto('http://127.0.0.1:3000',{waitUntil:'networkidle'});
 for(const tab of ['overview','storyboard','pipeline']){await page.getByTestId(`tab-${tab}`).click();await page.screenshot({path:path.join(directory,`${tab}.png`)});}
}finally{await browser.close();}
console.log('Captured three actual RepoReel development-preview screenshots.');
