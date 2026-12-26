import React,{useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';

const KEY='sema-cursor';
const read=()=>{try{return localStorage.getItem(KEY)==='on'}catch{return false}};
let on=read();
const subs=new Set();
function setCursor(v){on=v;try{localStorage.setItem(KEY,v?'on':'off')}catch{}subs.forEach(f=>f(v))}
function useCursor(){const[v,set]=useState(on);useEffect(()=>{subs.add(set);set(on);return()=>subs.delete(set)},[]);return v}

export function CursorToggle(){
  const v=useCursor();
  return <button type="button" role="switch" aria-checked={v} className="cursor-toggle" onClick={()=>setCursor(!v)} title="Switch the custom cursor on or off"><span className="cursor-switch" aria-hidden="true"><i/></span>Cursor</button>;
}

export function CursorLayer(){
  const v=useCursor(),ref=useRef(null);
  useEffect(()=>{
    if(!v||!matchMedia('(pointer:fine)').matches)return;
    const el=ref.current,root=document.documentElement;
    root.classList.add('sema-cursor-on');
    const move=e=>{
      el.style.transform='translate3d('+e.clientX+'px,'+e.clientY+'px,0)';
      const t=e.target instanceof Element?e.target:null;
      const typing=t&&t.closest('textarea,input:not([type=button]):not([type=submit]):not([type=checkbox]):not([type=radio]):not([type=range]),select');
      el.classList.toggle('show',!typing);
      el.classList.toggle('hot',!!(t&&t.closest('a,button,[role=button],label')));
    };
    const hide=()=>el.classList.remove('show');
    const down=()=>el.classList.add('press'),up=()=>el.classList.remove('press');
    addEventListener('pointermove',move,{passive:true});
    addEventListener('pointerdown',down);addEventListener('pointerup',up);
    root.addEventListener('mouseleave',hide);
    return()=>{root.classList.remove('sema-cursor-on');el.classList.remove('show','hot','press');removeEventListener('pointermove',move);removeEventListener('pointerdown',down);removeEventListener('pointerup',up);root.removeEventListener('mouseleave',hide)};
  },[v]);
  // Kept outside #root: the side panel zooms #root, which would drag the cursor away from the real pointer.
  return createPortal(<div ref={ref} className="sema-cursor" aria-hidden="true"><span className="ring r1"/><span className="ring r2"/><span className="ring r3"/><img src="/assets/cursor.png" alt="" width="56" height="56"/></div>,document.body);
}
