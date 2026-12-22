import { CARDS } from './cards.js';
export const COLORS={R:'Red',Y:'Yellow',B:'Blue'};
export function buildDeck(rng=Math.random) {
  // All 46 modern faces, plus 26 additional ordinary double-row cards.
  const chosen=[...CARDS,...CARDS.slice(0,26)];
  const deck=chosen.map((card,i)=>({...card,uid:i+1}));
  for(let i=deck.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]];}
  return deck;
}
export function deal(n,rng=Math.random) {
  if(![2,3,4].includes(n))throw Error('Choose 2–4 players.');
  const deck=buildDeck(rng), players=Array.from({length:n},()=>[]);
  deck.forEach((c,i)=>players[i%n].push(c));
  return players;
}
// Stack order is newest first. The newest card shows both rows; every older card shows only its bottom row.
export function visibleRows(stack) {
  if(!stack.length)return [];
  return [stack[0].rows[0],stack[0].rows[1],...stack.slice(1).map(c=>c.rows[1])].map((str,r)=>[...str].map((color,c)=>({r,c,color,uid:stack[Math.max(0,r-1)].uid})));
}
const directions=[[1,0],[0,1],[1,1],[1,-1]];
export const key=cell=>cell.r+':'+cell.c;
export function combos(stack) {
  const rows=visibleRows(stack),at=(r,c)=>rows[r]?.[c];
  let found=[];
  for(let r=0;r<rows.length;r++)for(let c=0;c<3;c++){
    const start=at(r,c);if(start.color==='.')continue;
    for(const [dr,dc] of directions){
      if(at(r-dr,c-dc)?.color===start.color)continue;
      let path=[start],i=1;
      while(at(r+i*dr,c+i*dc)?.color===start.color){path.push(at(r+i*dr,c+i*dc));i++;}
      if(path.length>=3)found.push(path);
    }
  }
  return found.sort((a,b)=>b.length-a.length||new Set(b.map(x=>x.uid)).size-new Set(a.map(x=>x.uid)).size);
}
export function validate(stack,path) {
  if(path.length<3)return false;
  const rows=visibleRows(stack),cells=path.map(p=>rows[p.r]?.[p.c]);
  if(cells.some(c=>!c||c.color==='.')||new Set(cells.map(key)).size!==cells.length||cells.some(c=>c.color!==cells[0].color))return false;
  const dr=cells[1].r-cells[0].r,dc=cells[1].c-cells[0].c;
  return (dr!==0||dc!==0)&&Math.abs(dr)<=1&&Math.abs(dc)<=1&&cells.every((c,i)=>i===0||c.r-cells[i-1].r===dr&&c.c-cells[i-1].c===dc);
}
export function claim(stack,path) {
  if(!validate(stack,path))return null;
  const rows=visibleRows(stack);
  const ids=new Set(path.map(p=>rows[p.r][p.c].uid));
  return {won:stack.filter(c=>ids.has(c.uid)),remaining:stack.filter(c=>!ids.has(c.uid)),color:rows[path[0].r][path[0].c].color};
}
