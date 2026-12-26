import React,{useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {api} from './api.js';
import {CallSema} from './call.jsx';

// The anon key is public by design; the chat function enforces its own daily limits.
const URL_CHAT='https://pqpwjcjagdusvvwbcbdx.supabase.co/functions/v1/chat';
const ANON='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBxcHdqY2phZ2R1c3Z2d2JjYmR4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgxNzY3MzIsImV4cCI6MjExMzc1MjczMn0.dP5pKmR3Tyx9pjlgUmSya3iqknqeseVGEqts9troo3U';
const NAMES={'/':'Home','/signup':'Sign Up','/playground':'Try a plan','/how-it-works':'How It Works','/faq':'FAQ'};
const pageName=p=>NAMES[p]||p.split('/').pop().replace(/^./,c=>c.toUpperCase());
// Ready-made questions for each category: label, icon, questions.
const tools=[
['Campaign','🎯',['Plan a 2-week campaign to get more customers. Ask me what you need first.','Plan a launch campaign for a new product. Ask me about it first.','Plan a holiday or end-month offer campaign for my business.','Who should my campaign target? Help me describe my best customer.','Turn my sales goal into a simple campaign plan, step by step.']],
['Branding','🎨',['Suggest 5 names for my business. Ask me what I sell first.','Write 5 short slogans for my business.','Suggest brand colours and a simple logo idea for my business.','Help me choose a brand voice and show me 2 examples.','What makes my business different? Ask me questions to find out.']],
['Posts','✍',['Write 3 posts to introduce my business.','Write a post about a special offer. Use [PRICE] for the price.','Write 3 short Telegram messages to get orders this week.','Write a post that asks my customers to share feedback.','Give me 10 post ideas for this month.']],
['Ad script','🎬',['Write a 30-second video ad script for my business.','Write a 15-second reel script with a strong first line.','Write a short radio ad for my business.','Write 3 ad headlines and pick the best one.','Plan a simple photo ad I can shoot on my phone.']],
['Calendar','📅',['Plan my next 7 days of content.','Make a 30-day content calendar, one line per day.','What are the best days and times for me to post?','Plan 1 week of posts around a weekend offer.','Which upcoming holidays in Kenya can I use for my marketing?']],
['Money check','💰',['Help me set a small monthly marketing budget.','How many sales do I need to cover what I spend on an ad?','How should I price a special offer without losing money?','What free marketing can I do this week?','Which should I try first: paid ads or free posts?']]];

export const openChat=()=>window.dispatchEvent(new Event('sema-chat'));
export const PanelIcon=()=><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3.5"/><path d="M15.5 9v6"/></svg>;
export const Spark=({size=18})=><svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M11 2l2.2 6.8L20 11l-6.8 2.2L11 20l-2.2-6.8L2 11l6.8-2.2zM19 15l1 3 3 1-3 1-1 3-1-3-3-1 3-1z"/></svg>;

function owner(){
  const make=()=>[...crypto.getRandomValues(new Uint8Array(24))].map(b=>b.toString(16).padStart(2,'0')).join('');
  try{let v=localStorage.getItem('sema-chat-device');if(!v){v=make();localStorage.setItem('sema-chat-device',v)}return v}catch{return make()}
}
const saved=()=>{try{return JSON.parse(sessionStorage.getItem('sema-chat'))||[]}catch{return []}};
const route=()=>location.hash.slice(1).split('?')[0]||'/';

const Ear=()=>window.SpeechRecognition||window.webkitSpeechRecognition;
// The voice interview: one short question at a time, then Sema builds the campaign itself.
const QUESTIONS=[
  ['name','Hi, I am Sema. What is your business called?'],
  ['description','Nice. What do you sell?'],
  ['audience','Who usually buys from you?'],
  ['goal','What do you want most: more sales, more enquiries, or more people knowing you?'],
  ['duration','How long should the campaign run: 7, 14 or 30 days?']];
// The choice mentioned last wins, so "7, 14 or 30? 14" means 14.
const pick=(text,choices)=>{let best='',at=-1;for(const[value,pattern]of choices)for(const m of String(text).matchAll(pattern))if(m.index>at){at=m.index;best=value}return best};
const days=t=>pick(t,[['30',/\b30\b|thirty|month/gi],['14',/\b14\b|\b1 4\b|fourteen|forty|\b40\b|fortnight|(two|2) weeks/gi],['7',/\b7\b|seven|(one|1|a) week/gi]]);
const goalOf=t=>pick(t,[['More sales',/sale|sell|sails|cells|money|revenue|order|customer/gi],['More inquiries',/enquir|inquir|leads?\b|phone calls/gi],['Brand awareness',/knowing|awareness|aware|popular|\bbrand/gi]]);
const CHOICES={goal:['More sales','More enquiries','People knowing you'],duration:['7 days','14 days','30 days']};
// What Sema writes down: the answer without lead-ins like "my business is called".
const LEAD={description:/^(we |i )(sell|make|offer|do|provide)( |$)/i,audience:/^(mostly |usually |mainly )?(it'?s |it is |they are )?/i};
const INTRO=/^(?:(?:my|our) (?:business|company|shop|brand)(?:'s)?(?: name)?\b|(?:the )?(?:business|company|shop|brand)(?:'s)? name\b|(?:the )?name of (?:my|our|the) (?:business|company|shop|brand)\b|(?:the )?(?:business|company|shop|brand)(?= (?:is|call|called|named)\b)|it'?s (?=call|named)|it is (?=call|named)|we are (?=call|named)|we're (?=call|named)|i am (?=call|named))/i;
export function nameOf(words){
  let t=words.trim().replace(/^(?:(?:um+|uh+)\b[,.]?\s*)+/i,'');
  const intro=t.match(INTRO);
  t=intro?t.slice(intro[0].length).replace(/^\s*(?:is\b)?\s*(?:(?:call ed|called|call|named)\b)?/i,''):t.replace(/^(?:it'?s |it is )?(?:called|named)\b/i,'');
  return t.replace(/[.?!]+$/,'').trim();
}
const noteOf=(key,words)=>key==='duration'?days(words):key==='goal'?goalOf(words):key==='name'?nameOf(words):words.trim().replace(LEAD[key],'').replace(/[.?!]+$/,'').trim();
const NOTES={name:'Business',description:'Sells',audience:'Customers',goal:'Goal',duration:'Days'};
const again=/^\s*(no\b|nope\b|wrong|change|go back|that'?s wrong|that is wrong|not correct|start again)/i;
const notYet=/\b(not|don'?t|do not|never|wait|later|stop)\b/i;
const BLOCKED='The microphone is blocked. Click the icon at the left of the address bar, set Microphone to Allow, then tap the mic button. Or type your answers below.';
const yes=/\b(yes|yeah|yep|sure|ok|okay|correct|go ahead|build|please do|sawa|ndio)\b/i;
async function build(brief){
  try{
    const out=await api('generate',{brief:{product_name:brief.name,business:brief.description,audience:brief.audience,goal:brief.goal,duration_days:Number(brief.duration),channels:['Facebook','Instagram','Email','Telegram'],country:'Kenya',language:'English'}});
    window.semaAddPlan?.(out);
    return true;
  }catch{return false}
}
function Voice({ask,onEnd,onBuilt}){
  const[typed,setTyped]=useState(''),[notes,setNotes]=useState({}),[state,setState]=useState('connecting'),[said,setSaid]=useState(''),[heard,setHeard]=useState(''),[muted,setMuted]=useState(false),[problem,setProblem]=useState('');
  const live=useRef({on:true,muted:false,busy:true,ear:null,timer:0,step:0,brief:{},misses:0,line:'',turn:0,audio:null}),askRef=useRef(ask);askRef.current=ask;
  function listen(){
    const v=live.current,Ctor=Ear();clearTimeout(v.timer);
    if(!Ctor||!v.on||v.muted||v.busy)return;
    const ear=new Ctor();v.ear=ear;ear.lang='en-KE';ear.interimResults=true;ear.continuous=true;let pause=0;let words='',alts=[];ear.maxAlternatives=5;
    ear.onstart=()=>{setState('listening');setProblem('');if(v.beeped!==v.turn){v.beeped=v.turn;beep()}};
    ear.onresult=e=>{words=[...e.results].map(r=>r[0].transcript).join('');setHeard(words);alts=[1,2,3,4].map(i=>[...e.results].map(r=>(r[i]||r[0]).transcript).join(''));// Wait for a real pause before answering, and longer if only the start of a sentence was said.
      clearTimeout(pause);const half=(v.step===0&&!nameOf(words))||/\b(is|are|called|call|named|and|we|i|the|my|our|to|a|sell|make|offer|provide|do|for|in|with|from)\s*$/i.test(words.trim());
      pause=setTimeout(()=>{try{ear.stop()}catch{}},half?5000:2000)};
    ear.onerror=e=>{if(['not-allowed','service-not-allowed','audio-capture','network'].includes(e.error)){v.muted=true;setMuted(true);setState('muted');setProblem(e.error==='network'?'Voice needs an internet connection. You can type your answers below.':e.error==='audio-capture'?'No microphone was found. You can type your answers below.':BLOCKED)}};
    ear.onend=()=>{
      clearTimeout(pause);
      if(v.ear!==ear||!v.on)return;
      if(v.muted)return setState('muted');
      // Chrome sometimes stops before marking the words final: keep what it heard.
      const got=words.trim(),plain=t=>t.toLowerCase().replace(/[^a-z0-9 ]/g,'');
      if(got&&!(got.length>30&&plain(v.line).includes(plain(got)))){v.misses=0;return answer(got,alts)}
      if(v.step>QUESTIONS.length)return void(v.timer=setTimeout(listen,400));
      if(++v.misses<3)return speak('Sorry, I did not hear you. '+ask_again());
      v.muted=true;setMuted(true);setState('muted');setProblem('I could not hear you. Check your microphone, then tap the mic button.');
    };
    setState(q=>q==='speaking'||q==='thinking'?'connecting':q);try{ear.start()}catch{v.timer=setTimeout(listen,800)}
  }
  const summary=b=>`your business is ${b.name}, you sell ${b.description}, your customers are ${b.audience}, your goal is ${b.goal.toLowerCase()}, for ${b.duration} days`;
  const ask_again=()=>{const v=live.current;return v.step<QUESTIONS.length?QUESTIONS[v.step][1].replace('Hi, I am Sema. ','').replace('Nice. ',''):'Shall I build the campaign? Say yes or no.'};
  // A short beep tells the person the microphone is open.
  function beep(){try{const v=live.current,a=v.audio||=new AudioContext(),o=a.createOscillator(),g=a.createGain();o.frequency.value=880;g.gain.value=.06;o.connect(g);g.connect(a.destination);o.start();o.stop(a.currentTime+.09)}catch{}}
  function tap(choice){const v=live.current;v.turn++;v.ear?.abort();v.ear=null;clearTimeout(v.timer);window.speechSynthesis?.cancel();setHeard(choice);answer(choice)}
  // Speak a line, then open the microphone again (never while Sema is talking).
  function speak(line,then){
    const v=live.current;if(!v.on)return;v.busy=true;v.line=line;setSaid(line);setState('speaking');
    let done=false,guard=0;const turn=++v.turn;
    const next=()=>{if(done||!v.on||turn!==v.turn)return;done=true;clearTimeout(guard);v.busy=false;if(then)then();else if(v.muted)setState('muted');else v.timer=setTimeout(listen,80)};
    if(!window.speechSynthesis)return next();
    const say=new SpeechSynthesisUtterance(line.replace(/[\[\]*#]/g,''));say.onend=next;say.onerror=next;
    guard=setTimeout(next,4000+line.length*90);window.speechSynthesis.cancel();window.speechSynthesis.speak(say);
  }
  async function answer(words,alts=[]){
    const v=live.current;v.busy=true;
    setHeard(words);
    if(v.step<QUESTIONS.length){
      if(v.step&&again.test(words)){v.step--;delete v.brief[QUESTIONS[v.step][0]];setNotes({...v.brief});return speak('Sorry about that. '+ask_again())}
      const key=QUESTIONS[v.step][0],note=key==='name'?nameOf(words):[words,...alts].map(t=>noteOf(key,t)).find(Boolean);
      if(!note&&key==='name')return speak('Yes, and what is the name? Say just the name.');
      if(!note)return speak('Sorry, I did not get that. '+(CHOICES[key]?'Say it after the beep, or tap it on the screen. ':'')+ask_again());
      v.brief[key]=note;v.step++;setNotes({...v.brief});
      if(v.step<QUESTIONS.length)return speak(`Got it: ${note}. ${QUESTIONS[v.step][1].replace('Nice. ','')}`);
      return speak(`Got it. Let me check: ${summary(v.brief)}. Shall I build the campaign? Say yes or no.`);
    }
    if(v.step===QUESTIONS.length){
      const change={goal:goalOf(words),duration:days(words)};
      if(!yes.test(words)&&(change.goal||change.duration)){for(const k in change)if(change[k])v.brief[k]=change[k];setNotes({...v.brief});return speak(`Changed. Let me check: ${summary(v.brief)}. Shall I build the campaign? Say yes or no.`)}
      if(again.test(words)){v.step=0;v.brief={};setNotes({});return speak('No problem, we will start again. What is your business called?')}
      if(!yes.test(words)||notYet.test(words))return speak('Please say yes to build it, or no to start again.');
      v.step++;setState('thinking');setSaid('Building your campaign…');setHeard('');
      const ok=await build(v.brief);if(!v.on)return;
      if(!ok)return speak('Sorry, the AI is busy right now. Open the Campaign Planner and try again in a minute.',()=>{if(v.on&&!v.muted)listen()});
      return speak(`Done. Your ${v.brief.duration} day campaign for ${v.brief.name} is in the calendar as drafts. Nothing is posted until you approve. Ask me anything.`,()=>{onBuilt();if(v.on&&!v.muted)listen()});
    }
    setState('thinking');
    const reply=await askRef.current(words);
    if(!v.on)return;
    speak(reply||'I could not get an answer. Please try again.');
  }
  useEffect(()=>{const v=live.current;v.on=true;
    const start=()=>{if(v.on)v.timer=setTimeout(()=>speak(QUESTIONS[v.step][1]),300)};
    const noMic=message=>{if(!v.on)return;v.muted=true;setMuted(true);setProblem(message);start()};
    if(!Ear())noMic('Voice listening needs Google Chrome. Type your answers below.');
    else if(!navigator.mediaDevices?.getUserMedia)start();
    else navigator.mediaDevices.getUserMedia({audio:true}).then(stream=>{stream.getTracks().forEach(t=>t.stop());start()},()=>noMic(BLOCKED));
    return()=>{v.on=false;clearTimeout(v.timer);v.ear?.abort();window.speechSynthesis?.cancel()}},[]);
  function toggle(){const v=live.current;v.muted=!v.muted;v.misses=0;setMuted(v.muted);setProblem('');if(v.muted){v.ear?.abort();setState('muted')}else listen()}
  const label={connecting:'Connecting your voice… tap Allow if Chrome asks',listening:'Listening…',thinking:'Sema is thinking…',speaking:'Sema is speaking…',muted:'Microphone is off'}[state];
  return <div className={'voice voice-'+state}>
    <div className="voice-orb" aria-hidden="true"><span>{[0,1,2,3,4].map(i=><i key={i}/>)}</span></div>
    <p className="voice-state" role="status">{problem||label}</p>
    <p className="voice-said">{said}</p>
    <p className="voice-heard">{heard&&`You said: ${heard}`}</p>
    <ul className="voice-notes" aria-label="Noted so far">{Object.entries(notes).map(([k,val])=><li key={k}>✓ {NOTES[k]}: {val}</li>)}</ul>
    {CHOICES[QUESTIONS[Object.keys(notes).length]?.[0]]&&<div className="voice-choices">{CHOICES[QUESTIONS[Object.keys(notes).length][0]].map(c=><button type="button" key={c} onClick={()=>tap(c==='People knowing you'?'Brand awareness':c)}>{c}</button>)}</div>}
    <form className="voice-type" onSubmit={e=>{e.preventDefault();const words=typed.trim();if(!words||state==='thinking')return;setTyped('');tap(words)}}><input value={typed} onChange={e=>setTyped(e.target.value)} placeholder="Or type your answer…" aria-label="Type your answer"/><button type="submit" disabled={state==='thinking'}>Send</button></form>
    <div className="voice-actions"><button type="button" className={'voice-mic'+(muted?' off':'')} onClick={toggle} aria-pressed={muted} aria-label={muted?'Turn microphone on':'Turn microphone off'}>{muted?'🔇':'🎙'}</button><button type="button" className="voice-end" onClick={onEnd}>End call</button></div>
  </div>;
}

export function Chat(){
  const[open,setOpen]=useState(false),[path,setPath]=useState(route),[list,setList]=useState(saved),[text,setText]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[call,setCall]=useState(false),[topic,setTopic]=useState('Campaign');
  const ideas=useRef(null);
  const end=useRef(null),input=useRef(null),device=useRef('');
  useEffect(()=>{const show=()=>{setCall(true);setOpen(v=>!v)},move=()=>setPath(route()),key=e=>{if(e.key==='Escape'){setCall(false);setOpen(false)}};window.addEventListener('sema-chat',show);window.addEventListener('hashchange',move);document.addEventListener('keydown',key);return()=>{window.removeEventListener('sema-chat',show);window.removeEventListener('hashchange',move);document.removeEventListener('keydown',key)}},[]);
  useEffect(()=>{try{sessionStorage.setItem('sema-chat',JSON.stringify(list.slice(-30)))}catch{}},[list]);
  useEffect(()=>{if(open)end.current?.scrollIntoView({block:'nearest'})},[list,busy,error,open]);
  useEffect(()=>{if(open&&!call)input.current?.focus()},[open,call]);
  // On a wide screen the website shrinks to sit beside the panel; zoom keeps its layout the same.
  useEffect(()=>{
    if(!open)return;
    const page=document.getElementById('root');
    const fit=()=>{const wide=window.innerWidth>=900;document.body.style.paddingRight=wide?'380px':'';page.style.zoom=wide?String((window.innerWidth-380)/window.innerWidth):''};
    fit();window.addEventListener('resize',fit);
    return()=>{window.removeEventListener('resize',fit);document.body.style.paddingRight='';page.style.zoom=''};
  },[open]);
  async function send(message){
    const words=message.trim();if(!words||busy)return;
    setTopic('');
    const next=[...list,{role:'user',text:words}];setList(next);setText('');setError('');setBusy(true);
    try{
      device.current||=owner();
      const res=await fetch(URL_CHAT,{method:'POST',headers:{'Content-Type':'application/json',apikey:ANON,Authorization:'Bearer '+ANON},body:JSON.stringify({owner:device.current,page:path,messages:next.map(({role,text})=>({role,text}))})});
      const data=await res.json().catch(()=>({}));
      if(!res.ok||!data.reply)throw new Error(data.error||'The AI did not answer. Please try again.');
      setList([...next,{role:'model',text:data.reply,page:data.page}]);return data.reply;
    }catch(e){setList(list);setText(words);setError(e instanceof TypeError?'No internet connection. Please try again.':e.message)}
    finally{setBusy(false)}
  }
  const close=()=>{setCall(false);setOpen(false)};
  return <>
    <CallSema/>
    {!open&&<button type="button" className="chat-float" onClick={()=>{setCall(true);setOpen(true)}} aria-label="Ask Sema, your marketing co-pilot">
      <img src="/assets/sema-robot.webp" alt="" width="360" height="360"/>
      <span className="ask-box"><b>Sema AI</b><small>Your Marketing<br/>Co-Pilot</small><span className="ask-pill">Ask Sema →</span></span>
    </button>}
    {open&&createPortal(<section className={'chat-panel'+(call?' calling':'')} role="dialog" aria-label="Sema Studio">
      <div className="chat-head"><span><Spark/> Sema Studio</span><span><button type="button" className="chat-talk" onClick={()=>setCall(!call)}>{call?'💬 Chat':'🎙 Talk'}</button><button type="button" className="chat-close" onClick={close} aria-label="Close side panel" title="Close side panel"><PanelIcon/></button></span></div>
      <div className="studio">
        {call&&<div className="studio-voice"><Voice ask={send} onEnd={()=>setCall(false)} onBuilt={()=>{location.hash='/app/calendar';if(window.innerWidth<900)close()}}/></div>}
        <div className="studio-chat">
          <div className="studio-tools">{tools.map(([name,icon])=><button type="button" key={name} className={topic===name?'on':''} aria-pressed={topic===name} onClick={()=>{setTopic(name);setTimeout(()=>ideas.current?.scrollIntoView({block:'nearest',behavior:'smooth'}),50)}}><span aria-hidden="true">{icon}</span>{name}</button>)}</div>
          <div className="chat-list" aria-live="polite">
            <p className="chat-msg">Hi, I'm Sema. Tap a ready-made question, type, or talk to me about your campaign, branding or posts.</p>
            {list.map((m,i)=><div key={i} className={'chat-msg'+(m.role==='user'?' mine':'')}>{m.text}{m.page&&<a href={'#'+m.page} onClick={close}>Open {pageName(m.page)}</a>}</div>)}
            {busy&&<p className="chat-msg chat-busy" aria-label="Sema is typing"><i/><i/><i/></p>}
            {error&&<p className="chat-error" role="alert">{error}</p>}
            {topic&&!busy&&<div className="studio-ideas" ref={ideas}><b>{topic} ideas. Tap one:</b>{tools.find(([n])=>n===topic)[2].map(q=><button type="button" key={q} onClick={()=>send(q)}>{q}</button>)}</div>}
            <div ref={end}/>
          </div>
          <nav className="studio-links" aria-label="Open in the app">{[['Planner','/app/planner'],['Calendar','/app/calendar'],['Creative','/app/creative'],['Ads','/app/ads'],['Saved','/app/saved']].map(([n,to])=><a key={n} href={'#'+to} onClick={close}>{n}</a>)}</nav>
          <form onSubmit={e=>{e.preventDefault();send(text)}}>
            <input ref={input} value={text} maxLength={1000} onChange={e=>setText(e.target.value)} placeholder="Ask about your campaign or brand" aria-label="Your message"/>
            <button type="submit" disabled={busy||!text.trim()}>Send</button>
          </form>
        </div>
      </div>
    </section>,document.body)}
  </>;
}
