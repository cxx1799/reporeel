import type {Outline} from './schema';
// Do not split English commands at '.' (e.g. install ./), or cut inside a quotation.
export function completeNarrationSentences(text:string):string[]{
 text=text.trim();
 const result:string[]=[],quotes:string[]=[];let start=0;
 for(let i=0;i<text.length;i++){
  const char=text[i];if(char==='“')quotes.push('”');else if(char==='‘')quotes.push('’');else if(char==='"'){if(quotes.at(-1)==='"')quotes.pop();else quotes.push('"');}else if(char===quotes.at(-1))quotes.pop();
  const terminal=/[。！？]/.test(char)||i===text.length-1&&/[.!?]/.test(char)||i===text.length-1&&/[”’"]/.test(char)&&/[。！？.!?]/.test(text[i-1]??'');
  if(terminal&&!quotes.length){const sentence=text.slice(start,i+1).trim();if(sentence)result.push(sentence);start=i+1;}
 }
 return result;
}
export function fitWholeSentences(outline:Outline,limit:number,fallback?:Outline):Outline|null{
 const sentences=outline.points.map((p,i)=>{const candidates=completeNarrationSentences(p.summary);return candidates.length?candidates:completeNarrationSentences(fallback?.points[i]?.summary??'');});
 if(sentences.some(s=>!s.length))return null;
 // Keep an opening question with its answer, rather than reducing an intro to a rhetorical hook.
 const counts=sentences.map((s,i)=>outline.points[i].kind==='intro'&&/[？?][”’"]?$/.test(s[0])&&s.length>1?2:1);
 let used=sentences.reduce((n,s,i)=>n+s.slice(0,counts[i]).join('').length,0);if(used>limit)return null;
 let changed=true;while(changed){changed=false;for(let i=0;i<sentences.length;i++){const next=sentences[i][counts[i]];if(next&&used+next.length<=limit){used+=next.length;counts[i]++;changed=true;}}}
 return {...outline,points:outline.points.map((p,i)=>({...p,summary:sentences[i].slice(0,counts[i]).join('')}))};
}
