// Progression is independent of card ownership, matching rules and survival.
export const CAREER_KEY='dizzy-drip-dojo-career-v1';
export const XP_PER_LEVEL=100;
export const CARD_POINTS=10;
export const CARD_XP=5;
export const DEFAULT_POINT_CAP=200;
export const POINT_CAP_OPTIONS=[100,200,300,500];
export const normalizePointCap=cap=>POINT_CAP_OPTIONS.includes(cap)?cap:DEFAULT_POINT_CAP;
export const BELTS=[
 {level:1,name:'White Belt',color:'#ffffff',ink:'#28262a'},
 {level:2,name:'Yellow Belt',color:'#f6df32',ink:'#28262a'},
 {level:4,name:'Blue Belt',color:'#80abd5',ink:'#28262a'},
 {level:7,name:'Red Belt',color:'#ed5d68',ink:'#28262a'},
 {level:10,name:'Black Belt',color:'#28262a',ink:'#ffffff'}
];
export const REWARDS=[
 {id:'first-set',icon:'✦',name:'First Set',desc:'Score your first set',test:p=>p.sets>=1},
 {id:'yellow-belt',icon:'Ⅱ',name:'Yellow Belt',desc:'Reach Level 2',test:p=>levelFor(p.xp)>=2},
 {id:'survivor',icon:'★',name:'Last Standing',desc:'Win your first Career match',test:p=>p.wins>=1},
 {id:'streak',icon:'↗',name:'Stack Master',desc:'Score a connection of 5+ Driplets',test:p=>p.longest>=5},
 {id:'reborn',icon:'↻',name:'Second Wind',desc:'Recycle your reserve in a Career match',test:p=>p.recycles>=1},
 {id:'ten-sets',icon:'✹',name:'Combo Collector',desc:'Score 10 sets in Career',test:p=>p.sets>=10},
 {id:'blue-belt',icon:'Ⅳ',name:'Blue Belt',desc:'Reach Level 4',test:p=>levelFor(p.xp)>=4},
 {id:'five-wins',icon:'♛',name:'Dojo Champion',desc:'Win 5 Career matches',test:p=>p.wins>=5},
 {id:'red-belt',icon:'Ⅶ',name:'Red Belt',desc:'Reach Level 7',test:p=>levelFor(p.xp)>=7},
 {id:'black-belt',icon:'Ⅹ',name:'Black Belt',desc:'Reach Level 10',test:p=>levelFor(p.xp)>=10}
];
export const levelFor=xp=>Math.floor(Math.max(0,xp)/XP_PER_LEVEL)+1;
export function beltFor(xp){return BELTS.slice().reverse().find(b=>levelFor(xp)>=b.level)||BELTS[0]}
export function careerProgress(xp){return {level:levelFor(xp),inLevel:xp%XP_PER_LEVEL,next:levelFor(xp)*XP_PER_LEVEL,belt:beltFor(xp)}}
export const freshCareer=()=>({version:1,xp:0,points:0,matches:0,wins:0,sets:0,cards:0,longest:0,recycles:0,history:[],settled:[],unlocked:[],equipped:null});
export const matchStats=()=>({points:0,xp:0,sets:0,scoredSets:0,cardIds:[],scoredCards:0,longest:0,scoredLongest:0});
export function scoreClaim(stats,won,length,cap=DEFAULT_POINT_CAP){
 // Count each distinct physical card touched by THIS valid claim, never character cells.
 // Reclaimed reserve cards may score again; a match-winning cap bounds repeat scoring.
 if(reachedPointCap(stats,cap))return {points:0,xp:0,count:0};
 const ids=[...new Set(won.map(c=>c.uid))], known=new Set(stats.cardIds);
 const count=ids.length, points=Math.min(CARD_POINTS*count,Math.max(0,cap-stats.points));
 const xp=points>0?CARD_XP*count:0;
 stats.points+=points;stats.xp+=xp;stats.sets++;stats.longest=Math.max(stats.longest,length);
 stats.cardIds.push(...ids.filter(uid=>!known.has(uid)));
 if(points>0){stats.scoredCards=(stats.scoredCards||0)+count;stats.scoredSets++;stats.scoredLongest=Math.max(stats.scoredLongest,length)}
 return {points,xp,count};
}
export const reachedPointCap=(stats,cap=DEFAULT_POINT_CAP)=>stats.points>=cap;
// A cap winner finishes first; previously eliminated seats retain their recorded places.
// Rank remaining survivors by points, then by table-seat order to break a tie.
export function assignCapPlacements(players,winner){
 const survivors=players.map((p,i)=>({p,i})).filter(x=>!x.p.eliminated&&x.i!==winner)
  .sort((a,b)=>b.p.score.points-a.p.score.points||a.i-b.i);
 players[winner].place=1;
 survivors.forEach(({p},index)=>p.place=index+2);
}
export function careerAward(stats,won){
 return {points:stats.points+(won?100:0),xp:stats.xp+10+(won?50:0)};
}
export function settleCareer(profile,result){
 // Only a concluded personal Career run settles, and its ID can never settle twice.
 if(result.gameType!=='career'||!result.id||profile.settled.includes(result.id)||!Number.isInteger(result.place)||result.place<1||result.place>result.players)return {profile,award:null};
 const won=result.place===1,earn=careerAward(result.stats,won),s=result.stats;
 const next={...profile,xp:profile.xp+earn.xp,points:profile.points+earn.points,matches:profile.matches+1,wins:profile.wins+Number(won),sets:profile.sets+s.scoredSets,cards:profile.cards+(s.scoredCards??s.cardIds.length),longest:Math.max(profile.longest,s.scoredLongest),recycles:profile.recycles+result.recycles,
  settled:[...profile.settled,result.id],history:[{id:result.id,date:result.date,place:result.place,players:result.players,difficulty:result.difficulty,matchPoints:s.points,points:earn.points,xp:earn.xp,sets:s.sets,cards:s.cardIds.length,scoredCards:s.scoredCards??s.cardIds.length,finishReason:result.finishReason||'survival',pointCap:result.pointCap??DEFAULT_POINT_CAP,longest:s.longest,recycles:result.recycles},...profile.history].slice(0,20)};
 const unlocked=REWARDS.filter(r=>r.test(next)).map(r=>r.id);
 const newly=unlocked.filter(id=>!profile.unlocked.includes(id));
 next.unlocked=[...new Set([...profile.unlocked,...unlocked])];
 return {profile:next,award:{...earn,won,place:result.place,newly,levels:levelFor(next.xp)-levelFor(profile.xp)}};
}
export function equipReward(profile,id){
 return id===null||profile.unlocked.includes(id)?{...profile,equipped:id}:profile;
}
const countFields=['xp','points','matches','wins','sets','cards','longest','recycles'];
const nonnegative=n=>Number.isSafeInteger(n)&&n>=0;
const validDate=d=>typeof d==='string'&&Number.isFinite(Date.parse(d));
function validHistory(h){return h&&typeof h.id==='string'&&validDate(h.date)&&['easy','normal','hard'].includes(h.difficulty)&&[2,3,4].includes(h.players)&&Number.isInteger(h.place)&&h.place>=1&&h.place<=h.players&&['matchPoints','points','xp','sets','cards','longest','recycles'].every(k=>nonnegative(h[k]))&&(h.scoredCards===undefined||nonnegative(h.scoredCards))&&(h.finishReason===undefined||['survival','cap','forfeit'].includes(h.finishReason))&&(h.pointCap===undefined||POINT_CAP_OPTIONS.includes(h.pointCap))}
function validProfile(p){return p&&p.version===1&&countFields.every(k=>nonnegative(p[k]))&&p.wins<=p.matches&&Array.isArray(p.settled)&&p.settled.every(id=>typeof id==='string')&&new Set(p.settled).size===p.settled.length&&p.settled.length===p.matches&&Array.isArray(p.history)&&p.history.every(h=>validHistory(h)&&p.settled.includes(h.id))&&Array.isArray(p.unlocked)&&p.unlocked.every(id=>REWARDS.some(r=>r.id===id))&&(p.equipped===null||p.unlocked.includes(p.equipped))}
export function loadCareer(storage){
 try{
  if(!storage)throw Error('Storage unavailable');
  const raw=storage.getItem(CAREER_KEY);
  if(raw===null)return {profile:freshCareer(),persistent:true};
  const parsed=JSON.parse(raw);
  if(!validProfile(parsed))throw Error('Unrecognized profile');
  return {profile:parsed,persistent:true};
 }catch{return {profile:freshCareer(),persistent:false}}
}
export function saveCareer(storage,profile){
 try{if(!storage)throw Error('Storage unavailable');storage.setItem(CAREER_KEY,JSON.stringify(profile));return true}catch{return false}
}
