// "Call Sema": talk to the AI receptionist in the browser. Hidden until a public key is set.
import React,{useEffect,useRef,useState} from 'react';
import {CALL_PROVIDER,VAPI_PUBLIC_KEY,VAPI_ASSISTANT_ID,RETELL_PUBLIC_KEY,RETELL_AGENT_ID} from './call-config.js';
import {SHOP,GREETING,PROMPT} from './call-shop.js';

const MAX_SECONDS=180; // protects the free credit
const assistant={
  name:'Sema receptionist',firstMessage:GREETING,maxDurationSeconds:MAX_SECONDS,
  model:{provider:'openai',model:'gpt-4o-mini',messages:[{role:'system',content:PROMPT}]},
  voice:{provider:'vapi',voiceId:'Elliot'},
  transcriber:{provider:'deepgram',model:'nova-2',language:'en'}
};

// Each starter returns a function that hangs up.
async function startVapi(on){
  const mod=await import('@vapi-ai/web');
  const Vapi=mod.default?.default||mod.default;
  const vapi=new Vapi(VAPI_PUBLIC_KEY);
  vapi.on('call-start',on.live);vapi.on('call-end',on.end);vapi.on('error',on.fail);
  const stop=()=>{try{vapi.stop()}catch{}};
  on.ready(stop);
  const call=await vapi.start(VAPI_ASSISTANT_ID||assistant);
  if(!call)on.fail();
  return stop;
}
async function startRetell(on){
  const {RetellClient}=await import('retell-client-js-sdk');
  const session=new RetellClient({key:RETELL_PUBLIC_KEY}).createWebCall({
    agent_id:RETELL_AGENT_ID,
    hooks:{onStatus:s=>{if(s==='live')on.live()},onEnd:on.end,onError:e=>{if(session?.status==='ended')on.fail(e)}}
  });
  const stop=()=>{Promise.resolve(session.end()).catch(()=>{})};
  on.ready(stop);
  await session.ready;
  return stop;
}

const Phone=()=><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/></svg>;

export function CallSema(){
  const[open,setOpen]=useState(false),[state,setState]=useState('idle'),[seconds,setSeconds]=useState(0);
  const hang=useRef(null),attempt=useRef(0),main=useRef(null);
  function hangUp(next='ended'){attempt.current++;hang.current?.();hang.current=null;setState(next)}
  async function call(){
    hang.current?.();hang.current=null;
    const id=++attempt.current,current=()=>attempt.current===id;
    let wasLive=false;
    setState('connecting');setSeconds(0);
    try{ // ask for the microphone first, so a refusal gets a clear message
      const mic=await navigator.mediaDevices.getUserMedia({audio:true});
      mic.getTracks().forEach(t=>t.stop());
    }catch{if(current())setState('nomic');return}
    if(!current())return;
    const on={
      live:()=>{if(current()){wasLive=true;setState('live')}},
      end:()=>{if(current()){attempt.current++;hang.current=null;setState(wasLive?'ended':'failed')}},
      fail:e=>{if(current()){console.warn('Call Sema failed',e);hangUp('failed')}},
      ready:stop=>{if(current())hang.current=stop;else stop()}
    };
    try{
      const stop=await(CALL_PROVIDER==='retell'?startRetell(on):startVapi(on));
      if(attempt.current!==id&&hang.current!==stop)stop();
    }catch(e){on.fail(e)}
  }
  const close=()=>{hangUp('idle');setOpen(false)};
  useEffect(()=>()=>{attempt.current++;hang.current?.()},[]);
  useEffect(()=>{
    if(!open)return;main.current?.focus();
    const key=e=>{if(e.key==='Escape')close()};
    document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key);
  },[open]);
  useEffect(()=>{
    if(state==='connecting'){const t=setTimeout(()=>hangUp('failed'),25000);return()=>clearTimeout(t)}
    if(state==='live'){const t=setInterval(()=>setSeconds(s=>s+1),1000);return()=>clearInterval(t)}
  },[state]);
  useEffect(()=>{if(state==='live'&&seconds>=MAX_SECONDS)hangUp()},[seconds]);
  if(!CALL_PROVIDER)return null;
  const busy=state==='connecting'||state==='live';
  const text={idle:`Speak to our AI receptionist at ${SHOP}, a made-up demo shop. Calls last up to 3 minutes.`,
    connecting:'Connecting…',
    live:`On the call · ${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}. Ask about prices, hours or an order.`,
    ended:'Call ended. Thank you for calling.',
    nomic:'Sema cannot hear you. Allow the microphone for this site, then try again.',
    failed:'The call did not connect. Please try again.'}[state];
  return <>
    {!open&&<button type="button" className="call-float" onClick={()=>setOpen(true)}><Phone/><span>Call Sema</span></button>}
    {open&&<section className={'call-card'+(state==='live'?' live':'')} role="dialog" aria-label="Call Sema">
      <button type="button" className="call-x" onClick={close} aria-label="Close call window">×</button>
      <img src="/assets/sema-robot.webp" alt="" width="72" height="72"/>
      <b>Call Sema</b>
      <p aria-live="polite">{text}</p>
      <button ref={main} type="button" className={'call-go'+(busy?' stop':'')} onClick={busy?()=>hangUp():call}><Phone/>{busy?'Hang up':state==='idle'?'Start call':'Call again'}</button>
    </section>}
  </>;
}
