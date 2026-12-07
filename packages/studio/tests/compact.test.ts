import {test} from 'node:test';import assert from 'node:assert/strict';
import {completeNarrationSentences,fitWholeSentences,compactCloudOutline,type Outline} from '../src';
import type {Analysis} from '@reporeel/repository';
const outline:Outline={title:'示例',points:[{id:'a',kind:'intro',title:'用途',summary:'遇到问题？这是核心用途。补充说明。',claimIds:['claim']},{id:'b',kind:'usage',title:'用法',summary:'先处理输入。再查看结果。',claimIds:['claim']},{id:'c',kind:'limits',title:'边界',summary:'运行效果仍需核对。',claimIds:[]}]};
test('sentence fitting preserves complete commands, quotes, opening answers and source bindings',()=>{
 assert.deepEqual(completeNarrationSentences('安装 muse plugins install ./ 并批准插件。然后继续。尾部残句'),['安装 muse plugins install ./ 并批准插件。','然后继续。']);
 assert.deepEqual(completeNarrationSentences('他说“为什么？”然后继续说明。结尾。'),['他说“为什么？”然后继续说明。','结尾。']);
 assert.deepEqual(completeNarrationSentences('这是“未闭合。'),[]);assert.deepEqual(completeNarrationSentences('English sentence. '),['English sentence.']);
 const limit=outline.points[0].summary.indexOf('补充')+'先处理输入。'.length+'运行效果仍需核对。'.length;
 const result=fitWholeSentences(outline,limit)!;assert.ok(result);assert.equal(result.points[0].summary,'遇到问题？这是核心用途。');assert.equal(result.points[1].summary,'先处理输入。');assert.deepEqual(result.points.map(p=>p.claimIds),outline.points.map(p=>p.claimIds));assert.equal(fitWholeSentences(outline,5),null);
 const candidate=structuredClone(outline);candidate.points[1].summary='截断的内容';assert.equal(fitWholeSentences(candidate,limit,outline)!.points[1].summary,'先处理输入。');
});
test('over-budget text can be shortened locally with no key and no model request',async()=>{
 const original=structuredClone(outline);original.points.forEach(p=>p.summary='这是一句完整说明。'.repeat(20));let calls=0;
 const analysis={observations:[{id:'claim',category:'purpose',kind:'fact',text:'原文观察',citations:[]}],unknowns:[]} as unknown as Analysis;
 const result=await compactCloudOutline('/unused-no-settings',analysis,{audience:'developer',targetDurationSeconds:30},original,async()=>{calls++;throw Error('must not call');});
 assert.equal(calls,0);assert.ok(result.points.map(p=>p.summary).join('').length<=150);assert.ok(result.points.every(p=>p.summary.endsWith('。')));assert.ok(original.points.map(p=>p.summary).join('').length>150);
});
