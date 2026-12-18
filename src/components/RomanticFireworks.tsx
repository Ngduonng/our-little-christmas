import React, { useEffect, useRef } from 'react';
export const RomanticFireworks: React.FC<{ active: boolean }> = ({ active }) => {
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const canvas=ref.current, ctx=canvas?.getContext('2d');
    if(!canvas||!ctx||!active||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const dpr=Math.min(window.devicePixelRatio||1,1.5), w=window.innerWidth,h=window.innerHeight;
    canvas.width=w*dpr;canvas.height=h*dpr;canvas.style.width=w+'px';canvas.style.height=h+'px';ctx.scale(dpr,dpr);
    let frame=0,started=performance.now(),hiddenAt=0,particles=Array.from({length:54},(_,i)=>{const a=Math.random()*Math.PI*2,s=35+Math.random()*100;return{x:w*(.25+Math.random()*.5),y:h*(.18+Math.random()*.32),vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:.8+Math.random()*.8,color:i%3?'#D5B56E':'#F8F0DF'}});
    const tick=(now:number)=>{frame=0;if(document.hidden)return;const elapsed=(now-started)/1000;ctx.clearRect(0,0,w,h);for(const p of particles){const age=elapsed%1.7;p.x+=p.vx/60;p.y+=p.vy/60+age*1.4;ctx.globalAlpha=Math.max(0,1-age/p.life);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,1.4,0,Math.PI*2);ctx.fill()}ctx.globalAlpha=1;if(elapsed<1.8)frame=requestAnimationFrame(tick);else ctx.clearRect(0,0,w,h)};
    const onVisibility=()=>{if(document.hidden){hiddenAt=performance.now();}else if(hiddenAt){started+=performance.now()-hiddenAt;hiddenAt=0;if(!frame)frame=requestAnimationFrame(tick)}};
    document.addEventListener('visibilitychange',onVisibility);frame=requestAnimationFrame(tick);return()=>{cancelAnimationFrame(frame);document.removeEventListener('visibilitychange',onVisibility)};
  },[active]);
  if(!active)return null;
  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 z-[60]" />;
};
