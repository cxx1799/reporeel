import {assertSourcePages} from './source-motion';
import {assessMedia,type Snapshot} from '@reporeel/repository';
import {sceneAssetIds,type Storyboard} from '@reporeel/storyboard';
import {StudioError,type StudioAsset} from './schema';
export function annotateAssets(snapshot:Snapshot,assets:StudioAsset[]):StudioAsset[]{return assets.map(asset=>{if(asset.origin!=='repository')return asset;const evidence=asset.sourcePath?assessMedia(snapshot,asset.sourcePath):{mediaRole:'unknown' as const,roleReason:'缺少原始素材路径。'};return {...asset,mediaRole:evidence.mediaRole,roleReason:evidence.roleReason,...('referenceContext' in evidence?{referenceContext:evidence.referenceContext}:{})};});}
export function eligibleMedia(snapshot:Snapshot,assets:StudioAsset[]){return annotateAssets(snapshot,assets).filter(a=>a.origin!=='repository'||a.mediaRole==='project'&&a.sourceCommitSha===snapshot.repository.commitSha);}
export function assertMediaBindings(snapshot:Snapshot,board:Storyboard,assets:StudioAsset[]){assertSourcePages(snapshot,board);const allowed=new Map(eligibleMedia(snapshot,assets).map(a=>[a.id,a]));for(const scene of board.scenes){for(const assetId of sceneAssetIds(scene)){const expected=allowed.get(assetId),frozen=board.assets.find(a=>a.id===assetId);if(!expected||!frozen||frozen.path!==expected.path||frozen.sourcePath!==expected.sourcePath||frozen.sourceCommitSha!==expected.sourceCommitSha)throw new StudioError('MEDIA_OWNERSHIP','镜头引用了第三方、归属未确认或与来源不一致的素材，不能作为当前项目界面；请重新收集并替换素材。');}}}

export function evidenceCaption(snapshot:Snapshot,asset:StudioAsset){if(asset.origin!=='repository')return '用户提供的图片，未验证对应功能。';const evidence=assessMedia(snapshot,asset.sourcePath??'');return evidence.description.slice(0,100);}
