import { useEffect, useRef, useState } from 'react';
import { createScene, type BattlefieldState, type SceneController } from './battlefieldScene';
import './battlefield.css';
import './battlefield-camera.css';

export function Battlefield3D(props: BattlefieldState) {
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
    <div className="battlefield-stage"><div className="battlefield-canvas" ref={host} />{unavailable && <p className="battlefield-fallback">3D view unavailable. Use the accessible chessboard below.</p>}</div>
    {!unavailable && <div className="camera-controls" role="group" aria-label="3D camera controls">
      <span>Camera:</span>
      <button type="button" aria-label="Rotate camera left" onClick={() => controller.current?.camera.rotate(-.25, 0)}>←</button>
      <button type="button" aria-label="Rotate camera right" onClick={() => controller.current?.camera.rotate(.25, 0)}>→</button>
      <button type="button" aria-label="Tilt camera up" onClick={() => controller.current?.camera.rotate(0, -.2)}>↑</button>
      <button type="button" aria-label="Tilt camera down" onClick={() => controller.current?.camera.rotate(0, .2)}>↓</button>
      <button type="button" aria-label="Zoom in" onClick={() => controller.current?.camera.zoom(.85)}>+</button>
      <button type="button" aria-label="Zoom out" onClick={() => controller.current?.camera.zoom(1 / .85)}>−</button>
      <button type="button" onClick={() => controller.current?.camera.reset()}>Reset view</button>
    </div>}
    {!unavailable && <p className="camera-hint">Ctrl + left-drag to rotate; scroll over the board to zoom.</p>}
  </>;
}
