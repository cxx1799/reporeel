import {test} from 'node:test';import assert from 'node:assert/strict';
import {discoverMedia,GithubClient,limitedBytes,type Snapshot,type SourceDocument} from '../src';
const repo={owner:'acme',name:'demo',url:'https://github.com/acme/demo',commitSha:'a'.repeat(40)} as Snapshot['repository'];
test('README media references resolve relative, HTML and reference links against fixed inventory; external URLs and symlinks never become assets',()=>{
 const tree=['docs/shots/ui.png','docs/demo.gif','media/clip.mp4','docs/logo.png','docs/huge.png','docs/link.png'].map(path=>({path,type:'blob',mode:path.includes('link')?'120000':'100644',size:path.includes('huge')?20_000_000:100}));
 const doc={path:'docs/README.md',category:'readme',text:'![UI](shots/ui.png)\n<img src="demo.gif" alt="实际演示">\n![badge](https://evil.test/a.png)\n![video][demo]\n[demo]: ../media/clip.mp4\n![escape](../../etc/password.png)\n![symlink](link.png)\n![too big](huge.png)'} as SourceDocument;
 const result=discoverMedia(tree,[doc],repo);assert.deepEqual(new Set(result.map(m=>m.path)),new Set(['docs/shots/ui.png','docs/demo.gif','media/clip.mp4']));assert.ok(result.every(m=>m.url.includes('/blob/'+repo.commitSha+'/')));assert.equal(result.find(m=>m.path==='docs/demo.gif')?.description,'实际演示');assert.equal(result.find(m=>m.path==='media/clip.mp4')?.referencedBy?.line,4);
 const absolute=discoverMedia(tree,[{...doc,text:'![UI](https://raw.githubusercontent.com/acme/demo/main/docs/shots/ui.png)\n![No](https://github.com/other/demo/blob/main/docs/demo.gif)'}],repo);assert.equal(absolute.find(m=>m.path==='docs/shots/ui.png')?.referencedBy?.line,1);assert.equal(absolute.find(m=>m.path==='docs/demo.gif')?.referencedBy,undefined);
});
test('binary media transport rejects redirects, credentials and oversized streaming bodies; raw host never receives GitHub token',async()=>{
 let calls=0;const client=new GithubClient(async(url,init)=>{calls++;assert.equal(new Headers(init?.headers).has('Authorization'),false);assert.equal(init?.redirect,'manual');return new Response(new Uint8Array([0xff,0,1]));},'secret-test-token');
 assert.deepEqual(await client.bytes('https://raw.githubusercontent.com/acme/demo/'+repo.commitSha+'/image.png',20),Buffer.from([255,0,1]));await assert.rejects(client.bytes('https://evil.test/a',20));await assert.rejects(client.bytes('https://user:pass@raw.githubusercontent.com/a',20));assert.equal(calls,1);
 await assert.rejects(new GithubClient(async()=>new Response(null,{status:302,headers:{location:'http://127.0.0.1'}})).bytes('https://raw.githubusercontent.com/a',20),/重定向/);
 await assert.rejects(limitedBytes(new Response(new ReadableStream({start(c){c.enqueue(new Uint8Array(21));c.close();}})),20),/上限/);
});
