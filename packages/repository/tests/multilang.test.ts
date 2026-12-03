import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GithubClient,collectRepository } from '../src/github';
import { extractAnalysis } from '../src/analyze';
import { verifySnapshot,verifyAnalysis } from '../src/report';
import { jsonPropertyLines } from '../src/manifest';
import { generateOutline,generateStoryboard } from '../../studio/src/generate';
const sha='a'.repeat(40);
async function collect(language:string|null,files:Record<string,string>){const client=new GithubClient(async url=>{
 if(url==='https://api.github.com/repos/acme/tool')return Response.json({private:false,language,default_branch:'main',description:null});
 if(url.includes('/commits/'))return Response.json({sha});
 if(url.includes('/git/trees/'))return Response.json({tree:Object.entries(files).map(([path,text])=>({path,type:'blob',mode:'100644',sha:'b'.repeat(40),size:Buffer.byteLength(text)})),truncated:false});
 const name=decodeURIComponent(url.split('/'+sha+'/')[1]);return new Response(files[name]);
 });return verifySnapshot(await collectRepository('https://github.com/acme/tool',{client}));}
const readme=(command:string)=>`# Tool\n\nA small developer tool for processing application messages from the command line.\n\n\`\`\`sh\n${command}\n\`\`\`\n`;
test('JS/TS, Rust, Go and Java analysis produces cited evidence and compatible video storyboards',async()=>{
 for(const [language,files,dependency] of [
  ['TypeScript',{'README.md':readme('npm install demo'),'package.json':JSON.stringify({name:'tool',dependencies:{example:'^1'},engines:{node:'>=22'},scripts:{start:'node src/main.js'}}),'src/main.ts':'export function run(input: string) {\n return input;\n}\n'},true],
  ['Rust',{'README.md':readme('cargo install demo'),'Cargo.toml':'[package]\nname="demo"\nversion="0.1.0"\n[dependencies]\nserde="1"\n','src/main.rs':'fn main() {\n println!("hello");\n}\n'},true],
  ['Go',{'README.md':readme('go install example.com/demo@latest'),'go.mod':'module example.com/demo\n\ngo 1.22\nrequire example.com/library v1.0.0\n','main.go':'package main\nfunc main() {}\n'},true],
  ['Java',{'README.md':readme('mvn package'),'pom.xml':'<project>\n <modelVersion>4.0.0</modelVersion>\n <artifactId>demo</artifactId>\n</project>\n','src/main/java/Demo.java':'public class Demo {\n public static void main(String[] args) {}\n}\n'},false],
 ] as const){const snapshot=await collect(language,files),analysis=verifyAnalysis(extractAnalysis(snapshot),snapshot);assert.ok(analysis.observations.some(o=>o.category==='usage'),language);assert.ok(analysis.observations.some(o=>o.category==='api'&&o.text.includes('源码节选')),language);assert.equal(analysis.observations.some(o=>o.category==='dependency'),dependency,language);assert.ok(!analysis.warnings.some(w=>w.includes('解析器未识别')),language);const options={audience:'developer' as const,targetDurationSeconds:60 as const};const outline=generateOutline(snapshot,analysis,options);const board=generateStoryboard(snapshot,analysis,options,outline,Object.fromEntries(snapshot.documents.map(d=>[d.id,'storage/'+d.id+'.txt'])),2);assert.ok(board.scenes.some(s=>s.layout==='code'),language);assert.equal(board.project.commitSha,sha);}
});
test('documentation-only and unknown source language repositories do not invent parsed APIs',async()=>{
 const docs=await collect(null,{'README':readme('make docs'),'docs/guide.adoc':'This is a collection of documentation for developers.'});const analysis=verifyAnalysis(extractAnalysis(docs),docs);assert.ok(!analysis.observations.some(o=>o.category==='api'));
 const unknown=await collect('NewLanguage',{'README.md':readme('make build'),'src/program.futurelang':'"class Fake: pass"\ncommand run { hello }\n'});const result=verifyAnalysis(extractAnalysis(unknown),unknown);assert.ok(result.observations.some(o=>o.category==='api'&&o.text.includes('不推断顶层定义')));assert.ok(result.observations.every(o=>!o.text.includes('顶层定义：')));
});
test('manifest citation targets the root property, not a nested dependency object',async()=>{
 const text='{\n "metadata": {\n  "dependencies": {"fake":"0"}\n },\n "dependencies": {\n  "real":"1"\n },\n "scripts": {"build":"echo ignored"}\n}';const range=jsonPropertyLines(text,'dependencies')!;assert.equal(range.startLine,5);assert.equal(jsonPropertyLines('{"dependencies":{"real":"1"}}','dependencies')!.startLine,1);
 const snapshot=await collect('JavaScript',{'README.md':readme('npm install tool'),'package.json':text,'examples/web/package.json':'{"dependencies":{"not-main":"9"}}','index.js':'export const main = true;'});const analysis=verifyAnalysis(extractAnalysis(snapshot),snapshot);const dependencies=analysis.observations.filter(o=>o.category==='dependency');assert.ok(dependencies.some(o=>o.text.includes('real')));assert.ok(dependencies.every(o=>!o.text.includes('fake')&&!o.text.includes('not-main')));
});
test('binary unfamiliar files are omitted without rejecting a readable repository',async()=>{
 const snapshot=await collect('C++',{'README.md':readme('cmake .'),'src/main.cpp':'int main() {return 0;}','data.oddformat':'\0binary'});assert.ok(snapshot.coverage.omitted.some(o=>o.reason==='binary'));verifyAnalysis(extractAnalysis(snapshot),snapshot);
});
