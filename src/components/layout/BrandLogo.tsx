import React, { useState } from 'react';

export function BrandLogo({
  className = 'h-8 w-8',
  rounded = 'rounded-md',
}: {
  className?: string;
  rounded?: string;
}) {
  const [stage, setStage] = useState<'local' | 'remote' | 'fallback'>('local');

  if (stage === 'fallback') {
    return (
      <div
        className={`${className} ${rounded} flex items-center justify-center bg-cobalt-600 text-white font-bold text-xs tracking-wider shrink-0`}
        aria-label="Legendary One"
      >
        L1
      </div>
    );
  }

  return (
    <img
      src={stage === 'local' ? '/logo.png' : 'https://www.legendaryone.in/logo.png'}
      alt="Legendary One"
      className={`${className} ${rounded} object-contain bg-white p-0.5 shrink-0`}
      onError={() => setStage((s) => (s === 'local' ? 'remote' : 'fallback'))}
    />
  );
}
