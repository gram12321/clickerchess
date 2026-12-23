import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { BattlefieldState, SceneController } from './battlefieldScene';
import './battlefield.css';

type Battlefield3DProps = BattlefieldState & { evaluationRail?: ReactNode; active?: boolean };

export function Battlefield3D({ evaluationRail, active = true, ...props }: Battlefield3DProps) {
  const host = useRef<HTMLDivElement>(null);
  const controller = useRef<SceneController | null>(null);
  const activeRef = useRef(active);
  const [unavailable, setUnavailable] = useState(false);
  activeRef.current = active;

  useEffect(() => {
    if (!host.current) return;
    let disposed = false;
    async function mountScene() {
      try {
        const { createScene } = await import('./battlefieldScene');
        if (disposed || !host.current) return;
        const next = createScene(host.current, props);
        if (disposed) {
          next.dispose();
          return;
        }
        controller.current = next;
        next.update(props);
        next.setActive(activeRef.current);
      } catch (error) {
        if (disposed) return;
        console.error('Unable to initialize 3D battlefield:', error);
        setUnavailable(true);
      }
    }
    void mountScene();
    return () => {
      disposed = true;
      controller.current?.dispose();
      controller.current = null;
    };
  }, []);

  useEffect(() => {
    const next = controller.current;
    if (!next) return;
    next.setActive(active);
    if (active) next.update(props);
  }, [active, props]);

  return <>
    <div className={`battlefield-visual${evaluationRail ? ' has-evaluation' : ''}`}>
      {evaluationRail}
      <div className="battlefield-stage"><div className="battlefield-canvas" ref={host} />{unavailable && <p className="battlefield-fallback">3D view unavailable. Use the accessible chessboard below.</p>}</div>
    </div>
  </>;
}
