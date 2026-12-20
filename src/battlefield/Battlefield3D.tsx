import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createScene, type BattlefieldState, type SceneController } from './battlefieldScene';
import './battlefield.css';

export function Battlefield3D({ evaluationRail, ...props }: BattlefieldState & { evaluationRail?: ReactNode }) {
  const host = useRef<HTMLDivElement>(null);
  const controller = useRef<SceneController | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    if (!host.current) return;
    try { controller.current = createScene(host.current, props); }
    catch (error) { console.error('Unable to initialize 3D battlefield:', error); setUnavailable(true); }
    return () => { controller.current?.dispose(); controller.current = null; };
  }, []);
  useEffect(() => { controller.current?.update(props); });
  return <>
    <div className={`battlefield-visual${evaluationRail ? ' has-evaluation' : ''}`}>
      {evaluationRail}
      <div className="battlefield-stage"><div className="battlefield-canvas" ref={host} />{unavailable && <p className="battlefield-fallback">3D view unavailable. Use the accessible chessboard below.</p>}</div>
    </div>
  </>;
}
