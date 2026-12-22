// Pure turn-quota rules. A successful claim starts a fresh draw obligation for the SAME player.
export function turnPlan(stackCount,deckCount,{afterClaim=false,opening=false}={}){
 if(!Number.isInteger(stackCount)||stackCount<0||!Number.isInteger(deckCount)||deckCount<0)throw Error('Invalid card count');
 const empty=stackCount===0, target=empty?2:1;
 return {kind:opening?'opening':empty?'rebuild':afterClaim?'bonus':'normal',target,remaining:Math.min(target,deckCount),preclaim:!empty&&!afterClaim&&!opening&&deckCount>0};
}
export function placedCard(plan){
 if(!plan||plan.remaining<1)throw Error('No draw obligation remains');
 return {...plan,remaining:plan.remaining-1,preclaim:false};
}
export function mayClaim(plan,phase){
 return !!plan&&((phase==='ready'&&plan.preclaim)||(phase==='review'&&plan.remaining===0));
}
export function baseInProgress(plan){return !!plan&&['opening','rebuild'].includes(plan.kind)&&plan.remaining>0}
