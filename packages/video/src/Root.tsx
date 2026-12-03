import React from 'react';
import { Composition, registerRoot } from 'remotion';
import { Video } from './Video';
import type { Manifest } from './schema';
const empty:Manifest={schemaVersion:1,title:'RepoReel',revision:1,fps:30,width:1920,height:1080,durationInFrames:30,scenes:[],provenanceLabel:'开发预览'};
function Root(){return <Composition id="RepoReel" component={Video} width={1920} height={1080} fps={30} durationInFrames={30} defaultProps={{manifest:empty}} calculateMetadata={({props})=>({durationInFrames:props.manifest.durationInFrames,fps:props.manifest.fps,width:props.manifest.width,height:props.manifest.height})}/>}
registerRoot(Root);
