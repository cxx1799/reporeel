import type {PreparedScene,SourcePage} from '@reporeel/storyboard';
export function sourceMotionState(item:PreparedScene,frame:number){
 const scene=item.scene;if(scene.layout!=='explainer')throw Error('Expected explainer');const starts=item.motion?.beatFrames??scene.beats.map((_,i)=>Math.floor(i*item.durationInFrames/scene.beats.length));const active=starts.reduce((at,start,i)=>frame>=start?i:at,0),local=Math.max(0,frame-starts[active]),end=starts[active+1]??item.durationInFrames;
 return {active,local,progress:Math.min(1,local/Math.max(1,end-starts[active]))};
}
export function sourceRows(page:SourcePage){let top=0;return page.lines.map((text,i)=>{const cells=[...text].reduce((n,c)=>n+(c.charCodeAt(0)>255?2:1),0),height=Math.max(1,Math.min(4,Math.ceil(cells/75)))*34+4,row={line:page.startLine+i,text,top,height};top+=height;return row;});}
