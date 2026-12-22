import {stackRowRefs} from './engine.js';
// With the supplied 825 × 1125 assets, the upper character heads begin
// near 44% of card height. Protect both rows, from 43% downward, and
// keep a 4%-height buffer for card edges and shadows.
export const FIRST_ROW_TOP = .43;
export const SECOND_ROW_TOP = .64;
export const REVEAL_RATIO = 1 - FIRST_ROW_TOP + .04;
// Trio and Wild artwork each expose one bottom matching row. Preserve the row, not decorative spirals.
export const TRIO_REVEAL_RATIO = 1 - SECOND_ROW_TOP + .04;
export const revealRatioFor = card => ['trio','wild'].includes(card.kind) ? TRIO_REVEAL_RATIO : REVEAL_RATIO;
export const COLUMN_CENTERS = [.196,.497,.799];
export const ROW_CENTERS = [.567,.783];
// Keep the newest and next two complete character grids in view where possible.
// The long stack continues to scroll rather than shrinking indefinitely.
export function fitStackWidth(preferred,availableHeight,availableWidth) {
 const max=Math.max(1,Math.min(preferred,availableWidth));
 const min=Math.min(132,max);
 const fit=availableHeight/(1125/825*(1+2*REVEAL_RATIO));
 return Math.max(min,Math.min(max,Math.floor(fit)));
}
// Keep slight paper variation while registering the three columns tightly.
// Moving cards still use the animated flight and slide transitions.
export function poseFor(uid,index,{w,h,step},top=index*step) {
 const angle=((uid*37)%11-5)*.09;
 const dx=((uid*19)%9-4)*w*.001;
 return {left:dx,top,angle,w,h};
}
// The offset is determined by the card BELOW, not the incoming card.
// The preceding card's bottom edge must clear all of the underlying character art.
export function stackPoses(stack,dims) {
 let singleRowCount=0;
 return stack.map((card,index)=>{
  if(index&&revealRatioFor(card)===TRIO_REVEAL_RATIO)singleRowCount++;
  const top=(index-singleRowCount)*dims.step+singleRowCount*dims.h*TRIO_REVEAL_RATIO;
  return poseFor(card.uid,index,dims,top);
 });
}
export function pointOnCard(pose,xFraction,yFraction) {
 const {left,top,angle,w,h}=pose,a=angle*Math.PI/180,x=(xFraction-.5)*w,y=(yFraction-.5)*h;
 return {x:left+w/2+x*Math.cos(a)-y*Math.sin(a),y:top+h/2+x*Math.sin(a)+y*Math.cos(a)};
}
export function visibleCellPoint(stack,cell,dims,refs=stackRowRefs(stack),poses=stackPoses(stack,dims)) {
 const ref=refs[cell.r];
 if(!ref||!stack[ref.index]||cell.c<0||cell.c>2)return null;
 return pointOnCard(poses[ref.index],COLUMN_CENTERS[cell.c],ROW_CENTERS[ref.cardRow]);
}
// Only move the scroll viewport if the selected artwork is actually outside it.
// This keeps the newest card (including its first row and title) in view whenever possible.
export function scrollForRange(current,viewport,top,bottom,margin=12) {
 const low=top-margin,high=bottom+margin;
 if(low>=current&&high<=current+viewport)return current;
 if(high-low>viewport)return Math.max(0,low);
 if(low<current)return Math.max(0,low);
 return Math.max(0,high-viewport);
}
