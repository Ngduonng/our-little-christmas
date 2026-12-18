import React from 'react';
export const TwinklingLights: React.FC<{ className?: string }> = ({ className='' }) => (
  <div aria-hidden="true" className={'seasonal-twinkle-lights pointer-events-none '+className}>
    {Array.from({length:9},(_,i)=><span key={i} style={{'--light-delay':(i*.31)+'s'} as React.CSSProperties} />)}
  </div>
);
