import {CARDS} from './cards.js';
import {deal,visibleRows,combos,claim,validate,key,COLORS} from './engine.js';

const $=id=>document.getElementById(id), back='assets/back.png';
const names=['You','Blue','Red','Yellow'], avatars=['#e7d831','#80abd5','#ed5d68','#e6d52c'];
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let cfg={players:4,mode:'easy'}, draft={...cfg}, game=null, epoch=0, path=[], pointer=false, moved=false, sound=false, audio, toastTimer, aiTimer, busy=false;
const nap=(ms)=>new Promise(r=>setTimeout(r,reduced?Math.min(ms,50):ms));
const modeInfo={easy:['Easy','Auto match','#8dc9a1'],normal:['Normal','Draw to connect','#f4cc49'],hard:['Hard','Sharper AI','#ec6c71']};
const active=()=>game?.players[game.turn], human=()=>game?.turn===0;
const interactive=()=>game&&!busy&&human()&&cfg.mode!=='easy'&&['ready','review'].includes(game.phase);
const label=(c)=>COLORS[c]||'';
function ping(type='draw'){
 if(!sound)return; try{audio??=new(window.AudioContext||window.webkitAudioContext)();audio.resume();let o=audio.createOscillator(),g=audio.createGain();o.type='sine';o.frequency.setValueAtTime(type==='claim'?660:440,audio.currentTime);o.frequency.exponentialRampToValueAtTime(type==='claim'?880:310,audio.currentTime+.13);g.gain.setValueAtTime(.08,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.16);o.connect(g).connect(audio.destination);o.start();o.stop(audio.currentTime+.17)}catch{}
}
function toast(msg){clearTimeout(toastTimer);$('toast').textContent=msg;$('toast').classList.add('show');toastTimer=setTimeout(()=>$('toast').classList.remove('show'),1800);}
function flight(src,from,to,duration=420,rotation=0){
 if(!from||!to||reduced)return Promise.resolve();
 const im=document.createElement('img');im.className='flight';im.src=src;im.alt='';im.style.left=(from.left+from.width/2-26)+'px';im.style.top=(from.top+from.height/2-36)+'px';document.body.append(im);
 let dx=to.left+to.width/2-from.left-from.width/2,dy=to.top+to.height/2-from.top-from.height/2;
 const scale=r=>Math.max(.8,Math.min(4,Math.min(r.width/53,r.height/72)));
 const startScale=duration<=360?1.2:scale(from),endScale=duration<=360?1:scale(to);
 const a=im.animate([{transform:'translate(0,0) rotate(-7deg) scale('+startScale+')',opacity:1},{transform:'translate('+dx+'px,'+dy+'px) rotate('+rotation+'deg) scale('+endScale+')',opacity:1}],{duration,easing:'cubic-bezier(.2,.75,.22,1)',fill:'forwards'});
 return a.finished.catch(()=>{}).then(()=>im.remove());
}
const deckRect=i=>document.querySelector('#seat-'+i+' .deck-click .pile-card')?.getBoundingClientRect();
const claimRect=i=>document.querySelector('#seat-'+i+' .claimed-pile .pile-card')?.getBoundingClientRect();
const centerRect=()=>{let r=$('stack').getBoundingClientRect();return {left:r.left,top:r.top,width:r.width,height:Math.min(r.height,230)}};
const handRect=()=>$('hand-area').getBoundingClientRect();
function renderSeats(){
 $('seats').innerHTML=game.players.map((p,i)=>{
  let count=game.phase==='dealing'?game.dealt[i]:p.deck.length;
  let won=p.won[0],locked=game.phase!=='dealing'&&count===0&&game.turn!==i,activeSeat=game.turn===i&&!['dealing','over'].includes(game.phase);
  return '<div id="seat-'+i+'" class="seat pos-'+i+(activeSeat?' active':'')+(locked?' out':'')+'" data-count="'+cfg.players+'" style="--avatar:'+avatars[i]+'"><div class="seat-header"><div class="avatar">'+(i===0?'Y':names[i][0])+'</div><div><div class="seat-name">'+names[i]+'</div><div class="seat-meta">'+(i===0?'Player 1':'Dojo AI '+i)+'</div></div><span class="seat-status">'+(activeSeat?'TURN':locked?'OUT':'')+'</span></div><div class="piles"><button aria-label="'+(i===0?'Draw top card':'AI deck')+'" class="pile deck-click" data-seat="'+i+'" '+(i!==0||!human()||busy||game.phase!=='ready'?'disabled':'')+'><span class="pile-card'+(count===0?' empty':'')+'">'+(count?'<img src="'+back+'" alt="Face-down deck">':'–')+'</span><span class="pile-label"><b>'+count+'</b> Deck</span></button><div class="pile claimed-pile"><span class="pile-card'+(!won?' empty':'')+'">'+(won?'<img src="'+won.image+'" alt="Face-up claimed card">':'★')+'</span><span class="pile-label"><b>'+p.won.length+'</b> Claimed</span></div></div></div>'
 }).join('');
 document.querySelectorAll('.deck-click').forEach(b=>b.addEventListener('click',()=>drawCard()));
}
function dims(){let s=getComputedStyle(document.documentElement);return {w:parseFloat(s.getPropertyValue('--card-w')),h:parseFloat(s.getPropertyValue('--card-h')),step:parseFloat(s.getPropertyValue('--step'))}}
function cellPos(c){let {w,h,step}=dims();return {x:w*[.196,.497,.799][c.c],y:h*(c.r===0?.567:.783)+Math.max(0,c.r-1)*step};}
function renderStack(){
 let stack=$('stack'), {h,step}=dims(),cards=game.stack;
 $('stack-count').textContent=cards.length+' card'+(cards.length!==1?'s':'');
 if(!cards.length){
  stack.style.height=h+'px';stack.innerHTML='<div class="stack-empty">'+(game.phase==='dealing'?'<img class="master-deck" src="'+back+'" alt="Primary deck">Shuffling 72 cards…':'<strong>+</strong>Stack cards here')+'</div>';return;
 }
 stack.style.height=h+step*(cards.length-1)+'px';
 let html='';
 // Oldest card is painted first so that the newest physically overlaps older cards.
 for(let i=cards.length-1;i>=0;i--){const c=cards[i];html+='<div class="stack-card '+(i===0?'newest':'')+'" data-uid="'+c.uid+'" style="top:'+(i*step)+'px;z-index:'+(100+cards.length-i)+'"><img src="'+c.image+'" alt="'+c.rows.join(' / ')+' Driplets" draggable="false">'+(c.kind==='wild'?'<div class="wild-token '+c.rows[1][1]+'" style="top:78.3%">WILD</div>':'')+'</div>'}
 visibleRows(cards).flat().filter(c=>c.color!=='.').forEach(c=>{let pos=cellPos(c);html+='<button class="card-cell" data-r="'+c.r+'" data-c="'+c.c+'" style="left:'+pos.x+'px;top:'+pos.y+'px" aria-label="'+label(c.color)+' Driplet, row '+(c.r+1)+', column '+(c.c+1)+'" '+(!interactive()?'disabled':'')+'></button>'});
 stack.innerHTML=html;paintPath();
}
function paintPath(){
 let selected=new Map(path.map((p,i)=>[key(p),i+1]));
 document.querySelectorAll('.card-cell').forEach(b=>{let n=selected.get(b.dataset.r+':'+b.dataset.c);b.classList.toggle('selected',!!n);b.dataset.order=n||''});
 $('stack').querySelectorAll('.connector').forEach(x=>x.remove());
 for(let i=1;i<path.length;i++){
  let a=cellPos(path[i-1]),b=cellPos(path[i]),dx=b.x-a.x,dy=b.y-a.y,line=document.createElement('div');
  line.className='connector';line.style.cssText='left:'+a.x+'px;top:'+(a.y-3)+'px;width:'+Math.hypot(dx,dy)+'px;transform:rotate('+Math.atan2(dy,dx)+'rad)';$('stack').append(line);
 }
 $('selected-count').textContent=path.length?'('+path.length+')':'';
 $('claim').disabled=!interactive()||path.length<3;
 $('clear').hidden=!interactive()||path.length===0;
}
function logRender(){
 $('activity-count').textContent=game.logs.length+' set'+(game.logs.length!==1?'s':'');
 $('log').innerHTML=game.logs.length?game.logs.slice(0,18).map(x=>'<div class="log-item"><i class="rule-pip '+x.color+'"></i><div><strong>'+names[x.player]+'</strong> claimed '+x.count+' card'+(x.count===1?'':'s')+'<br><small>'+x.length+' '+label(x.color)+' Driplets</small></div></div>').join(''):'<div class="empty-log">The dojo is waiting for its first match.</div>';
}
function render(){
 if(!game)return;
 let [title,modeDesc,modeDot]=modeInfo[cfg.mode];$('mode-name').textContent=title;$('mode-desc').textContent=modeDesc;$('mode-dot').style.background=modeDot;
 $('round').textContent=game.round;$('remaining').textContent=game.players.reduce((s,p)=>s+p.deck.length,0)+' cards remaining';
 renderSeats();renderStack();logRender();
 let t='',sub='',head='',desc='',step='',button='',enabled=false,phase=game.phase;
 let who=human()?'You':names[game.turn];
 if(phase==='dealing'){t='Setting the dojo';sub='Shuffling and dealing';step='GET READY';head='Dealing the cards';desc='Each player receives an equal face-down deck.';button='Dealing…'}
 else if(phase==='opening'){t='Your opening turn';sub='First card to the center';step='OPENING TURN';head='Opening the stack';desc='Your first blind draw establishes the stack.';button='Stacking…'}
 else if(phase==='over'){t='Round complete';sub='All available draws played';step='ROUND COMPLETE';head='The final score';desc='The player who claimed the most cards wins.';button='View results';enabled=true}
 else if(!human()){t=who+'’s turn';sub=phase==='held'?'Revealed a card':phase==='review'?'Checking the stack':phase==='claiming'?'Claiming a set':'Watching the stack';step='AI TURN';head=who+' is playing';desc='Watch the AI draw, stack and claim sets.';button='Please wait…'}
 else if(phase==='ready'){t='Your turn';sub=game.opening?'Play the second opening card':cfg.mode==='easy'?'Draw from your deck':'Check for an abandoned match';step='YOUR TURN · ACTION 1';head='Draw blind';desc=cfg.mode==='easy'?'Reveal the top card of your face-down deck.':'Spot a match left behind, or draw your next card.';button='Draw card';enabled=!busy&&active().deck.length>0}
 else if(phase==='drawing'){t='Your turn';sub='Drawing from your deck';step='YOUR TURN · ACTION 1';head='Drawing…';desc='Revealing the top card of your face-down deck.';button='Please wait…'}
 else if(phase==='held'){t='Your turn';sub='Card revealed';step='YOUR TURN · ACTION 2';head='Stack your card';desc='Place it above the last card, leaving the lower Driplets visible.';button='Stack card';enabled=!busy}
 else if(phase==='review'){t='Your turn';sub=cfg.mode==='easy'?'Checking for a match':'Find a same-color line';step='CLAIM YOUR SET';head=cfg.mode==='easy'?'Checking matches':'Connect the Driplets';desc=cfg.mode==='easy'?'The dojo checks all visible rows.':'Drag or tap 3+ same-color Driplets in a straight line, then claim.';button=cfg.mode==='easy'?'Matching…':'Pass turn';enabled=!busy&&cfg.mode!=='easy'}
 else if(phase==='claiming'){t='Match!';sub='Cards move to your claimed pile';step='SET CLAIMED';head='Nice connection!';desc='Claimed cards are yours. Draw again to continue your turn.';button='Claiming…'}
 else {t='Your turn';sub='Card in motion';step='YOUR TURN';head='Stacking…';desc='Watch the new card overlap the stack.';button='Please wait…'}
 $('turn-title').textContent=t;$('turn-subtitle').textContent=sub;$('turn-light').style.background=phase==='over'?'#aaa':human()?'#f5db30':'#80abd5';
 $('step-label').textContent=step;$('action-title').textContent=head;$('action-desc').textContent=desc;$('primary').textContent=button;$('primary').disabled=!enabled;
 $('claim').hidden=cfg.mode==='easy';$('mini-rules').style.display=cfg.mode==='easy'?'flex':'flex';
 $('hand-area').innerHTML=game.held?'<img class="hand-img" src="'+game.held.image+'" alt="Revealed card"><div class="hand-info"><b>'+who+' drew</b>'+(game.held.kind==='wild'?label(game.held.rows[1][1])+' wild card':'Ready to stack')+'</div>':'<div class="hand-placeholder"><span>?</span><small>YOUR DRAW</small></div>';
 $('stack-foot').textContent=game.stack.length>5?'Scroll the stack to see older Driplets.':cfg.mode==='easy'?'Automatic matches across visible Driplets.':'Drag or tap connected Driplets to claim.';
 paintPath();
}
async function startGame(){
 let e=++epoch;clearTimeout(aiTimer);clearTimeout(toastTimer);$('toast').classList.remove('show');document.querySelectorAll('.flight').forEach(x=>x.remove());
 cfg={...draft};path=[];pointer=false;busy=true;
 let decks=deal(cfg.players);
 game={players:decks.map(deck=>({deck,won:[]})),stack:[],turn:0,round:1,phase:'dealing',dealt:Array(cfg.players).fill(0),held:null,opening:true,logs:[]};
 $('setup-modal').hidden=true;$('result-modal').hidden=true;render();$('stack-scroll').scrollTop=0;
 await nap(240);if(e!==epoch)return;
 let from=centerRect(),targets=game.players.map((_,i)=>deckRect(i)),animations=[];
 for(let i=0;i<72;i++){
   if(e!==epoch)return;
   let p=i%cfg.players;game.dealt[p]++;animations.push(flight(back,from,targets[p],360,((p%2)*2-1)*6));
   if(i%cfg.players===cfg.players-1)renderSeats();
   if(!reduced)await nap(17);
 }
 await Promise.all(animations);if(e!==epoch)return;
 // The first player places one opening card automatically; they manually draw and stack the second.
 game.phase='opening';render();let first=active().deck.pop();let f=deckRect(0);
 await flight(back,f,centerRect(),420);if(e!==epoch)return;
 game.stack.unshift(first);ping();game.phase='ready';busy=false;render();toast('Your opening card is on the stack!');
}
async function drawCard(){
 if(!game||busy||game.phase!=='ready'||!active().deck.length)return;
 let e=epoch,p=game.turn,from=deckRect(p),card=active().deck.pop();
 busy=true;path=[];game.phase='drawing';render();
 // The only displayed image during the draw is the card back.
 await flight(back,from,handRect(),420);if(e!==epoch)return;
 game.held=card;game.phase='held';busy=false;ping();render();
 if(!human()){await nap(480);if(e===epoch&&game.phase==='held'&&!human())await placeCard();}
}
async function placeCard(){
 if(!game||busy||game.phase!=='held'||!game.held)return;
 let e=epoch,card=game.held,from=handRect();busy=true;game.phase='placing';path=[];render();
 $('stack-scroll').scrollTop=0;
 await flight(card.image,from,centerRect(),460,0);if(e!==epoch)return;
 game.stack.unshift(card);game.held=null;game.opening=false;game.phase='review';busy=false;render();ping();
 if(cfg.mode==='easy'){
   busy=true;await nap(180);if(e!==epoch)return;busy=false;
   let m=combos(game.stack)[0];if(m){await claimSequence(m,true);return}
   nextTurn();
 } else if(!human()){await nap(480);if(e!==epoch)return;await aiReview();}
}
async function claimSequence(seq,automatic=false){
 if(!game||busy||!['ready','review'].includes(game.phase))return;
 let result=claim(game.stack,seq);
 if(!result){toast('Not a valid line. Connect 3+ adjacent Driplets of one color.');return}
 let e=epoch,p=game.turn;busy=true;game.phase='claiming';path=[];render();
 // AI and Easy show the actual traced path before the cards leave the stack.
 for(const c of seq){
  if(e!==epoch)return;path.push(c);paintPath();await nap(automatic?105:35);
 }
 let firstCard=seq[0]?cellPos(seq[0]):{y:0};$('stack-scroll').scrollTo({top:Math.max(0,firstCard.y-130),behavior:'auto'});
 await nap(260);if(e!==epoch)return;ping('claim');toast(names[p]+' claimed '+result.won.length+' card'+(result.won.length===1?'!':'s!'));
 let target=claimRect(p);
 let flights=result.won.map((c,i)=>{let el=document.querySelector('[data-uid="'+c.uid+'"]');el?.classList.add('claimed');return flight(c.image,el?.getBoundingClientRect()||centerRect(),target,420+i*45,12)});
 await Promise.all(flights);if(e!==epoch)return;
 game.players[p].won.unshift(...result.won);game.stack=result.remaining;game.logs.unshift({player:p,color:result.color,count:result.won.length,length:seq.length});
 path=[];game.phase='ready';busy=false;render();$('stack-scroll').scrollTop=0;
 if(!active().deck.length){await nap(250);if(e===epoch)nextTurn();}
 else if(!human())scheduleAI();
}
function nextTurn(){
 if(!game||busy||game.phase==='over')return;
 path=[];game.held=null;
 if(!game.players.some(p=>p.deck.length)){finish();return}
 let n=(game.turn+1)%cfg.players;
 while(!game.players[n].deck.length)n=(n+1)%cfg.players;
 game.turn=n;game.phase='ready';render();$('stack-scroll').scrollTop=0;
 if(!human())scheduleAI();else toast('Your turn!');
}
function scheduleAI(){clearTimeout(aiTimer);let e=epoch;aiTimer=setTimeout(()=>{if(e===epoch&&!human()&&game.phase==='ready'&&!busy)aiStart()},reduced?80:600)}
function aware(){return cfg.mode!=='normal'||Math.random()<.75}
async function aiStart(){
 let m=combos(game.stack)[0];
 if(m&&aware()){await claimSequence(m,true);return}
 if(active().deck.length)await drawCard();else nextTurn();
}
async function aiReview(){
 if(busy||human()||game.phase!=='review')return;
 let m=combos(game.stack)[0];
 if(m&&aware())await claimSequence(m,true);else nextTurn();
}
function finish(){
 game.phase='over';busy=false;path=[];render();
 const scores=game.players.map((p,i)=>({i,count:p.won.length})).sort((a,b)=>b.count-a.count);
 let winners=scores.filter(s=>s.count===scores[0].count),msg=winners.length>1?'Tie game!':winners[0].i===0?'You won!':names[winners[0].i]+' wins!';
 $('result-title').textContent=msg;$('result-desc').textContent=winners.length>1?winners.map(s=>names[s.i]).join(' & ')+' tied with '+scores[0].count+' claimed cards.':names[winners[0].i]+' claimed '+scores[0].count+' cards. '+game.stack.length+' card'+(game.stack.length===1?' remains':'s remain')+' unclaimed.';
 $('result-list').innerHTML=scores.map((s,i)=>'<div class="result-row"><span>'+((winners.includes(s))?'★ ':'')+names[s.i]+'</span><span>'+s.count+' cards</span></div>').join('');
 $('result-modal').hidden=false;
}
function selectCell(r,c,drag=false){
 if(!interactive())return;let cell=visibleRows(game.stack)[r]?.[c];if(!cell||cell.color==='.')return;
 let end=path[path.length-1],prev=path[path.length-2];
 if(end&&key(end)===key(cell))return;
 if(prev&&key(prev)===key(cell)){path.pop();paintPath();return}
 if(path.some(p=>key(p)===key(cell)))return;
 if(!end){path=[cell];paintPath();return}
 let dr=cell.r-end.r,dc=cell.c-end.c;
 if(cell.color!==end.color||Math.abs(dr)>1||Math.abs(dc)>1||(path.length>1&&(dr!==end.r-prev.r||dc!==end.c-prev.c))){
  if(!drag){path=[cell];paintPath();}return;
 }
 path.push(cell);paintPath();
}
const getCell=t=>t?.closest('.card-cell');
$('stack').addEventListener('pointerdown',e=>{
 let target=getCell(e.target);if(!target||!interactive())return;
 e.preventDefault();pointer=true;moved=false;
 selectCell(+target.dataset.r,+target.dataset.c,false);
 $('stack').setPointerCapture?.(e.pointerId);
});
$('stack').addEventListener('pointermove',e=>{
 if(!pointer||!interactive())return;let target=getCell(document.elementFromPoint(e.clientX,e.clientY));if(target){moved=true;selectCell(+target.dataset.r,+target.dataset.c,true)}
});
for(const ev of ['pointerup','pointercancel','lostpointercapture'])$('stack').addEventListener(ev,()=>{pointer=false});
$('stack').addEventListener('click',e=>{let t=getCell(e.target);if(t&&e.detail===0)selectCell(+t.dataset.r,+t.dataset.c,false)});
$('primary').onclick=()=>{
 if(!game||busy)return;
 if(game.phase==='over'){$('result-modal').hidden=false;return}
 if(!human())return;
 if(game.phase==='ready')drawCard();else if(game.phase==='held')placeCard();else if(game.phase==='review')nextTurn();
};
$('claim').onclick=()=>{if(interactive())claimSequence(path.slice(),false)};
$('clear').onclick=()=>{path=[];paintPath()};
$('sound').onclick=()=>{sound=!sound;$('sound').innerHTML=(sound?'♫':'♪')+' <span>Sound '+(sound?'on':'off')+'</span>';$('sound').setAttribute('aria-pressed',sound);if(sound)ping()};
function openSetup(){draft={...cfg};document.querySelectorAll('[data-players]').forEach(b=>b.classList.toggle('chosen',+b.dataset.players===draft.players));document.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('chosen',b.dataset.mode===draft.mode));$('setup-modal').hidden=false}
$('new-game').onclick=openSetup;$('help').onclick=()=>$('help-modal').hidden=false;
$('start').onclick=startGame;$('play-again').onclick=()=>{$('result-modal').hidden=true;openSetup()};$('result-close').onclick=()=>$('result-modal').hidden=true;
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>$(b.dataset.close).hidden=true);
document.querySelectorAll('[data-players]').forEach(b=>b.onclick=()=>{draft.players=+b.dataset.players;document.querySelectorAll('[data-players]').forEach(x=>x.classList.toggle('chosen',x===b))});
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{draft.mode=b.dataset.mode;document.querySelectorAll('[data-mode]').forEach(x=>x.classList.toggle('chosen',x===b))});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){for(let id of ['help-modal','setup-modal','result-modal'])if(!$(id).hidden){$(id).hidden=true;return}}});
window.addEventListener('resize',()=>{if(game)renderStack()});
for(let c of CARDS){let i=new Image();i.src=c.image}
startGame();
