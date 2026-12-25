import React,{useEffect,useRef,useState} from 'react';
import {gsap} from 'gsap';

const still=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Runs `frame` only while the element is on screen.
function useLoop(ref,frame){
  useEffect(()=>{if(still()){frame(0);return}let id=0;const run=t=>{frame(t);id=requestAnimationFrame(run)};
    const seen=new IntersectionObserver(([e])=>{cancelAnimationFrame(id);if(e.isIntersecting)id=requestAnimationFrame(run)});seen.observe(ref.current);
    return()=>{seen.disconnect();cancelAnimationFrame(id)}},[]);
}
const Head=({title,note})=><div className="fx-head"><h2>{title}</h2><p>{note}</p></div>;

function BeforeAfter(){
  const[cut,setCut]=useState(50),box=useRef(null);
  useEffect(()=>{if(still())return;let tween;const seen=new IntersectionObserver(([e])=>{if(!e.isIntersecting)return;seen.disconnect();const v={c:88};tween=gsap.to(v,{c:50,duration:1.6,ease:'power2.inOut',onUpdate:()=>setCut(Math.round(v.c))})},{threshold:.5});seen.observe(box.current);return()=>{seen.disconnect();tween?.kill()}},[]);
  return <section className="fx"><Head title="Before Sema, after Sema" note="Drag the line. An example for a cake seller."/>
    <div ref={box} className="fx-compare" style={{'--cut':cut+'%'}}>
      <div className="fx-after"><b>After: a clear week</b>{[['Mon','Fresh chocolate cake photo + caption'],['Wed','Behind the scenes: icing video'],['Fri','Weekend order reminder with [PRICE]'],['Sun','Ask customers for their favourite flavour']].map(([d,t])=><p key={d}><span>{d}</span>{t}</p>)}</div>
      <div className="fx-before"><b>Before: guesswork</b><p>“What do I post today?”</p><p>“Did I post this week?”</p><p>“Which offer was it again?”</p><p>“I will do it tomorrow…”</p></div>
      <i aria-hidden="true"/>
      <input type="range" min="0" max="100" value={cut} onChange={e=>setCut(+e.target.value)} aria-label="Compare before and after"/>
    </div></section>;
}

const layers=[['Strategy','Who to sell to and why they buy'],['Campaign plan','What to do on each day'],['Post copy','Words ready to copy'],['Picture brief','What photo or video to make'],['Your approval','Nothing goes out without you']];
function Exploded(){
  const[gap,setGap]=useState(8),box=useRef(null);
  useEffect(()=>{if(still()){setGap(60);return}let tween;const seen=new IntersectionObserver(([e])=>{if(!e.isIntersecting)return;seen.disconnect();const v={g:8};tween=gsap.to(v,{g:62,duration:1.8,ease:'power3.out',onUpdate:()=>setGap(v.g)})},{threshold:.6});seen.observe(box.current);return()=>{seen.disconnect();tween?.kill()}},[]);
  return <section className="fx"><Head title="Inside one Sema plan" note="Slide to pull the layers apart."/>
    <div className="fx-explode" ref={box}>
      <div className="fx-stack" aria-hidden="true">{layers.map(([n],i)=><div key={n} style={{transform:`translateZ(${(2-i)*gap}px)`}}><span>{n}</span></div>).reverse()}</div>
      <ol>{layers.map(([n,d])=><li key={n}><b>{n}</b><small>{d}</small></li>)}</ol>
    </div>
    <input className="fx-range" type="range" min="4" max="70" value={gap} onChange={e=>setGap(+e.target.value)} aria-label="Pull the layers apart"/>
  </section>;
}

const cards=[['🎯','Strategy'],['🗓','Campaign Planner'],['📅','Content Calendar'],['🎬','Creative Studio'],['📣','Ad Studio'],['💰','Money Check'],['📈','Analytics'],['📁','Saved Plans'],['🛍','Shops'],['🍔','Food'],['✂','Salons'],['🧵','Tailors']];
function Spiral(){
  const box=useRef(null),ring=useRef(null),s=useRef({a:0,drag:null,last:0});
  useLoop(box,t=>{const v=s.current;const dt=Math.min(50,t-v.last||16);v.last=t;if(v.drag===null&&!still())v.a-=dt*.012;if(ring.current)ring.current.style.transform=`rotateY(${v.a}deg)`});
  const move=e=>{const v=s.current;if(v.drag===null)return;v.a+=(e.clientX-v.drag)*.35;v.drag=e.clientX;ring.current.style.transform=`rotateY(${v.a}deg)`};
  const stop=()=>{s.current.drag=null};
  return <section className="fx"><Head title="Everything turns around your business" note="Drag to spin."/>
    <div ref={box} className="fx-spiral" onPointerDown={e=>{s.current.drag=e.clientX;e.currentTarget.setPointerCapture(e.pointerId)}} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop}>
      <div ref={ring}>{cards.map(([icon,name],i)=><figure key={name} style={{transform:`translate(-50%,-50%) translateY(${(i-5.5)*26}px) rotateY(${i*40}deg) translateZ(var(--radius))`}}><span>{icon}</span><figcaption>{name}</figcaption></figure>)}</div>
    </div></section>;
}

const panels=[['home',[530,80,1142,711],'Plan','Your marketing command centre'],['about',[568,81,476,419],'Meet Sema','A partner for small businesses'],['features',[535,55,1137,371],'Create','Posts, ads and scripts'],['solutions',[583,58,1088,353],'Grow','Ideas for every kind of shop']];
function Accordion(){
  const[on,setOn]=useState(0);
  return <section className="fx"><Head title="The Sema story" note="Point at or tap a picture."/>
    <div className="fx-accordion">{panels.map(([asset,[x,y,w,h],title,text],i)=><button type="button" key={title} className={on===i?'on':''} aria-expanded={on===i} onMouseEnter={()=>setOn(i)} onFocus={()=>setOn(i)} onClick={()=>setOn(i)}>
      <span className="crop" aria-hidden="true" style={{aspectRatio:w+'/'+h,backgroundImage:`url(/assets/${asset}.png)`,backgroundSize:`${1672/w*100}% ${941/h*100}%`,backgroundPosition:`${x/(1672-w||1)*100}% ${y/(941-h||1)*100}%`}}/>
      <span className="fx-caption"><b>{title}</b><small>{text}</small></span></button>)}</div></section>;
}

// 5x7 block letters, so the word stays readable at any width.
const FONT=['01111 10000 10000 01110 00001 00001 11110','11111 10000 10000 11110 10000 10000 11111','10001 11011 10101 10101 10001 10001 10001','01110 10001 10001 11111 10001 10001 10001'].map(l=>l.split(' '));
function Ascii(){
  const box=useRef(null),last=useRef(-100);
  useLoop(box,t=>{const el=box.current;if(!el||t&&t-last.current<70)return;last.current=t;
    const cols=Math.max(36,Math.min(110,Math.floor(el.clientWidth/8.4))),rows=18,wide=(cols-4)/23;
    let out='';for(let y=0;y<rows;y++){for(let x=0;x<cols;x++){const wave=Math.sin(x*.17+t*.002)+Math.sin(y*.5-t*.003)+Math.sin((x+y)*.11+t*.0014);
      const u=Math.floor((x-2)/wide),v=Math.floor((y-2)/2),on=u>=0&&u<23&&v>=0&&v<7&&u%6<5&&FONT[Math.floor(u/6)][v][u%6]==='1';
      out+=on?(wave>0?'@':'#'):wave>1.6?':':wave>0?'.':' '}out+='\n'}
    el.textContent=out});
  return <section className="fx"><pre ref={box} className="fx-ascii" role="img" aria-label="SEMA written in moving text characters"/></section>;
}

export function PageFx({path}){
  if(path==='/')return <BeforeAfter/>;
  if(path==='/features')return <Exploded/>;
  if(path==='/solutions')return <Spiral/>;
  if(path==='/about')return <Accordion/>;
  if(path==='/how-it-works')return <Ascii/>;
  return null;
}

// Page-wide effects: liquid distortion + 3D parallax on hero pictures, venom buttons, ether explosion.
export function GlobalFx(){
  useEffect(()=>{
    if(still())return;
    const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
    svg.setAttribute('aria-hidden','true');svg.setAttribute('class','fx-defs');
    svg.innerHTML='<filter id="fx-liquid" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.008 0.018" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="0" xChannelSelector="R" yChannelSelector="G"/></filter><filter id="fx-goo"><feGaussianBlur in="SourceGraphic" stdDeviation="6"/><feColorMatrix values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 20 -9"/></filter>';
    document.body.append(svg);
    const canvas=document.createElement('canvas');canvas.className='fx-ether';canvas.setAttribute('aria-hidden','true');document.body.append(canvas);
    const g=canvas.getContext('2d'),map=svg.querySelector('feDisplacementMap'),noise=svg.querySelector('feTurbulence');
    const liquid={s:0};let wet=null,parts=[],raf=0;
    const dry=()=>{if(wet){wet.style.filter='';wet.style.animation='';wet=null}};
    const HERO='.home-hero,.public-hero,.features-hero,.about-hero',ART='.home-visual,.public-visual,.features-visual,.about-visual';
    let px=0,py=0;
    const move=e=>{
      const venom=e.target.closest?.('.btn.primary');
      if(venom){const r=venom.getBoundingClientRect();venom.querySelectorAll('.fx-venom b').forEach((b,i)=>gsap.to(b,{x:e.clientX-r.left-r.width/2+(i-1.5)*9,y:(e.clientY-r.top-r.height/2)*1.9,duration:.25+i*.13,overwrite:true}))}
      const hero=e.pointerType==='mouse'&&e.target.closest?.(HERO),art=hero&&hero.querySelector(ART);
      if(!art)return;
      const r=hero.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;
      gsap.to(art,{rotationY:x*7,rotationX:-y*6,x:x*-18,y:y*-12,scale:1.03,transformPerspective:1100,duration:.6,overwrite:'auto'});
      const speed=Math.min(26,Math.hypot(e.clientX-px,e.clientY-py)*.8);px=e.clientX;py=e.clientY;
      if(wet!==art){dry();wet=art;art.style.animation='none';art.style.filter='url(#fx-liquid)'}
      gsap.to(liquid,{s:speed,duration:.2,overwrite:true,onUpdate:()=>map.setAttribute('scale',liquid.s),onComplete:()=>gsap.to(liquid,{s:0,duration:.9,onUpdate:()=>{map.setAttribute('scale',liquid.s);noise.setAttribute('baseFrequency',`${.008+liquid.s*.0002} .018`)},onComplete:dry})});
    };
    const over=e=>{const btn=e.target.closest?.('.btn.primary');if(!btn||btn.querySelector('.fx-venom'))return;const v=document.createElement('span');v.className='fx-venom';v.setAttribute('aria-hidden','true');v.innerHTML='<i></i><b></b><b></b><b></b><b></b>';btn.append(v)};
    const out=e=>{const btn=e.target.closest?.('.btn.primary');if(btn&&!btn.contains(e.relatedTarget))btn.querySelectorAll('.fx-venom b').forEach(b=>gsap.to(b,{x:0,y:0,duration:.6,ease:'power3.out',overwrite:true}))};
    const draw=()=>{g.clearRect(0,0,canvas.width,canvas.height);g.globalCompositeOperation='lighter';
      parts=parts.filter(p=>(p.life-=.018)>0);
      for(const p of parts){p.x+=p.vx;p.y+=p.vy;p.vx*=.95;p.vy=p.vy*.95+.06;g.globalAlpha=p.life;g.strokeStyle=p.c;g.lineWidth=p.w*p.life;g.beginPath();g.moveTo(p.x,p.y);g.lineTo(p.x-p.vx*3,p.y-p.vy*3);g.stroke()}
      if(parts.length)raf=requestAnimationFrame(draw);else{raf=0;g.clearRect(0,0,canvas.width,canvas.height)}};
    const boom=e=>{const hit=e.target.closest?.('.btn.primary,.chat-open,.chat-float');if(!hit)return;const r=hit.getBoundingClientRect(),x=e.clientX||r.left+r.width/2,y=e.clientY||r.top+r.height/2;
      canvas.width=window.innerWidth;canvas.height=window.innerHeight;
      for(let i=0;i<90;i++){const a=Math.random()*Math.PI*2,v=3+Math.random()*11;parts.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,life:.6+Math.random()*.4,w:1+Math.random()*3.5,c:['#c1fa39','#5dfda0','#38e8d0','#ffffff'][i%4]})}
      if(!raf)raf=requestAnimationFrame(draw)};
    document.addEventListener('pointermove',move,{passive:true});document.addEventListener('pointerover',over,{passive:true});document.addEventListener('pointerout',out,{passive:true});document.addEventListener('click',boom,true);
    return()=>{document.removeEventListener('pointermove',move);document.removeEventListener('pointerover',over);document.removeEventListener('pointerout',out);document.removeEventListener('click',boom,true);cancelAnimationFrame(raf);dry();svg.remove();canvas.remove()};
  },[]);
  return null;
}
