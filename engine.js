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
// Stack order is newest first. Every printed 2×3 character grid stays exposed.
// Trio faces contain just one actual character row, at the bottom of the artwork.
// A wild is a single flexible match row, not six separate characters.
export const WILD='W';
export function stackRowRefs(stack) {
  return stack.flatMap((card,index)=>card.kind==='wild'
    ?[{index,cardRow:1,uid:card.uid,colors:'WWW'}]
    :card.kind==='trio'
      ?[{index,cardRow:1,uid:card.uid,colors:card.rows[0]}]
      :[0,1].map(cardRow=>({index,cardRow,uid:card.uid,colors:card.rows[cardRow]})));
}
export function visibleRows(stack) {
  return stackRowRefs(stack).map(({uid,colors},r)=>[...colors].map((color,c)=>({r,c,color,uid})));
}
const directions=[[1,0],[0,1],[1,1],[1,-1]];
export const key=cell=>cell.r+':'+cell.c;
const natural=cell=>cell.color!==WILD;
const realColor=cell=>Object.hasOwn(COLORS,cell.color);
const matches=(cell,color)=>cell&&(cell.color===color||cell.color===WILD);
// Partial paths are allowed to start on a wild, but may never mix actual colors or reuse a wild card.
export function compatibleCells(cells){
  if(!cells.length||cells.some(c=>!c||(!realColor(c)&&c.color!==WILD)))return false;
  const real=cells.filter(natural),wilds=cells.filter(c=>c.color===WILD);
  return new Set(real.map(c=>c.color)).size<=1&&new Set(wilds.map(c=>c.uid)).size===wilds.length;
}
// A wildcard can fill a missing position only when at least two genuine Driplets match.
export function comboColor(cells){
  if(cells.length<3||!compatibleCells(cells))return null;
  const real=cells.filter(natural);
  return real.length>=2?real[0].color:null;
}
export function combos(stack) {
  const rows=visibleRows(stack),at=(r,c)=>rows[r]?.[c];
  let found=[];
  for(let r=0;r<rows.length;r++)for(let c=0;c<3;c++){
    const start=at(r,c);if(start.color==='.')continue;
    // Enumerate the real target color for wilds. Same maximal-run and tie ordering as ordinary streaks.
    for(const [dr,dc] of directions)for(const color of Object.keys(COLORS)){
      if(!matches(start,color)||matches(at(r-dr,c-dc),color))continue;
      let path=[start],i=1;
      while(matches(at(r+i*dr,c+i*dc),color)){path.push(at(r+i*dr,c+i*dc));i++;}
      if(comboColor(path)===color)found.push(path);
    }
  }
  return found.sort((a,b)=>b.length-a.length||new Set(b.map(x=>x.uid)).size-new Set(a.map(x=>x.uid)).size);
}
export function validate(stack,path) {
  if(path.length<3)return false;
  const rows=visibleRows(stack),cells=path.map(p=>rows[p.r]?.[p.c]);
  if(cells.some(c=>!c)||new Set(cells.map(key)).size!==cells.length||!comboColor(cells))return false;
  const dr=cells[1].r-cells[0].r,dc=cells[1].c-cells[0].c;
  return (dr!==0||dc!==0)&&Math.abs(dr)<=1&&Math.abs(dc)<=1&&cells.every((c,i)=>i===0||c.r-cells[i-1].r===dr&&c.c-cells[i-1].c===dc);
}
export function claim(stack,path) {
  if(!validate(stack,path))return null;
  const rows=visibleRows(stack),cells=path.map(p=>rows[p.r][p.c]);
  const ids=new Set(cells.map(c=>c.uid));
  return {won:stack.filter(c=>ids.has(c.uid)),remaining:stack.filter(c=>!ids.has(c.uid)),color:comboColor(cells),wildCount:cells.filter(c=>c.color===WILD).length};
}
