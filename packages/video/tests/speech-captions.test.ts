import {test} from 'node:test';import assert from 'node:assert/strict';import {speechCaptions} from '../scripts/cosyvoice';
function words(text:string){return Array.from(text).map((text,i)=>({text,begin_index:i,end_index:i+1,begin_time:i*100,end_time:(i+1)*100}));}
test('speech captions preserve every provider character and use readable linguistic boundaries',()=>{
 for(const text of ['你是不是也遇到过A I编码工具一上来就写代码，结果跑偏？Superpowers让智能体先问清需求、分步设计、确认计划，再用子智能体驱动开发。','贡献指南要求A I提交者完整填写模板、查重，并确认问题真实存在。指南自述的拒绝率不是本次测试统计。','文档列出Claude Code、Cursor、Devin C L I、Gemini C L I等十六种环境。作为Pi生态插件，技能目录和扩展路径都在package点json里明确定义。']){
  const parts=speechCaptions(words(text),1000);assert.equal(parts.map(c=>c.text).join(''),text);assert.ok(parts.every(c=>c.text.length<=30&&c.text.trim().length>=6));assert.ok(parts.every(c=>!/^\s*[。！？；，、,.!?]/.test(c.text)));assert.ok(!parts.some(c=>c.text.endsWith('确认计')||c.text==='在。'||/ C$| L$/.test(c.text)));assert.equal(parts[0].startFrame,0);assert.equal(parts.at(-1)!.endFrame,1000);assert.ok(parts.every((c,i)=>c.endFrame>c.startFrame&&(!i||c.startFrame===parts[i-1].endFrame)));
 }
});
test('short complete speech stays valid and provider tokens remain atomic',()=>{
 assert.deepEqual(speechCaptions(words('你好。'),20),[{text:'你好。',startFrame:0,endFrame:20}]);assert.throws(()=>speechCaptions([{...words('a')[0],text:'a'.repeat(31)}],100),/layout/);assert.throws(()=>speechCaptions([],100),/timing|partition/);
});
