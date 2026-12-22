// Small controller for the embedded original theme. Autoplay needs a user gesture.
export function createMusicController(track,notify=()=>{}){
 let enabled=true,unlocked=false,active=false,visible=true,pending=false,revision=0,playing=false;
 track.loop=true;track.volume=.28;
 const state=()=>({enabled,unlocked,playing,active,visible});
 const publish=()=>notify(state());
 const shouldPlay=()=>enabled&&unlocked&&active&&visible;
 function pause(){
  revision++;pending=false;playing=false;
  try{track.pause()}catch{}
 }
 function reconcile(gesture=false){
  if(gesture)unlocked=true;
  if(!shouldPlay()){if(pending||playing||!track.paused)pause();publish();return}
  if(pending||playing){publish();return}
  const token=++revision;pending=true;publish();
  try{
   Promise.resolve(track.play()).then(()=>{
    if(token!==revision){if(!shouldPlay())track.pause();return}
    pending=false;playing=true;publish();
   }).catch(()=>{
    if(token!==revision)return;
    pending=false;playing=false;unlocked=false;publish();
   });
  }catch{pending=false;playing=false;unlocked=false;publish()}
 }
 return {
  state,
  sync({active:nextActive,visible:nextVisible},gesture=false){active=nextActive;visible=nextVisible;reconcile(gesture)},
  toggle(){enabled=!enabled;reconcile(true)},
  stop(){active=false;pause();publish()}
 };
}
