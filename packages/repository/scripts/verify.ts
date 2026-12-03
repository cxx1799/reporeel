import fs from 'node:fs/promises';
import path from 'node:path';
import { verifySnapshot,verifyAnalysis } from '../src';
import { arg,root,within,readJson } from '../../video/scripts/common';
const folder=await within(path.join(root,'storage'),arg('--job','repositories/click'));
const snapshot=verifySnapshot(await readJson(path.join(folder,'snapshot.json')));
const analysis=verifyAnalysis(await readJson(path.join(folder,'analysis.json')),snapshot);
await fs.writeFile(path.join(folder,'verification.json'),JSON.stringify({passed:true,repository:snapshot.repository.url,commitSha:snapshot.repository.commitSha,files:snapshot.documents.length,observations:analysis.observations.length,allCitationsMatchExactSourceLines:true,allUrlsFixedToCommit:true,manualSemanticReviewStillRequired:true},null,2)+'\n');
console.log('Verified snapshot hashes, limits, fixed-commit links and every exact source quotation.');
