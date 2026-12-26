// The Voice Agent page: a receptionist built from the user's own campaign, tried as a call in the browser.
import React,{useEffect,useRef,useState} from 'react';
import {CALL_PROVIDER,VAPI_PUBLIC_KEY,RETELL_PUBLIC_KEY,RETELL_AGENT_ID} from './call-config.js';
import {agentFor} from './call-agent.js';

const MAX_SECONDS=120; // protects the free credit
const assistantFor=agent=>({
  name:'Sema voice agent',firstMessage:agent.greeting,maxDurationSeconds:MAX_SECONDS,
  model:{provider:'openai',model:'gpt-4o-mini',messages:[{role:'system',content:agent.prompt}]},
  voice:{provider:'vapi',voiceId:'Elliot'},
  transcriber:{provider:'deepgram',model:'nova-2',language:'en'}
});

// Each starter returns a function that hangs up.
async function startVapi(on,agent){
  const mod=await import('@vapi-ai/web');
  const Vapi=mod.default?.default||mod.default;
  const vapi=new Vapi(VAPI_PUBLIC_KEY);
  vapi.on('message',m=>{if(m?.type==='transcript'&&m.transcriptType==='final')on.said(m.role,m.transcript)});
  vapi.on('call-start',on.live);vapi.on('call-end',on.end);vapi.on('error',on.fail);
  const stop=()=>{try{vapi.stop()}catch{}};
  on.ready(stop);
  const call=await vapi.start(assistantFor(agent));
  if(!call)on.fail();
  return stop;
}
async function startRetell(on,agent){
  const {RetellClient}=await import('retell-client-js-sdk');
  const session=new RetellClient({key:RETELL_PUBLIC_KEY}).createWebCall({
    agent_id:RETELL_AGENT_ID,
    retell_llm_dynamic_variables:{greeting:agent.greeting,instructions:agent.prompt},
    hooks:{onStatus:s=>{if(s==='live')on.live()},onEnd:on.end,onError:e=>{if(session?.status==='ended')on.fail(e)}}
  });
  const stop=()=>{Promise.resolve(session.end()).catch(()=>{})};
  on.ready(stop);
  await session.ready;
  return stop;
}

const Phone=()=><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/></svg>;

const FIELDS=[['price','Prices','Example: one bag is 4,500 shillings'],['hours','Opening hours','Example: Monday to Saturday, 8am to 6pm'],['place','Where you are','Example: Moi Avenue, Nairobi'],['offer','Current offer and delivery','Example: free delivery inside Nairobi']];

// One agent for one campaign. Mounted with key={campaign.id}, so changing campaign hangs up.
export function VoiceAgent({campaign,onSave}){
  const[state,setState]=useState('idle'),[seconds,setSeconds]=useState(0),[lines,setLines]=useState([]);
  const hang=useRef(null),attempt=useRef(0);
  const agent=agentFor(campaign),details=campaign.agent||{};
  function hangUp(next='ended'){attempt.current++;hang.current?.();hang.current=null;setState(next)}
  async function call(){
    hang.current?.();hang.current=null;
    const id=++attempt.current,current=()=>attempt.current===id;
    let wasLive=false;
    setState('connecting');setSeconds(0);setLines([]);
    try{ // ask for the microphone first, so a refusal gets a clear message
      const mic=await navigator.mediaDevices.getUserMedia({audio:true});
      mic.getTracks().forEach(t=>t.stop());
    }catch{if(current())setState('nomic');return}
    if(!current())return;
    const on={
      live:()=>{if(current()){wasLive=true;setState('live')}},
      said:(role,text)=>{if(current())setLines(x=>[...x,{role,text}])},
      end:()=>{if(current()){attempt.current++;hang.current=null;setState(wasLive?'ended':'failed')}},
      fail:e=>{if(current()){console.warn('Voice agent call failed',e);hangUp('failed')}},
      ready:stop=>{if(current())hang.current=stop;else stop()}
    };
    try{
      const stop=await(CALL_PROVIDER==='retell'?startRetell(on,agent):startVapi(on,agent));
      if(attempt.current!==id&&hang.current!==stop)stop();
    }catch(e){on.fail(e)}
  }
  useEffect(()=>()=>{attempt.current++;hang.current?.()},[]);
  useEffect(()=>{
    if(state==='connecting'){const t=setTimeout(()=>hangUp('failed'),25000);return()=>clearTimeout(t)}
    if(state==='live'){const t=setInterval(()=>setSeconds(s=>s+1),1000);return()=>clearInterval(t)}
  },[state]);
  useEffect(()=>{if(state==='live'&&seconds>=MAX_SECONDS)hangUp()},[seconds]);
  const busy=state==='connecting'||state==='live';
  const text={idle:'Press Test call and speak as a customer. Calls last up to 2 minutes.',
    connecting:'Connecting…',
    live:`On the call · ${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`,
    ended:'Call ended.',
    nomic:'Your agent cannot hear you. Allow the microphone for this site, then try again.',
    failed:'The call did not connect. Please try again.'}[state];
  return <div className="s-two s-wide-left">
    <section className={'s-panel voice-agent'+(state==='live'?' live':'')}>
      <img src="/assets/sema-robot.webp" alt="" width="96" height="96"/>
      <span className="s-tag">Ready</span>
      <h2>{agent.business} voice agent</h2>
      <p className="s-muted">“{agent.greeting}”</p>
      <p className="voice-state" aria-live="polite">{CALL_PROVIDER?text:'Calls are not switched on yet.'}</p>
      <button type="button" className={'s-btn voice-go'+(busy?' stop':'')} disabled={!CALL_PROVIDER} onClick={busy?()=>hangUp():call}><Phone/>{busy?'Hang up':state==='idle'?'Test call':'Call again'}</button>
      {lines.length>0&&<div className="voice-lines" aria-label="What was said">{lines.map((l,i)=><p key={i} className={l.role==='user'?'mine':''}><b>{l.role==='user'?'You':'Agent'}</b>{l.text}</p>)}</div>}
    </section>
    <div className="s-stack">
      <section className="s-panel"><h2>What your agent knows</h2><p className="s-muted">Taken from this campaign.</p>{[['Business',agent.business],['About',campaign.description],['Customers',campaign.audience],['Goal',campaign.goal]].filter(x=>x[1]).map(([k,v])=><div className="s-detail" key={k}><span>{k}</span><b>{v}</b></div>)}</section>
      <section className="s-panel"><h2>Add business details</h2><p className="s-muted">The agent only states what is written here or above.</p>
        {FIELDS.map(([k,label,hint])=><label className="s-field" key={k}><span>{label}</span><input value={details[k]??agent.defaults[k]??''} maxLength={300} disabled={busy} placeholder={hint} onChange={e=>onSave({...details,[k]:e.target.value})}/></label>)}
      </section>
    </div>
  </div>;
}
