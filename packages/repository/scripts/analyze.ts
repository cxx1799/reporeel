import fs from 'node:fs/promises';
import path from 'node:path';
import { collectRepository,extractAnalysis,analyzeWithModel,verifySnapshot,verifyAnalysis,markdownReport,RepositoryError } from '../src';
import { analyzeCloudRepository,readCloudSettings,requireCloud } from '../../studio/src/cloud';
import { StudioError } from '../../studio/src/schema';
import { arg,root,writeJson,assertEmptyOutput } from '../../video/scripts/common';
const started=performance.now();
try{
 const url=arg('--url','');if(!url)throw new RepositoryError('INVALID_URL','使用 --url https://github.com/owner/repo 指定公开 GitHub 仓库（不限主语言）。');
 const provider=arg('--provider','bailian');if(!['extractive','openai-compatible','bailian'].includes(provider))throw new RepositoryError('INVALID_PROVIDER','未知分析模式。');
 if(provider!=='extractive'&&!process.argv.includes('--allow-model-call'))throw new RepositoryError('MODEL_OPT_IN','模型调用需显式添加 --allow-model-call；请先确认服务、费用和资料发送范围。');
 if(provider==='bailian')requireCloud(await readCloudSettings(root));
 const output=path.resolve(root,arg('--out','storage/repositories/'+Date.now()));
 if(!output.startsWith(path.join(root,'storage')+path.sep))throw new RepositoryError('INVALID_OUTPUT','输出目录必须位于项目 storage/ 内。');
 const maxFiles=Number(arg('--max-files','18'));const maxTotalBytes=Number(arg('--max-total-bytes','2000000'));
 await assertEmptyOutput(output);
 const snapshot=verifySnapshot(await collectRepository(url,{ref:arg('--ref','')||undefined,subdir:arg('--subdir',''),limits:{maxFiles,maxTotalBytes},onProgress:console.log}));
 await writeJson(path.join(output,'snapshot.json'),snapshot);
 const analysis=verifyAnalysis(provider==='extractive'?extractAnalysis(snapshot):provider==='bailian'?await analyzeCloudRepository(root,snapshot):await analyzeWithModel(snapshot),snapshot);
 await writeJson(path.join(output,'analysis.json'),analysis);
 await fs.writeFile(path.join(output,'analysis.md'),markdownReport(snapshot,analysis));
 await writeJson(path.join(output,'report.json'),{success:true,repository:snapshot.repository.url,commitSha:snapshot.repository.commitSha,provider:analysis.provider,files:snapshot.documents.length,bytes:snapshot.coverage.totalBytes,observations:analysis.observations.length,citations:analysis.observations.reduce((n,o)=>n+o.citations.length,0),seconds:(performance.now()-started)/1000,providerChargeUsd:provider==='extractive'?0:null,execution:'read-only; no repository code executed',reviewRequired:true});
 console.log(`Saved verified analysis to ${path.relative(root,output)}`);
}catch(error){if(error instanceof StudioError)console.error(`${error.code}: ${error.message}`);else if(error instanceof RepositoryError)console.error(`${error.code}: ${error.message}${error.retryAt?' Retry after '+error.retryAt:''}`);else console.error(error instanceof Error?error.message:'分析失败');process.exitCode=1;}
