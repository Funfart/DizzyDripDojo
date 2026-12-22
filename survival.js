// Each player owns only the physical cards in their face-down deck and claimed reserve.
// The stack is shared, and a claimed card moves from the stack into one player's reserve.
export const availableCards = player => player.eliminated ? 0 : player.deck.length + player.won.length;
export const survivingSeats = players => players.map((p,i)=>p.eliminated?-1:i).filter(i=>i>=0);
export function recycleClaimed(player,rng=Math.random) {
 if(player.eliminated || player.deck.length || !player.won.length)return 0;
 const cards=player.won.splice(0);
 for(let i=cards.length-1;i>0;i--){
  const j=Math.floor(rng()*(i+1));[cards[i],cards[j]]=[cards[j],cards[i]];
 }
 player.deck.push(...cards);
 player.recycles=(player.recycles||0)+1;
 return cards.length;
}
// Call only AFTER the final played card has been reviewed. A successful claim
// may replenish the exhausted player before this transition is reached.
export function completeTurn(players,current) {
 const p=players[current];let eliminated=null;
 if(!p.eliminated && availableCards(p)===0){
  p.place=survivingSeats(players).length;
  p.eliminated=true;eliminated=current;
 }
 const survivors=survivingSeats(players);
 if(survivors.length<=1)return {eliminated,next:null,winner:survivors[0]??null};
 let next=(current+1)%players.length;
 while(players[next].eliminated)next=(next+1)%players.length;
 return {eliminated,next,winner:null};
}
// Detect identical post-claim states within an automatic bonus streak.
// The caller ends the streak and rotates seats, preserving every card.
export function automaticStateKey(game){
 const ids=cards=>cards.map(c=>c.uid);
 return JSON.stringify([game.turn,game.plan.kind,game.plan.remaining,ids(game.stack),
  game.players.map(p=>[!!p.eliminated,ids(p.deck),ids(p.won).sort((a,b)=>a-b)])]);
}
export function noteAutomaticState(seen,game){
 const state=automaticStateKey(game),repeat=seen.has(state);
 seen.add(state);
 return repeat;
}
