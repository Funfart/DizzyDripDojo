// Quick Play uses only the original face-down decks; the claimed pile is a score pile.
export const primaryDrawAvailable=player=>player.finished?0:player.deck.length;
export const primaryActiveSeats=players=>players.map((p,i)=>p.finished?-1:i).filter(i=>i>=0);
export function rankPrimaryResults(players){
 if(players.some(p=>!p.finished))return null;
 const order=players.map((p,i)=>({p,i})).sort((a,b)=>b.p.score.points-a.p.score.points||a.p.finishOrder-b.p.finishOrder||a.i-b.i);
 order.forEach(({p},i)=>p.place=i+1);
 return order[0].i;
}
// Called only when the current player's last placed card has had its claim review.
export function completePrimaryTurn(players,current){
 const player=players[current];let finished=null;
 if(!player.finished&&player.deck.length===0){
  player.finishOrder=1+players.filter(p=>p.finished).length;
  player.finished=true;finished=current;
 }
 if(!primaryActiveSeats(players).length)return {finished,next:null,winner:rankPrimaryResults(players)};
 let next=(current+1)%players.length;
 while(players[next].finished)next=(next+1)%players.length;
 return {finished,next,winner:null};
}
