import React, { useEffect, useRef } from 'react';

interface Flake { x: number; y: number; radius: number; speed: number; drift: number; alpha: number }
export const SnowfallLayer: React.FC<{ enabled?: boolean }> = ({ enabled = true }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d', { alpha: true });
    if (!canvas || !ctx || !enabled) return;
    let width = 0, height = 0, frame = 0, last = 0, wind = 0;
    let flakes: Flake[] = [];
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth; height = window.innerHeight;
      canvas.width = Math.floor(width * dpr); canvas.height = Math.floor(height * dpr);
      canvas.style.width = width + 'px'; canvas.style.height = height + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = width < 640 ? 22 : 46;
      flakes = Array.from({ length: count }, () => ({ x: Math.random()*width, y: Math.random()*height, radius: .8+Math.random()*2.1, speed: 12+Math.random()*24, drift: -9+Math.random()*18, alpha: .22+Math.random()*.48 }));
    };
    const draw = (now: number) => {
      frame = 0;
      if (document.hidden) return;
      const dt = Math.min((now-last)/1000 || 0, .04); last = now;
      wind += (Math.random()-.5)*dt*2;
      ctx.clearRect(0,0,width,height);
      for (const f of flakes) {
        f.y += f.speed*dt; f.x += (f.drift+wind)*dt;
        if (f.y>height+5) { f.y=-5; f.x=Math.random()*width; }
        if (f.x< -5) f.x=width+5; else if(f.x>width+5) f.x=-5;
        ctx.beginPath(); ctx.fillStyle='rgba(255,255,255,'+f.alpha+')'; ctx.arc(f.x,f.y,f.radius,0,Math.PI*2); ctx.fill();
      }
      frame = requestAnimationFrame(draw);
    };
    const start = () => { if (!document.hidden && !frame) { last=performance.now(); frame=requestAnimationFrame(draw); } };
    const stop = () => { if (frame) cancelAnimationFrame(frame); frame=0; };
    const onVisibility = () => document.hidden ? stop() : start();
    resize(); start();
    window.addEventListener('resize',resize,{passive:true});
    document.addEventListener('visibilitychange',onVisibility);
    return () => { stop(); window.removeEventListener('resize',resize); document.removeEventListener('visibilitychange',onVisibility); };
  }, [enabled]);
  if (!enabled) return null;
  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 z-20" />;
};
