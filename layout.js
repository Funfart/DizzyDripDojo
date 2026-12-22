// Visual geometry only. Never participates in card or match rules.
export const REVEAL_RATIO = .342;
// Small, deterministic paper offsets keep the stack physical without breaking its columns.
export function poseFor(uid,index,{w,h,step}) {
 const angle=((uid*37)%11-5)*.27;
 const dx=((uid*19)%9-4)*w*.0038;
 return {left:dx,top:index*step,angle,w,h};
}
export function pointOnCard(pose,xFraction,yFraction) {
 const {left,top,angle,w,h}=pose,a=angle*Math.PI/180,x=(xFraction-.5)*w,y=(yFraction-.5)*h;
 return {x:left+w/2+x*Math.cos(a)-y*Math.sin(a),y:top+h/2+x*Math.sin(a)+y*Math.cos(a)};
}
export function visibleCellPoint(stack,cell,dims) {
 const index=Math.max(0,cell.r-1);
 if(!stack[index]||cell.c<0||cell.c>2)return null;
 const x=[.196,.497,.799][cell.c],y=cell.r===0?.567:.783;
 return pointOnCard(poseFor(stack[index].uid,index,dims),x,y);
}
