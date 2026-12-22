import {CARDS} from './cards.js';
import {deal,visibleRows,stackRowRefs,combos,claim,validate,key,COLORS,WILD,wildColorFor,cellMatchColor,compatibleCells} from './engine.js';
import {availableCards,survivingSeats,recycleClaimed,completeTurn,noteAutomaticState} from './survival.js';
import {turnPlan,placedCard,mayClaim,baseInProgress} from './turn.js';
import {REWARDS,careerProgress,loadCareer,saveCareer,matchStats,scoreClaim,settleCareer,equipReward,DEFAULT_POINT_CAP,normalizePointCap,reachedPointCap,assignCapPlacements} from './career.js';
import {primaryDrawAvailable,primaryActiveSeats,completePrimaryTurn} from './quick.js';
import {createMusicController} from './music.js';
import {REVEAL_RATIO,poseFor,stackPoses,visibleCellPoint,COLUMN_CENTERS,ROW_CENTERS,scrollForRange,fitStackWidth} from './layout.js';

const $=id=>document.getElementById(id), back='assets/back.png';
const names=['You','Blue','Red','Yellow'], avatars=['#e7d831','#80abd5','#ed5d68','#e6d52c'];
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let cfg={players:4,mode:'easy',gameType:'career',pointCap:DEFAULT_POINT_CAP}, draft={...cfg}, game=null, epoch=0, path=[], pointer=false, lastPointer=null, handDrag=null, sound=false, audio, toastTimer, claimPopTimer, resultTimer, aiTimer, busy=false, autoStates=new Set();
const nap=(ms)=>new Promise(r=>setTimeout(r,reduced?Math.min(ms,50):ms));
const modeInfo={easy:['Easy','Auto match','#8dc9a1'],normal:['Normal','Draw to connect','#f4cc49'],hard:['Hard','Sharper AI','#ec6c71']};
const active=()=>game?.players[game.turn], human=()=>game?.turn===0;
const depletionMode=()=>cfg.gameType==='depletion';
const drawAvailable=p=>depletionMode()?primaryDrawAvailable(p):availableCards(p);
let musicController=null;
function syncMusic(gesture=false){musicController?.sync({active:!!game&&game.phase!=='over',visible:!document.hidden},gesture)}
const interactive=()=>game&&!busy&&human()&&cfg.mode!=='easy'&&mayClaim(game.plan,game.phase);
let careerStorage;
try{careerStorage=window.localStorage}catch{}
let {profile:careerProfile,persistent:careerPersistent}=loadCareer(careerStorage);
const number=n=>n.toLocaleString();
function persistCareer(){
 // Unreadable or unknown profiles are left untouched rather than overwritten.
 if(careerPersistent)careerPersistent=saveCareer(careerStorage,careerProfile);
}
function updateCareer(){
 const p=careerProgress(careerProfile.xp),stats=game?.players[0].score;
 $('game-type').textContent=cfg.gameType==='career'?'CAREER':depletionMode()?'QUICK PLAY':'POINT RACE';
 $('career-level').textContent='Lvl '+p.level+' · '+p.belt.name;
 $('career-xp-fill').style.width=p.inLevel+'%';
 $('career-xp-label').textContent=number(p.inLevel)+' / 100 XP · '+number(careerProfile.points)+' career pts'+(game&&cfg.gameType==='career'&&!game.careerAward&&stats.xp?' · +'+number(stats.xp)+' pending XP':'');
 $('career-pending').textContent=number(stats?.points||0)+(depletionMode()?' match pts':' / '+cfg.pointCap+' pts');
 $('point-target').textContent=depletionMode()?'Highest score after all decks are empty':number(cfg.pointCap)+' pts to win';
 if(!$('career-modal').hidden)renderCareerPanel();
}
function renderCareerPanel(){
 const p=careerProfile,progress=careerProgress(p.xp),belt=progress.belt;
 const activeRun=game&&cfg.gameType==='career'&&!game.careerAward&&game.phase!=='over';
 const current=game?.players[0].score;
 const history=p.history.map(h=>'<div class="career-history-row"><span><strong>'+(h.place===1?'Victory':'Place '+h.place+' of '+h.players)+' · '+modeInfo[h.difficulty][0]+'</strong><small>'+new Date(h.date).toLocaleDateString()+' · '+h.sets+' sets · '+(h.scoredCards??h.cards)+' scoring cards</small></span><span>+'+number(h.points)+' pts<br><small>+'+number(h.xp)+' XP</small></span></div>').join('');
 const tiles=REWARDS.map(r=>{
  const earned=p.unlocked.includes(r.id),equipped=p.equipped===r.id;
  return '<button class="reward-tile'+(earned?' unlocked':'')+(equipped?' equipped':'')+'" data-reward="'+r.id+'" '+(earned?'aria-pressed="'+equipped+'"':'disabled')+'><span class="reward-icon">'+(earned?r.icon:'·')+'</span><span><b>'+r.name+'</b><small>'+(equipped?'Equipped · tap to remove':earned?'Unlocked · tap to equip':r.desc)+'</small></span></button>';
 }).join('');
 $('career-content').innerHTML='<div class="profile-banner"><div class="belt-medal" style="--belt:'+belt.color+';--belt-ink:'+belt.ink+'">'+progress.level+'</div><div><strong>Level '+progress.level+' · '+belt.name+'</strong><div class="career-xp" role="progressbar" aria-label="XP to next level" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+progress.inLevel+'"><span style="width:'+progress.inLevel+'%"></span></div><small>'+number(p.xp)+' total XP · '+(100-progress.inLevel)+' XP to Level '+(progress.level+1)+'</small></div></div>'+
  '<div class="profile-stats">'+[['Career pts',p.points],['Matches',p.matches],['Wins',p.wins],['Scored sets',p.sets]].map(([name,value])=>'<div class="profile-stat"><b>'+number(value)+'</b><small>'+name+'</small></div>').join('')+'</div>'+
  (activeRun?'<p class="career-note"><b>Current run:</b> '+number(current.points)+' / '+cfg.pointCap+' pts · '+number(current.xp)+' claim XP pending. Bank your rewards by finishing your run (win, match ends at the point cap, or forfeit through deck exhaustion).</p>':'')+
  '<div class="career-section"><h3>Reward collection <span>'+p.unlocked.length+' / '+REWARDS.length+' unlocked</span></h3><div class="reward-grid">'+tiles+'</div></div>'+
  '<div class="career-section"><h3>Recent matches <span>Last 20</span></h3><div class="career-history">'+(history||'<div class="career-empty">Complete a Career match to start your record.</div>')+'</div></div>'+
  '<div class="career-section"><h3>How points & XP work</h3><div class="career-rules"><ul><li>+10 match points and +5 XP per physical card successfully claimed, including recycled cards. No extra points or XP for longer character lines.</li><li>First to the chosen point cap wins, or the last player standing wins if opponents forfeit first. Points stop at the cap; excess claimed cards stay in the reserve.</li><li>Finish a Career run: +10 XP. Win: an additional +100 points and +50 XP.</li><li>100 XP per level. Belts and badges are cosmetic; select an earned reward to equip it on your seat.</li></ul>Point Race and deck-depletion Quick Play show match points but do not earn career progress. Career points are separate from the match-winning score.</div></div>'+
  '<p class="career-note" id="storage-status">'+(careerPersistent?'Career progress is saved locally in this browser.':'Local storage is unavailable or unreadable. Progress is session-only; existing data is not overwritten.')+'</p>';
}
function openCareer(){
 $('career-modal').hidden=false;renderCareerPanel();
}
function bankCareer(){
 const p=game.players[0];
 if(cfg.gameType!=='career'||game.careerAward||!p.place)return;
 const result=settleCareer(careerProfile,{id:game.id,gameType:cfg.gameType,place:p.place,players:cfg.players,difficulty:cfg.mode,date:new Date().toISOString(),stats:p.score,recycles:p.recycles,finishReason:p.eliminated?'forfeit':game.finishReason,pointCap:cfg.pointCap});
 if(!result.award)return;
 careerProfile=result.profile;game.careerAward=result.award;persistCareer();
}
const label=(c)=>c===WILD?'Wild':COLORS[c]||'';
function ping(type='draw'){
 if(!sound)return; try{audio??=new(window.AudioContext||window.webkitAudioContext)();audio.resume();let o=audio.createOscillator(),g=audio.createGain();o.type='sine';o.frequency.setValueAtTime(type==='claim'?660:440,audio.currentTime);o.frequency.exponentialRampToValueAtTime(type==='claim'?880:310,audio.currentTime+.13);g.gain.setValueAtTime(.08,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.16);o.connect(g).connect(audio.destination);o.start();o.stop(audio.currentTime+.17)}catch{}
}
function toast(msg){clearTimeout(toastTimer);$('toast').textContent=msg;$('toast').classList.add('show');toastTimer=setTimeout(()=>$('toast').classList.remove('show'),1800);}
// Feedback is independent of card geometry and never blocks input or creates extra claims.
function hideClaimPop(){
 clearTimeout(claimPopTimer);const pop=$('claim-pop');pop.hidden=true;pop.classList.remove('show');
}
function showClaimPop(player,result,earned,winning=false){
 hideClaimPop();
 const pop=$('claim-pop');
 pop.style.setProperty('--claim-color',({R:'#ef4056',Y:'#f5db30',B:'#79a9d4'})[result.color]||'#aaa0f8');
 $('claim-pop-title').textContent=winning?(player===0?'You reached the target!':names[player]+' reached the target!'):(player===0?'Combo claimed!':names[player]+' claimed a combo!');
 $('claim-pop-detail').textContent=result.won.length+' card'+(result.won.length===1?'':'s')+' · '+(earned.points?'+'+number(earned.points)+' pts':'No new points');
 pop.hidden=false;void pop.offsetWidth;pop.classList.add('show');
 claimPopTimer=setTimeout(hideClaimPop,1350);
}
// Card motions use physical card geometry, rather than scaled thumbnail approximations.
function flight(src,from,to,duration=500,opts={}){
 if(!from||!to||reduced)return Promise.resolve();
 const node=document.createElement('div');node.className='flight';node.setAttribute('aria-hidden','true');
 const inner=document.createElement('div');inner.className='flight-inner';
 const img=document.createElement('img');img.src=src;img.alt='';img.className='flight-face';inner.append(img);
 if(opts.reveal){const face=document.createElement('img');face.src=opts.reveal;face.alt='';face.className='flight-face flip-face';inner.append(face);}
 node.append(inner);document.body.append(node);
 const ratio=825/1125, size=r=>Math.max(20,Math.min(r.width,r.height*ratio));
 const w=size(from), h=w/ratio, targetW=size(to),scale=targetW/w;
 const sx=from.left+from.width/2,sy=from.top+from.height/2,ex=to.left+to.width/2,ey=to.top+to.height/2;
 const dx=ex-sx,dy=ey-sy, start=opts.startAngle??from.angle??0,end=opts.endAngle??to.angle??0;
 const bend=opts.bend??Math.min(45,Math.max(12,Math.abs(dx)*.11));
 const mid=(start+end)/2+(dx>0?7:-7);
 node.style.cssText='left:'+(sx-w/2)+'px;top:'+(sy-h/2)+'px;width:'+w+'px;height:'+h+'px';
 const animation=node.animate([
   {transform:'translate(0px,0px) rotate('+start+'deg) scale(1)',filter:'drop-shadow(0px 2px 2px #251d3850)',offset:0},
   {transform:'translate('+(dx*.48)+'px,'+(dy*.48-bend)+'px) rotate('+mid+'deg) scale('+((1+scale)/2*1.035)+')',filter:'drop-shadow(4px 13px 10px #251d3840)',offset:.48},
   {transform:'translate('+(dx*.96)+'px,'+(dy*.96-3)+'px) rotate('+end+'deg) scale('+(scale*1.014)+')',filter:'drop-shadow(2px 5px 3px #251d3850)',offset:.9},
   {transform:'translate('+dx+'px,'+dy+'px) rotate('+end+'deg) scale('+scale+')',filter:'drop-shadow(1px 2px 2px #251d3850)',offset:1}
 ],{duration,easing:'cubic-bezier(.28,.65,.16,1)',fill:'forwards'});
 if(opts.reveal)inner.animate([{transform:'rotateY(0deg)',offset:0},{transform:'rotateY(0deg)',offset:.30},{transform:'rotateY(180deg)',offset:.78},{transform:'rotateY(180deg)',offset:1}],{duration,easing:'ease-in-out',fill:'forwards'});
 return animation.finished.catch(()=>{}).then(()=>node.remove());
}
function physicalRect(el,angle=0){
 if(!el)return null;const r=el.getBoundingClientRect(),w=el.offsetWidth||r.width,h=el.offsetHeight||r.height;
 return {left:r.left+r.width/2-w/2,top:r.top+r.height/2-h/2,width:w,height:h,angle};
}
const seatAngle=i=>[-10,10,-10,10][i];
const deckRect=i=>physicalRect(document.querySelector('#seat-'+i+' .deck-click .pile-card'),seatAngle(i));
const claimRect=i=>physicalRect(document.querySelector('#seat-'+i+' .claimed-pile .pile-card'),-seatAngle(i)*.6);
function centerRect(card=null,index=0){
 const {w,h,step}=dims(),r=$('stack').getBoundingClientRect(),pose=card?poseFor(card.uid,index,{w,h,step}):{left:0,top:0,angle:0};
 return {left:r.left+pose.left,top:r.top+pose.top,width:w,height:h,angle:pose.angle};
}
const handRect=()=>physicalRect($('hand-area').querySelector('.hand-card,.hand-placeholder'))||$('hand-area').getBoundingClientRect();
function renderSeats(){
 // Explicit card layers create real-looking deck thickness. Artwork is never altered.
 $('seats').innerHTML=game.players.map((p,i)=>{
  let count=game.phase==='dealing'?game.dealt[i]:p.deck.length;
  let won=p.won[0],finished=depletionMode()&&!!p.finished,locked=!!p.eliminated||finished,activeSeat=!locked&&game.turn===i&&!['dealing','over'].includes(game.phase),recyclable=!depletionMode()&&!locked&&!count&&p.won.length>0;
  let deckDepth=Math.min(4,Math.max(0,count-1)),claimDepth=Math.min(3,Math.max(0,p.won.length-1));
  const edges=n=>Array.from({length:n},(_,j)=>'<span class="card-edge" style="--depth:'+(n-j)+'"></span>').join('');
  return '<div id="seat-'+i+'" class="seat pos-'+i+(activeSeat?' active':'')+(p.eliminated?' out':finished?' finished':'')+'" data-count="'+cfg.players+'" style="--avatar:'+avatars[i]+';--deck-angle:'+seatAngle(i)+'deg;--claim-angle:'+(-seatAngle(i)*.6)+'deg"><div class="seat-header"><div class="avatar">'+(i===0?(REWARDS.find(r=>r.id===careerProfile.equipped)?.icon||'Y'):names[i][0])+'</div><div><div class="seat-name">'+names[i]+'</div><div class="seat-meta">'+(number(p.score.points)+' pts')+'</div></div><span class="seat-status">'+(game.phase==='over'&&game.winner===i?'WIN':p.eliminated?'OUT':game.phase==='over'&&p.place?'#'+p.place:finished?'DONE':activeSeat?'TURN':recyclable?'REFILL':'')+'</span></div><div class="piles"><button aria-label="'+(i===0?(recyclable?'Shuffle claimed cards and draw':'Draw top card'):'AI deck')+'" class="pile deck-click" data-seat="'+i+'" '+(i!==0||!human()||busy||game.phase!=='ready'||!game.plan.remaining||locked||!drawAvailable(p)?'disabled':'')+'><span class="pile-card'+(count===0?' empty':'')+'">'+(count?edges(deckDepth)+'<img src="'+back+'" alt="Face-down deck" draggable="false">':recyclable?'↻':'–')+'</span><span class="pile-label"><b>'+count+'</b> Deck</span></button><div class="pile claimed-pile"><span class="pile-card'+(!won?' empty':'')+'">'+(won?edges(claimDepth)+'<img src="'+won.image+'" alt="Face-up claimed card" draggable="false">':'★')+'</span><span class="pile-label"><b>'+p.won.length+'</b> Claimed</span></div></div></div>'
 }).join('');
 document.querySelectorAll('.deck-click').forEach(b=>b.addEventListener('click',()=>drawCard()));
}
let renderedDims=null, renderedRowRefs=[], renderedPoses=[];
function measureDims(){
 const preferred=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--card-w'));
 const scroll=$('stack-scroll'),s=getComputedStyle(scroll);
 const horizontal=parseFloat(s.paddingLeft)+parseFloat(s.paddingRight);
 const vertical=parseFloat(s.paddingTop)+parseFloat(s.paddingBottom);
 // Reserve a few pixels for the slight settled rotation and card shadows.
 const w=fitStackWidth(preferred,scroll.clientHeight-vertical-12,scroll.clientWidth-horizontal-16),h=w*1125/825;
 return {w,h,step:h*REVEAL_RATIO};
}
function dims(){return renderedDims||measureDims()}
function cellPos(c){return visibleCellPoint(game.stack,c,dims(),renderedRowRefs,renderedPoses);}

function createStackCard(c){
 const el=document.createElement('div');el.className='stack-card';el.dataset.uid=c.uid;
 el.innerHTML='<img src="'+c.image+'" alt="'+(c.kind==='wild'?label(wildColorFor(c))+' Wild card, matches '+label(wildColorFor(c)).toLowerCase()+' only':c.rows.join(' / ')+' Driplets')+'" draggable="false">'+(c.kind==='wild'?COLUMN_CENTERS.map(x=>'<div class="wild-token W '+wildColorFor(c)+'" style="left:'+(x*100)+'%;top:'+(ROW_CENTERS[1]*100)+'%">W</div>').join(''):'');
 return el;
}
function renderStack(){
 const stack=$('stack'),d=renderedDims=measureDims(),cards=game.stack,offset=game.phase==='placing'?1:0;
 renderedRowRefs=stackRowRefs(cards);
 // Reserve exactly the same mixed-card offsets during the incoming animation as after landing.
 renderedPoses=stackPoses(offset?[game.held,...cards]:cards,d);
 $('stack-count').textContent=cards.length+' card'+(cards.length!==1?'s':'');
 stack.style.height=(d.h+(renderedPoses.at(-1)?.top??0))+'px';
 stack.style.setProperty('--stack-w',d.w+'px');stack.style.setProperty('--stack-h',d.h+'px');
 let old=new Map([...stack.querySelectorAll('.stack-card')].map(el=>[+el.dataset.uid,el]));
 // Retain surviving DOM nodes so old cards slide down on placement and settle up after claims.
 for(const [uid,el] of old)if(!cards.some(c=>c.uid===uid))el.remove();
 let empty=stack.querySelector('.stack-empty');
 if(!cards.length){
  if(!empty){empty=document.createElement('div');empty.className='stack-empty';stack.append(empty)}
  const content=game.phase==='dealing'?'<img class="master-deck" src="'+back+'" alt="Primary deck">Shuffling 72 cards…':game.phase==='placing'?'<strong>+</strong>':game.plan?.kind==='rebuild'?'<strong>+</strong>Rebuild the stack':'<strong>+</strong>Stack cards here';
  if(empty.innerHTML!==content)empty.innerHTML=content;
 } else {empty?.remove()}
 for(let i=cards.length-1;i>=0;i--){
  const c=cards[i],p=renderedPoses[i+offset],exist=old.get(c.uid),el=exist||createStackCard(c);
  el.classList.toggle('newest',i+offset===0);
  el.style.setProperty('--pose-x',p.left+'px');el.style.setProperty('--pose-y',p.top+'px');el.style.setProperty('--pose-angle',p.angle+'deg');
  el.style.zIndex=100+cards.length-i;
  if(!exist){el.classList.add('arriving');stack.append(el);requestAnimationFrame(()=>el.classList.remove('arriving'));}
 }
 // Rebuild only transparent input targets. They use the same card transform as the art.
 stack.querySelectorAll('.card-cell,.connector').forEach(el=>el.remove());
 if(offset===0){
  visibleRows(cards).flat().filter(c=>c.color!=='.').forEach(c=>{
   const pos=cellPos(c),btn=document.createElement('button');btn.className='card-cell';btn.dataset.r=c.r;btn.dataset.c=c.c;btn.dataset.color=c.color;if(c.color===WILD)btn.dataset.wildColor=c.wildColor;
   btn.style.left=pos.x+'px';btn.style.top=pos.y+'px';btn.setAttribute('aria-label',(c.color===WILD?label(c.wildColor)+' Wild match position':label(c.color)+' Driplet')+', row '+(c.r+1)+', column '+(c.c+1));btn.disabled=!interactive();stack.append(btn);
  });
 }
 paintPath();
}
function paintPath(){
 let selected=new Map(path.map((p,i)=>[key(p),i+1]));
 document.querySelectorAll('.card-cell').forEach(b=>{let n=selected.get(b.dataset.r+':'+b.dataset.c);b.classList.toggle('selected',!!n);b.dataset.order=n||''});
 $('stack').querySelectorAll('.connector').forEach(x=>x.remove());
 for(let i=1;i<path.length;i++){
  let a=cellPos(path[i-1]),b=cellPos(path[i]),dx=b.x-a.x,dy=b.y-a.y,line=document.createElement('div');
  line.className='connector '+(cellMatchColor(path[0])||WILD);line.style.cssText='left:'+a.x+'px;top:'+(a.y-3.5)+'px;width:'+Math.hypot(dx,dy)+'px;transform:rotate('+Math.atan2(dy,dx)+'rad)';$('stack').append(line);
 }
 $('selected-count').textContent=path.length?'('+path.length+')':'';
 $('claim').disabled=!interactive()||!validate(game.stack,path);
 $('clear').hidden=!interactive()||path.length===0;
}
function logRender(){
 const sets=game.logs.filter(x=>x.type==='claim').length;
 $('activity-count').textContent=sets+' set'+(sets!==1?'s':'');
 $('log').innerHTML=game.logs.length?game.logs.slice(0,18).map(x=>x.type==='deck-finished'?'<div class="log-item"><span class="event-icon">✓</span><div><strong>'+names[x.player]+'</strong> finished their primary deck<br><small>Score locked in</small></div></div>':x.type==='recycle'?'<div class="log-item"><span class="event-icon">↻</span><div><strong>'+names[x.player]+'</strong> shuffled '+x.count+' claimed cards<br><small>New face-down deck</small></div></div>':x.type==='repeat'?'<div class="log-item"><span class="event-icon">↪</span><div><strong>'+names[x.player]+'</strong> ended a repeating bonus streak<br><small>All cards kept · play passes</small></div></div>':x.type==='forfeit'?'<div class="log-item"><span class="event-icon out-icon">×</span><div><strong>'+names[x.player]+'</strong> forfeited<br><small>No cards in deck or reserve</small></div></div>':'<div class="log-item"><i class="rule-pip '+x.color+'"></i><div><strong>'+names[x.player]+'</strong> claimed '+x.count+' card'+(x.count===1?'':'s')+'<br><small>'+x.length+' '+label(x.color)+' match'+(x.wilds?' · '+x.wilds+' wild':'')+' · +'+number(x.points||0)+' pts</small></div></div>').join(''):'<div class="empty-log">The dojo is waiting for its first match.</div>';
}
function render(){
 if(!game)return;
 let [title,modeDesc,modeDot]=modeInfo[cfg.mode];$('mode-name').textContent=title;$('mode-desc').textContent=modeDesc;$('mode-dot').style.background=modeDot;
 $('round').textContent=(depletionMode()?primaryActiveSeats(game.players):survivingSeats(game.players)).length+'/'+cfg.players;$('remaining').textContent=game.players.reduce((s,p)=>s+drawAvailable(p),0)+(depletionMode()?' cards left in primary decks':' cards in decks & reserves');
 renderSeats();renderStack();logRender();updateCareer();syncMusic();
 let t='',sub='',head='',desc='',step='',button='',enabled=false,phase=game.phase;
 let who=human()?'You':names[game.turn],base=baseInProgress(game.plan),left=game.plan?.remaining||0,needsRecycle=!depletionMode()&&!active().deck.length&&active().won.length>0,available=drawAvailable(active());
 if(phase==='dealing'){t='Setting the dojo';sub='Shuffling and dealing';step='GET READY';head='Dealing the cards';desc='Each player receives an equal face-down deck.';button='Dealing…'}
 else if(phase==='opening'){t='Your opening turn';sub='First card to the center';step='OPENING TURN';head='Opening the stack';desc='Your first blind draw establishes the stack.';button='Stacking…'}
 else if(phase==='over'){t='Match complete';sub=game.finishReason==='depletion'?'All primary decks depleted':game.finishReason==='cap'?'Point target reached':game.winner===0?'You are the last player standing':names[game.winner]+' is the last player standing';step='MATCH COMPLETE';head=game.winner===0?'You won!':names[game.winner]+' wins!';desc=game.finishReason==='depletion'?'Final standings are ranked by claimed-card points.':game.finishReason==='cap'?'The first player to '+cfg.pointCap+' points wins.':'All other players have forfeited. Only one player remains.';button='View results';enabled=true}
 else if(phase==='recycling'){t=human()?'Your turn':who+'’s turn';sub='Recycling claimed cards';step='RESHUFFLE';head=human()?'Rebuilding your deck':who+' reshuffles';desc='Claimed cards turn face down and become a new shuffled draw deck.';button='Shuffling…'}
 else if(!human()){t=who+'’s turn';sub=phase==='claiming'?'Claiming a set':base?'Rebuilding • '+left+' card'+(left===1?'':'s')+' left':phase==='held'?'Revealed a card':phase==='review'?'Checking the stack':'Watching the stack';step='AI TURN';head=base?who+' is rebuilding':who+' is playing';desc=depletionMode()&&game.players[0].finished?'Your deck is finished. Watch the remaining decks play out to determine final standings.':base?'The same player places the required cards before checking for a new set.':'Watch the AI draw, stack and claim sets.';button='Please wait…'}
 else if(phase==='ready'){
  t='Your turn';step='YOUR TURN · DRAW';button=needsRecycle?'Shuffle & draw':'Draw card';enabled=!busy&&left>0&&available>0;
  if(base){sub=(game.plan.kind==='opening'?'Opening':'Rebuild')+' • '+left+' card'+(left===1?'':'s')+' left';step=game.plan.kind==='opening'?'OPENING STACK':'STACK RESET';head=game.plan.kind==='opening'?'Complete the opening':'Rebuild the stack';desc=left===2?'Draw and place two new cards. Then check for another combo.':'Draw and place '+(available===1?'your last available card':'one more card')+' before evaluating the set.';}
  else if(game.plan?.kind==='bonus'){sub='Bonus draw';step='COMBO BONUS';head='Your turn continues';desc='Draw and stack another card before claiming again.';}
  else {sub=game.plan?.preclaim&&cfg.mode!=='easy'?'Check for an abandoned match':'Draw from your deck';head='Draw blind';desc=game.plan?.preclaim&&cfg.mode!=='easy'?'Spot a match left behind, or draw your next card.':'Reveal the top card of your face-down deck.';}
 }
 else if(phase==='drawing'){t='Your turn';sub=base?'Rebuilding the stack':'Drawing from your deck';step=base?'STACK RESET · DRAW':'YOUR TURN · DRAW';head='Drawing…';desc='Revealing the top card of your face-down deck.';button='Please wait…'}
 else if(phase==='held'){t='Your turn';sub=base?'Rebuild • '+left+' card'+(left===1?'':'s')+' left':'Card revealed';step=base?'STACK RESET · PLACE':'YOUR TURN · PLACE';head='Stack your card';desc='Drag your card onto the stack, tap it, or use Stack card.';button='Stack card';enabled=!busy}
 else if(phase==='review'){t='Your turn';sub=cfg.mode==='easy'?'Checking for a match':'Find a same-color line';step='CLAIM YOUR SET';head=cfg.mode==='easy'?'Checking matches':'Connect the Driplets';desc=cfg.mode==='easy'?'The dojo checks all visible rows.':available===0?(depletionMode()?'Final card! Claim any valid set or finish your deck.':'No cards left. Claim a valid set to stay in the game, or forfeit.'):'Connect 3+ in a straight line. Wilds only match their own color.';button=cfg.mode==='easy'?'Matching…':available===0?(depletionMode()?'Finish deck':'Pass & forfeit'):'Pass turn';enabled=!busy&&cfg.mode!=='easy'}
 else if(phase==='claiming'){t='Match!';sub='Cards move to your claimed pile';step='SET CLAIMED';head='Nice connection!';desc=depletionMode()?'Claimed cards earn points. Keep playing your primary deck.':'Claimed cards become your reserve. Your turn continues.';button='Claiming…'}
 else {t='Your turn';sub='Card in motion';step='YOUR TURN';head='Stacking…';desc='Watch the new card overlap the stack.';button='Please wait…'}
 if(phase==='ready'&&human()&&needsRecycle){sub='Deck empty · '+active().won.length+' in reserve';desc+=' Shuffle your claimed cards to draw.';}
 $('turn-title').textContent=t;$('turn-subtitle').textContent=sub;$('turn-light').style.background=phase==='over'?'#aaa':human()?'#f5db30':'#80abd5';
 $('step-label').textContent=step;$('action-title').textContent=head;$('action-desc').textContent=desc;$('primary').textContent=button;$('primary').disabled=!enabled;
 $('claim').hidden=cfg.mode==='easy';$('mini-rules').style.display=cfg.mode==='easy'?'flex':'flex';
 const holdable=game.held&&human()&&phase==='held'&&!busy;
 $('hand-area').innerHTML=game.held?'<button class="hand-card'+(phase==='placing'?' in-flight':'')+'" aria-label="Place revealed card on stack" '+(!holdable?'disabled':'')+'><img class="hand-img" src="'+game.held.image+'" alt="Revealed card" draggable="false"></button><div class="hand-info"><b>'+who+' drew</b>'+(game.held.kind==='wild'?label(wildColorFor(game.held))+' Wild · own color only':holdable?'Drag to stack or tap card':'Ready to stack')+'</div>':'<div class="hand-placeholder"><span>?</span><small>YOUR DRAW</small></div>';
 $('hand-area').classList.toggle('can-stack',!!holdable);
 $('stack-foot').textContent=base?'Place '+left+' more card'+(left===1?'':'s')+' before checking the set.':game.stack.length>3?'Scroll to see older Driplets.':cfg.mode==='easy'?'Automatic matches across visible Driplets.':'Drag or tap connected Driplets to claim.';
 paintPath();
}
async function startGame(){
 let e=++epoch;clearTimeout(aiTimer);clearTimeout(resultTimer);clearTimeout(toastTimer);$('toast').classList.remove('show');hideClaimPop();cancelHandDrag();document.querySelectorAll('.flight').forEach(x=>x.remove());$('stack').replaceChildren();
 cfg={...draft,pointCap:normalizePointCap(draft.pointCap)};path=[];pointer=false;busy=true;autoStates.clear();
 let decks=deal(cfg.players);
 game={id:globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2),careerAward:null,finishReason:null,players:decks.map(deck=>({deck,won:[],eliminated:false,finished:false,finishOrder:null,recycles:0,totalClaimed:0,place:null,score:matchStats()})),stack:[],turn:0,round:1,phase:'dealing',dealt:Array(cfg.players).fill(0),held:null,winner:null,plan:turnPlan(0,decks[0].length,{opening:true}),logs:[]};
 $('setup-modal').hidden=true;$('result-modal').hidden=true;render();$('stack-scroll').scrollTop=0;
 await nap(240);if(e!==epoch)return;
 let from=physicalRect(document.querySelector('.master-deck'),-6)||centerRect(),targets=game.players.map((_,i)=>deckRect(i)),animations=[];
 for(let i=0;i<72;i++){
   if(e!==epoch)return;
   let p=i%cfg.players;animations.push(flight(back,from,targets[p],360+(i%4)*16,{bend:22,startAngle:-6,endAngle:seatAngle(p)}).then(()=>{if(e===epoch){game.dealt[p]++;renderSeats()}}));
   if(!reduced)await nap(20);
 }
 await Promise.all(animations);if(e!==epoch)return;
 // The first player places one opening card automatically; they manually draw and stack the second.
 game.phase='opening';render();let first=active().deck.pop();let f=deckRect(0);
 await flight(back,f,centerRect(first),540,{reveal:first.image});if(e!==epoch)return;
 game.stack.unshift(first);game.plan=placedCard(game.plan);ping();game.phase='ready';busy=false;render();toast('Place one more card to open the stack!');
}
async function drawCard(){
 if(!game||busy||game.phase!=='ready'||!game.plan.remaining||active().eliminated||(depletionMode()&&active().finished))return;
 if(!drawAvailable(active())){nextTurn();return}
 const e=epoch,p=game.turn,player=active();
 busy=true;path=[];
 // Transfer reserve cards only when a draw is required and the current deck is empty.
 if(!player.deck.length){
  if(depletionMode()){busy=false;nextTurn();return}
  game.phase='recycling';render();
  const from=claimRect(p),target=deckRect(p);
  // Animate a representative fan of the reserve, then shuffle every physical card.
  const movements=player.won.slice(0,5).map(async(c,i)=>{
   await nap(i*65);if(e!==epoch)return;
   await flight(c.image,from,target,460,{reveal:back,bend:24+i*5});
  });
  await Promise.all(movements);if(e!==epoch)return;
  const count=recycleClaimed(player);
  game.logs.unshift({type:'recycle',player:p,count});
  game.phase='ready';render();toast(names[p]+' shuffled '+count+' claimed card'+(count===1?'':'s')+' into a new deck.');
  await nap(250);if(e!==epoch)return;
 }
 const from=deckRect(p),card=player.deck.pop();
 game.phase='drawing';render();
 // The only displayed image during the draw is the card back.
 await flight(back,from,handRect(),510,{reveal:card.image});if(e!==epoch)return;
 game.held=card;game.phase='held';busy=false;ping();render();
 if(!human()){await nap(480);if(e===epoch&&game.phase==='held'&&!human())await placeCard();}
}
async function placeCard(dragOrigin=null){
 if(!game||busy||game.phase!=='held'||!game.held)return;
 let e=epoch,card=game.held,from=dragOrigin||handRect();busy=true;game.phase='placing';path=[];
 render();$('stack-scroll').scrollTop=0;
 await flight(card.image,from,centerRect(card),reduced?1:500,{bend:dragOrigin?10:38});if(e!==epoch)return;
 game.stack.unshift(card);game.held=null;game.plan=placedCard(game.plan);busy=false;ping();
 // Do not review, claim, pass, or change seats midway through a two-card rebuild.
 if(game.plan.remaining>0){
  game.phase='ready';render();toast('One more card to complete the base.');if(!human())scheduleAI();return;
 }
 game.phase='review';render();
 if(cfg.mode==='easy'){
   busy=true;await nap(180);if(e!==epoch)return;busy=false;
   let m=combos(game.stack)[0];if(m){await claimSequence(m,true);return}
   nextTurn();
 } else if(!human()){await nap(480);if(e!==epoch)return;await aiReview();}
}
async function claimSequence(seq,automatic=false){
 if(!game||busy||!mayClaim(game.plan,game.phase))return;
 let result=claim(game.stack,seq);
 if(!result){toast('Connect 3+ adjacent positions with at least two matching Driplets.');return}
 let e=epoch,p=game.turn;busy=true;game.phase='claiming';path=[];render();
 // AI and Easy show the actual traced path before the cards leave the stack.
 for(const c of seq){
  if(e!==epoch)return;path.push(c);paintPath();await nap(automatic?105:35);
 }
 // Preserve the current view if all connected Driplets are already visible.
 const viewport=$('stack-scroll'),stackRect=$('stack').getBoundingClientRect(),viewRect=viewport.getBoundingClientRect();
 const stackTop=stackRect.top-viewRect.top+viewport.scrollTop-viewport.clientTop;
 const positions=seq.map(c=>cellPos(c).y+stackTop),half=dims().h*.084;
 const targetScroll=scrollForRange(viewport.scrollTop,viewport.clientHeight,Math.min(...positions)-half,Math.max(...positions)+half);
 if(Math.abs(targetScroll-viewport.scrollTop)>1)viewport.scrollTo({top:targetScroll,behavior:'auto'});
 await nap(260);if(e!==epoch)return;ping('claim');toast(names[p]+' claimed '+result.won.length+' card'+(result.won.length===1?'!':'s!'));
 let target=claimRect(p);
 // Pick up each original physical card in order, then let the survivors settle together.
 let flights=result.won.map(async(c,i)=>{let el=document.querySelector('[data-uid="'+c.uid+'"]');let from=physicalRect(el,poseFor(c.uid,game.stack.findIndex(x=>x.uid===c.uid),dims()).angle)||centerRect(c);await nap(i*80);if(e!==epoch)return;el?.classList.add('lifting');return flight(c.image,from,target,450+i*36,{bend:30+i*7});});
 await Promise.all(flights);if(e!==epoch)return;
 game.players[p].won.unshift(...result.won);game.players[p].totalClaimed+=result.won.length;game.stack=result.remaining;
 const earned=scoreClaim(game.players[p].score,result.won,seq.length,depletionMode()?Infinity:cfg.pointCap);
 const winning=!depletionMode()&&reachedPointCap(game.players[p].score,cfg.pointCap);
 showClaimPop(p,result,earned,winning);
 game.logs.unshift({type:'claim',player:p,color:result.color,count:result.won.length,length:seq.length,wilds:result.wildCount,points:earned.points});
 // The completed claim is committed before the cap is checked. No bonus turn after a win.
 if(winning){finish(p,'cap');return}
 game.plan=turnPlan(game.stack.length,drawAvailable(active()),{afterClaim:true});
 path=[];game.phase='ready';busy=true;render();$('stack-scroll').scrollTop=0;
 await nap(440);if(e!==epoch)return;busy=false;render();
 // Only check after a complete successful claim, never partway through a rebuild.
 if(!depletionMode()&&automatic&&noteAutomaticState(autoStates,game)){nextTurn('repeat');return}
 if(!drawAvailable(active())){await nap(250);if(e===epoch)nextTurn();}
 else {
  toast(game.plan.kind==='rebuild'?(human()?'Stack cleared! Draw '+game.plan.remaining+' new card'+(game.plan.remaining===1?'':'s')+'.':names[p]+' cleared the stack and rebuilds!'):(human()?'Combo bonus! Draw another card.':names[p]+' earns another draw!'));
  if(!human())scheduleAI();
 }
}
function nextTurn(reason='normal'){
 if(!game||busy||game.phase==='over')return;
 const previous=game.turn;
 if(reason==='repeat')game.logs.unshift({type:'repeat',player:previous});
 path=[];game.held=null;clearTimeout(aiTimer);autoStates.clear();
 const transition=depletionMode()?completePrimaryTurn(game.players,game.turn):completeTurn(game.players,game.turn);
 if(depletionMode()){
  if(transition.finished!==null)game.logs.unshift({type:'deck-finished',player:transition.finished});
  if(transition.winner!==null){finish(transition.winner,'depletion');return}
  game.turn=transition.next;game.plan=turnPlan(game.stack.length,drawAvailable(active()));game.phase='ready';render();$('stack-scroll').scrollTop=0;
  if(transition.finished!==null)toast(names[transition.finished]+' finished their primary deck!');else if(human())toast('Your turn!');
  if(!drawAvailable(active())){nextTurn();return}
  if(!human())scheduleAI();return;
 }
 if(transition.eliminated!==null)game.logs.unshift({type:'forfeit',player:transition.eliminated});
 if(transition.eliminated===0)bankCareer();
 if(transition.winner!==null){finish(transition.winner);return}
 // Normal play continues clockwise, skipping only permanently forfeited seats.
 game.turn=transition.next;game.plan=turnPlan(game.stack.length,drawAvailable(active()));
 game.phase='ready';render();$('stack-scroll').scrollTop=0;
 if(transition.eliminated!==null)toast(transition.eliminated===0&&game.careerAward?'You forfeited · +'+number(game.careerAward.xp)+' career XP':names[transition.eliminated]+' forfeited — no cards left.');
 else if(reason==='repeat')toast(names[previous]+' repeated the same bonus state — play passes.');
 else if(human())toast('Your turn!');
 if(!drawAvailable(active())){nextTurn();return}
 if(!human())scheduleAI();
}
function scheduleAI(){
 clearTimeout(aiTimer);
 if(!game||human()||game.phase!=='ready'||busy)return;
 let e=epoch;aiTimer=setTimeout(()=>{if(e===epoch&&!human()&&game.phase==='ready'&&!busy)aiStart()},reduced?80:600);
}
function aware(){return cfg.mode!=='normal'||Math.random()<.75}
async function aiStart(){
 let m=mayClaim(game.plan,'ready')?combos(game.stack)[0]:null;
 if(m&&aware()){await claimSequence(m,true);return}
 if(drawAvailable(active()))await drawCard();else nextTurn();
}
async function aiReview(){
 if(busy||human()||game.phase!=='review')return;
 let m=combos(game.stack)[0];
 if(m&&aware())await claimSequence(m,true);else nextTurn();
}
function finish(winner,reason='survival'){
 if(!game||game.phase==='over')return;
 clearTimeout(aiTimer);clearTimeout(resultTimer);if(reason!=='cap')hideClaimPop();game.winner=winner;game.finishReason=reason;game.phase='over';busy=false;path=[];
 if(reason==='cap')assignCapPlacements(game.players,winner);else if(reason!=='depletion')game.players[winner].place=1;
 game.plan={...game.plan,remaining:0,preclaim:false};bankCareer();render();
 const standings=game.players.map((p,i)=>({i,...p})).sort((a,b)=>a.place-b.place);
 $('result-title').textContent=winner===0?'You won!':names[winner]+' wins!';
 $('result-desc').textContent=reason==='depletion'?'Every primary deck is empty. Highest claimed-card score wins; tied scores use deck-finish order.':reason==='cap'?(winner===0?'You reached ':'The winning player reached ')+cfg.pointCap+' match points first.':(winner===0?'You are the last player standing. All opponents forfeited.':names[winner]+' is the last player standing. All opponents forfeited.');
 $('result-list').innerHTML=standings.map(p=>'<div class="result-row"><span>'+ (reason==='depletion'?['','1st','2nd','3rd','4th'][p.place]+' · ':p.i===winner?'★ ':'#'+p.place+' ')+names[p.i]+'</span><span class="result-score">'+number(p.score.points)+' pts</span><span>'+ (p.i===winner?'Winner':p.eliminated?'Forfeited':'Finished')+'</span></div>').join('');
 const award=game.careerAward;
 $('result-career').hidden=!award;
 if(award)$('result-career').innerHTML='<strong>Career rewards '+(careerPersistent?'banked':'earned this session')+'</strong><div>+'+number(award.points)+' points · +'+number(award.xp)+' XP</div><small>'+(award.levels?'Level up! Now Level '+careerProgress(careerProfile.xp).level+'. ':'')+(award.newly.length?'Unlocked: '+award.newly.map(id=>REWARDS.find(r=>r.id===id).name).join(', '):'Your career progress has been updated.')+'</small><button class="career-profile-btn" id="result-profile">View career profile</button>';
 if(award)$('result-profile').onclick=()=>{$('result-modal').hidden=true;openCareer()};
 $('career-modal').hidden=true;
 // Commit winner and Career data instantly; allow the final pop a moment before showing results.
 if(reason==='cap'){const e=epoch;resultTimer=setTimeout(()=>{if(e===epoch&&game.phase==='over'){hideClaimPop();$('result-modal').hidden=false}},reduced?0:650)}
 else $('result-modal').hidden=false;
}
function selectCell(r,c,drag=false){
 if(!interactive())return;let cell=visibleRows(game.stack)[r]?.[c];if(!cell||cell.color==='.')return;
 let end=path[path.length-1],prev=path[path.length-2];
 if(end&&key(end)===key(cell))return;
 if(prev&&key(prev)===key(cell)){path.pop();paintPath();return}
 if(path.some(p=>key(p)===key(cell)))return;
 if(!end){path=[cell];paintPath();return}
 let dr=cell.r-end.r,dc=cell.c-end.c;
 if(!compatibleCells([...path,cell])||Math.abs(dr)>1||Math.abs(dc)>1||(path.length>1&&(dr!==end.r-prev.r||dc!==end.c-prev.c))){
  if(!drag){path=[cell];paintPath();}return;
 }
 path.push(cell);paintPath();
}
const getCell=t=>t?.closest('.card-cell');
function traceAt(x,y){
 const target=getCell(document.elementFromPoint(x,y));if(target)selectCell(+target.dataset.r,+target.dataset.c,true);
}
$('stack').addEventListener('pointerdown',e=>{
 let target=getCell(e.target);if(!target||!interactive())return;
 e.preventDefault();pointer=true;lastPointer={x:e.clientX,y:e.clientY};
 selectCell(+target.dataset.r,+target.dataset.c,false);
 $('stack').setPointerCapture?.(e.pointerId);
});
$('stack').addEventListener('pointermove',e=>{
 if(!pointer||!interactive())return;
 for(const sample of e.getCoalescedEvents?.().length?e.getCoalescedEvents():[e]){
  let now={x:sample.clientX,y:sample.clientY},prev=lastPointer||now;
  let steps=Math.max(1,Math.ceil(Math.hypot(now.x-prev.x,now.y-prev.y)/8));
  for(let i=1;i<=steps;i++)traceAt(prev.x+(now.x-prev.x)*i/steps,prev.y+(now.y-prev.y)*i/steps);
  lastPointer=now;
 }
});
for(const ev of ['pointerup','pointercancel','lostpointercapture'])$('stack').addEventListener(ev,()=>{pointer=false;lastPointer=null});
$('stack').addEventListener('click',e=>{let t=getCell(e.target);if(t&&e.detail===0)selectCell(+t.dataset.r,+t.dataset.c,false)});
function canPlace(){return game&&human()&&!busy&&game.phase==='held'&&game.held}
function isDropZone(x,y){
 let r=document.querySelector('.stack-zone').getBoundingClientRect();
 return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;
}
function cancelHandDrag(){
 if(handDrag?.ghost)handDrag.ghost.remove();
 handDrag?.button?.classList.remove('is-dragging');
 document.querySelector('.stack-zone')?.classList.remove('drop-ready','drop-hover');
 handDrag=null;
}
$('hand-area').addEventListener('pointerdown',e=>{
 const b=e.target.closest('.hand-card');if(!b||!canPlace()||e.button!==0)return;
 handDrag={button:b,id:e.pointerId,x:e.clientX,y:e.clientY,from:physicalRect(b),ghost:null};b.setPointerCapture?.(e.pointerId);
 e.preventDefault();
});
$('hand-area').addEventListener('pointermove',e=>{
 const d=handDrag;if(!d||d.id!==e.pointerId||!canPlace())return;
 if(!d.ghost&&Math.hypot(e.clientX-d.x,e.clientY-d.y)>7){
   let g=document.createElement('img');g.className='drag-card';g.src=game.held.image;g.alt='';g.style.width=d.from.width+'px';g.style.height=d.from.height+'px';document.body.append(g);
   d.ghost=g;d.button.classList.add('is-dragging');document.querySelector('.stack-zone').classList.add('drop-ready');
 }
 if(d.ghost){d.ghost.style.left=e.clientX+'px';d.ghost.style.top=e.clientY+'px';document.querySelector('.stack-zone').classList.toggle('drop-hover',isDropZone(e.clientX,e.clientY));}
});
$('hand-area').addEventListener('pointerup',e=>{
 const d=handDrag;if(!d||d.id!==e.pointerId)return;
 let dragged=!!d.ghost,valid=dragged&&isDropZone(e.clientX,e.clientY),origin=valid?physicalRect(d.ghost,-5):null;
 cancelHandDrag();
 if(!canPlace())return;
 if(!dragged||valid)placeCard(origin);else toast('Drop the card on the center stack.');
});
$('hand-area').addEventListener('pointercancel',cancelHandDrag);
$('hand-area').addEventListener('lostpointercapture',cancelHandDrag);
$('hand-area').addEventListener('click',e=>{if(e.detail===0&&e.target.closest('.hand-card')&&canPlace())placeCard()});
$('primary').onclick=()=>{
 if(!game||busy)return;
 if(game.phase==='over'){clearTimeout(resultTimer);hideClaimPop();$('result-modal').hidden=false;return}
 if(!human())return;
 if(game.phase==='ready')drawCard();else if(game.phase==='held')placeCard();else if(game.phase==='review')nextTurn();
};
$('claim').onclick=()=>{if(interactive())claimSequence(path.slice(),false)};
$('clear').onclick=()=>{path=[];paintPath()};
musicController=createMusicController($('music-track'),state=>{const b=$('music');b.setAttribute('aria-pressed',String(state.enabled));b.dataset.playing=String(state.playing);const html=(state.enabled?'♫':'♪')+' <span>Music '+(!state.enabled?'off':state.playing?'on':state.active?'ready':'on')+'</span>';if(b.innerHTML!==html)b.innerHTML=html;b.title=state.enabled?(state.playing?'Mute music':'Music enabled; plays during the match after interaction'):'Enable music'});
$('music').onclick=()=>{const state=musicController.state();if(state.enabled&&!state.unlocked)syncMusic(true);else{musicController.toggle();syncMusic(true)}};
document.addEventListener('click',e=>{if(!e.target.closest('#music'))syncMusic(true)});
document.addEventListener('keydown',e=>{if(['Enter',' ','Escape'].includes(e.key)&&!e.repeat&&e.target.id!=='music')syncMusic(true)});
document.addEventListener('visibilitychange',()=>syncMusic());
$('sound').onclick=()=>{sound=!sound;$('sound').innerHTML=(sound?'◉':'○')+' <span>SFX '+(sound?'on':'off')+'</span>';$('sound').setAttribute('aria-pressed',sound);if(sound)ping()};
function refreshModeSetup(){const quick=draft.gameType==='depletion';$('point-cap-section').hidden=quick;$('point-cap').disabled=quick;$('mode-setup-desc').textContent=quick?'Play every original deck, then rank by points. No reserve recycling.':'Reach the point target first, or be the last player standing.';}
function openSetup(){draft={...cfg};refreshModeSetup();$('point-cap').value=String(cfg.pointCap);document.querySelectorAll('[data-players]').forEach(b=>b.classList.toggle('chosen',+b.dataset.players===draft.players));document.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('chosen',b.dataset.mode===draft.mode));document.querySelectorAll('[data-game-type]').forEach(b=>b.classList.toggle('chosen',b.dataset.gameType===draft.gameType));$('setup-warning').hidden=!(cfg.gameType==='career'&&game&&!game.careerAward&&game.phase!=='over');$('setup-modal').hidden=false}
$('career').onclick=openCareer;$('career-summary').onclick=openCareer;
$('career-content').addEventListener('click',e=>{
 const tile=e.target.closest('[data-reward]');
 if(!tile||tile.disabled)return;
 const id=tile.dataset.reward;
 careerProfile=equipReward(careerProfile,careerProfile.equipped===id?null:id);persistCareer();renderCareerPanel();if(game)renderSeats();
});
document.querySelectorAll('[data-game-type]').forEach(b=>b.onclick=()=>{draft.gameType=b.dataset.gameType;refreshModeSetup();document.querySelectorAll('[data-game-type]').forEach(x=>x.classList.toggle('chosen',x===b))});
$('point-cap').addEventListener('change',e=>draft.pointCap=normalizePointCap(Number(e.target.value)));
$('new-game').onclick=openSetup;$('help').onclick=()=>$('help-modal').hidden=false;
$('start').onclick=startGame;$('play-again').onclick=()=>{$('result-modal').hidden=true;openSetup()};$('result-close').onclick=()=>$('result-modal').hidden=true;
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>$(b.dataset.close).hidden=true);
document.querySelectorAll('[data-players]').forEach(b=>b.onclick=()=>{draft.players=+b.dataset.players;document.querySelectorAll('[data-players]').forEach(x=>x.classList.toggle('chosen',x===b))});
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{draft.mode=b.dataset.mode;document.querySelectorAll('[data-mode]').forEach(x=>x.classList.toggle('chosen',x===b))});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){for(let id of ['career-modal','help-modal','setup-modal','result-modal'])if(!$(id).hidden){$(id).hidden=true;return}}});
window.addEventListener('resize',()=>{cancelHandDrag();if(game)renderStack()});
for(let c of CARDS){let i=new Image();i.src=c.image}
startGame();
