import React, { useEffect, useRef, useState } from 'react';

export default function OfficeStage({ play, reduced, openingMs, address, focus, onReady }) {
  const canvasRef = useRef(null);
  const [stage, setStage] = useState(null);
  const [portrait, setPortrait] = useState(() => window.matchMedia('(max-aspect-ratio: 6/5)').matches);
  useEffect(() => {
    const media = window.matchMedia('(max-aspect-ratio: 6/5)');
    const resize = () => setPortrait(media.matches);
    media.addEventListener('change', resize);
    return () => media.removeEventListener('change', resize);
  }, []);
  useEffect(() => {
    const canvas = canvasRef.current;
    onReady(null);
    let cancelled = false, current;
    const fallback = () => {
      current?.dispose();
      current = null;
      setStage(null);
      onReady(false);
    };
    canvas.addEventListener('webglcontextlost', fallback);
    import('./stage.js').then(async ({ createStage }) => {
      if (cancelled) return;
      const result = await createStage(canvas, portrait);
      if (cancelled) return result?.dispose();
      current = result;
      setStage(result);
      onReady(Boolean(result));
    }).catch(() => { if (!cancelled) fallback(); });
    return () => {
      cancelled = true;
      canvas.removeEventListener('webglcontextlost', fallback);
      current?.dispose();
    };
  }, [portrait, onReady]);
  useEffect(() => {
    stage?.update({ play, reduced, openingMs, address, focus });
  }, [stage, play, reduced, openingMs, address, focus]);
  return <canvas key={String(portrait)} ref={canvasRef} className="td-office-canvas" aria-hidden="true" />;
}
