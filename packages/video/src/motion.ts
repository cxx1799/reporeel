import type {Scene,Caption,MotionTiming} from '@reporeel/storyboard';
type Word={text:string;begin_time:number;end_time:number};
const normalized=(text:string)=>text.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
export function motionTiming(scene:Scene,frames:number,captions:Caption[],words?:Word[],fps=30):MotionTiming|undefined{
 if(scene.layout!=='explainer')return;
 const spoken=words?.map(w=>({text:normalized(w.text),frame:Math.floor(w.begin_time/1000*fps)}))??[];
 const joined=spoken.map(w=>w.text).join('');let approximate=scene.timingBasis==='estimated',sourceCursor=0;
 function align(anchor:string){const needle=normalized(anchor),source=normalized(scene.narration.join('')),at=source.indexOf(needle,sourceCursor);sourceCursor=Math.max(sourceCursor,at+needle.length);
  const occurrence=needle?source.slice(0,Math.max(0,at)).split(needle).length-1:0;
  function findOccurrence(text:string){let position=-1;for(let i=0;i<=occurrence;i++){position=text.indexOf(needle,position+1);if(position<0)break;}return position;}
  const offset=needle?findOccurrence(joined):-1;if(offset>=0){let cursor=0;for(const word of spoken){cursor+=word.text.length;if(cursor>offset)return word.frame;}}
  approximate=true;const inCaptions=needle?findOccurrence(captions.map(c=>normalized(c.text)).join('')):-1;if(inCaptions>=0){let cursor=0;for(const caption of captions){const length=normalized(caption.text).length;if(cursor+length>inCaptions)return Math.round(caption.startFrame+(caption.endFrame-caption.startFrame)*(inCaptions-cursor)/Math.max(1,length));cursor+=length;}}
  return Math.round(Math.max(0,at)/Math.max(1,source.length)*frames);
 }

 const slots=scene.beats.length+(scene.insert?1:0),gap=Math.max(1,Math.min(20,Math.floor(frames/(slots+1))));let last=-gap;
 const bound=(raw:number,index:number)=>{const clipped=Math.max(last+gap,Math.min(frames-1-(slots-1-index)*gap,raw));if(clipped!==raw)approximate=true;last=clipped;return clipped;};
 const beatFrames=scene.beats.map((b,i)=>{const aligned=align(b.anchor);return bound(i===0?0:aligned,i);});
 const insertFrame=scene.insert?bound(align(scene.insert.anchor),scene.beats.length):undefined;
 return {beatFrames,...(insertFrame===undefined?{}:{insertFrame}),alignment:approximate||!words?'approximate':'word-timestamps'};
}
