// Talks to Sema's AI server. The anon key is public by design; the server enforces its own daily limits.
const URL_SEMA='https://pqpwjcjagdusvvwbcbdx.supabase.co/functions/v1/sema';
const ANON='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBxcHdqY2phZ2R1c3Z2d2JjYmR4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgxNzY3MzIsImV4cCI6MjExMzc1MjczMn0.dP5pKmR3Tyx9pjlgUmSya3iqknqeseVGEqts9troo3U';

// A secret kept in this browser, so each visitor only ever touches their own plans.
let memory;
function owner(){
  const make=()=>[...crypto.getRandomValues(new Uint8Array(32))].map(b=>b.toString(16).padStart(2,'0')).join('');
  try{let v=localStorage.getItem('sema-owner');if(!v){v=make();localStorage.setItem('sema-owner',v)}return v}catch{return memory||=make()}
}

const STUDIO=['draft','improve','add_item'];
export async function api(action,data={},tries=2){
  let res;
  try{
    res=await fetch(STUDIO.includes(action)?URL_SEMA.replace(/sema$/,'studio'):URL_SEMA,{method:'POST',headers:{'Content-Type':'application/json',apikey:ANON,Authorization:'Bearer '+ANON},body:JSON.stringify({action,owner:owner(),...data}),signal:AbortSignal.timeout(160000)});
  }catch(e){throw new Error(e?.name==='TimeoutError'?'This took too long. Please try again.':'No internet connection. Please try again.')}
  const out=await res.json().catch(()=>null);
  if(res.ok&&out)return out;
  // The free AI is sometimes busy for a few seconds: try once more before giving up.
  if(res.status===502&&tries>1){await new Promise(r=>setTimeout(r,5000));return api(action,data,tries-1)}
  throw new Error(out?.error||'Something went wrong. Please try again.');
}

const shortDate=iso=>new Date(iso+'T00:00:00').toLocaleDateString('en-KE',{month:'short',day:'numeric'});

// Turns a plan from the server into the shape the screens use.
export function toCampaign(c,extra={}){
  return{id:c.id,remoteId:c.id,demo:false,art:'bag',
    name:c.product_name||c.business,description:c.business,audience:c.audience,goal:c.goal,
    duration:String(c.duration_days),channels:c.channels,language:c.language,budget:c.budget??0,
    country:c.country,city:c.city,strategy:c.strategy,...extra,
    posts:(c.items||[]).map(i=>({id:i.id,day:i.day,date:shortDate(i.post_date),isoDate:i.post_date,channel:i.channel,
      title:i.idea,text:i.post_copy,status:i.status?i.status[0].toUpperCase()+i.status.slice(1):'Draft',objective:i.objective,adScript:i.ad_script,creativeBrief:i.creative_brief,creative:i.creative}))};
}

// Makes a photo small enough to store and send.
export function shrink(file,max=1280){
  return new Promise((resolve,reject)=>{
    const bad=()=>reject(new Error('That picture could not be read. Please use a JPG, PNG or WEBP.'));
    const url=URL.createObjectURL(file),img=new Image();
    img.onerror=()=>{URL.revokeObjectURL(url);bad()};
    img.onload=()=>{
      const k=Math.min(1,max/Math.max(img.width,img.height)),c=document.createElement('canvas');
      c.width=Math.max(1,Math.round(img.width*k));c.height=Math.max(1,Math.round(img.height*k));
      const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(img,0,0,c.width,c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg',.82));
    };
    img.src=url;
  });
}

// The same chat service the side panel uses.
const URL_CHAT=URL_SEMA.replace(/sema$/,'chat');
export async function askAI(messages){
  let res;
  try{res=await fetch(URL_CHAT,{method:'POST',headers:{'Content-Type':'application/json',apikey:ANON,Authorization:'Bearer '+ANON},body:JSON.stringify({owner:owner(),page:'/app/planner',messages}),signal:AbortSignal.timeout(90000)})}
  catch{throw new Error('No internet connection. Please try again.')}
  const out=await res.json().catch(()=>({}));
  if(!res.ok||!out.reply)throw new Error(out.error||'The AI did not answer. Please try again.');
  return out.reply;
}

// A picture for a post. Saved posts keep theirs; pass again:true for a new one.
const URL_PICTURE=URL_SEMA.replace(/sema$/,'picture');
export async function makePicture(data){
  let res;
  try{res=await fetch(URL_PICTURE,{method:'POST',headers:{'Content-Type':'application/json',apikey:ANON,Authorization:'Bearer '+ANON},body:JSON.stringify({owner:owner(),...data}),signal:AbortSignal.timeout(90000)})}
  catch{throw new Error('No internet connection. Please try again.')}
  const out=await res.json().catch(()=>({}));
  if(!res.ok||!out.url)throw new Error(out.error||'The picture tool did not answer. Please try again.');
  return out.url;
}
