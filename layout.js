// Visual geometry only. Never participates in card or match rules.
// The supplied 825 × 1125 faces place the second row's head tips near 65%
// of the card height. Reserve a conservative full-row zone from 64% down,
// plus 4% of card height above it for the edge, rotation and shadow.
export const SECOND_ROW_TOP = .64;
export const REVEAL_RATIO = 1 - SECOND_ROW_TOP + .04;
export const COLUMN_CENTERS = [.196,.497,.799];
export const ROW_CENTERS = [.567,.783];
// Keep slight paper variation while registering the three columns tightly.
// Moving cards still use the animated flight and slide transitions.
export function poseFor(uid,index,{w,h,step}) {
 const angle=((uid*37)%11-5)*.09;
 const dx=((uid*19)%9-4)*w*.001;
 return {left:dx,top:index*step,angle,w,h};
}
export function pointOnCard(pose,xFraction,yFraction) {
 const {left,top,angle,w,h}=pose,a=angle*Math.PI/180,x=(xFraction-.5)*w,y=(yFraction-.5)*h;
 return {x:left+w/2+x*Math.cos(a)-y*Math.sin(a),y:top+h/2+x*Math.sin(a)+y*Math.cos(a)};
}
export function visibleCellPoint(stack,cell,dims) {
 const index=Math.max(0,cell.r-1);
 if(!stack[index]||cell.c<0||cell.c>2)return null;
 return pointOnCard(poseFor(stack[index].uid,index,dims),COLUMN_CENTERS[cell.c],ROW_CENTERS[cell.r===0?0:1]);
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
