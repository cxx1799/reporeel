export interface ScriptBudget{characters:number;limit:number;overBy:number;targetDurationSeconds:number}
// A conservative editing budget, not a promise of the eventual synthesized audio duration.
export function scriptBudget(parts:string[],targetDurationSeconds:number):ScriptBudget{
 const characters=parts.join('').length,limit=Math.min(1200,targetDurationSeconds*5);
 return {characters,limit,overBy:Math.max(0,characters-limit),targetDurationSeconds};
}
