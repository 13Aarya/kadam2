import { useState } from 'react';
import { photoUrl } from '../lib/photos.js';

/** A photo that shows the sport, never presented as the athlete's own. Leaves a plain colour if it cannot load. */
export function SportPhoto({ sport, className = '', alt = '', eager = false }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={`overflow-hidden bg-fern ${className}`}>
      {!failed && <img src={photoUrl(sport)} alt={alt} loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : 'auto'} decoding="async" className="size-full object-cover" onError={() => setFailed(true)} />}
    </div>
  );
}
