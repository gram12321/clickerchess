import * as THREE from 'three';

// The camera owns only modified mouse gestures; ordinary pointer input belongs
// to the chessboard's selection and dragging code.
export function createBattlefieldCamera(camera: THREE.PerspectiveCamera, canvas: HTMLCanvasElement) {
  const target = new THREE.Vector3(0, 0, -.2);
  const initialPosition = camera.position.clone();
  const spherical = new THREE.Spherical().setFromVector3(initialPosition.clone().sub(target));
  let gesture: { pointerId: number; x: number; y: number } | null = null;

  function apply() {
    spherical.radius = THREE.MathUtils.clamp(spherical.radius, 8, 27);
    spherical.phi = THREE.MathUtils.clamp(spherical.phi, .18, 1.38);
    camera.position.setFromSpherical(spherical).add(target);
    camera.lookAt(target);
    camera.updateMatrixWorld();
  }
  function rotate(horizontal: number, vertical: number) {
    spherical.theta += horizontal;
    spherical.phi += vertical;
    apply();
  }
  function zoom(factor: number) {
    spherical.radius *= factor;
    apply();
  }
  function reset() {
    spherical.setFromVector3(initialPosition.clone().sub(target));
    apply();
  }
  function pointerDown(event: PointerEvent) {
    if (gesture || !event.isPrimary || event.button !== 0 || !event.ctrlKey || event.pointerType !== 'mouse') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    gesture = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  }
  function pointerMove(event: PointerEvent) {
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    gesture.x = event.clientX;
    gesture.y = event.clientY;
    rotate(-dx * .006, -dy * .006);
  }
  function pointerEnd(event: PointerEvent) {
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    event.stopImmediatePropagation();
    gesture = null;
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
  }
  function wheel(event: WheelEvent) {
    event.preventDefault();
    const delta = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * 16
      : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? event.deltaY * canvas.clientHeight : event.deltaY;
    zoom(Math.exp(THREE.MathUtils.clamp(delta, -500, 500) * .001));
  }
  canvas.addEventListener('pointerdown', pointerDown);
  canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerup', pointerEnd);
  canvas.addEventListener('pointercancel', pointerEnd);
  canvas.addEventListener('lostpointercapture', pointerEnd);
  canvas.addEventListener('wheel', wheel, { passive: false });
  return {
    rotate, zoom, reset,
    dispose() {
      canvas.removeEventListener('pointerdown', pointerDown);
      canvas.removeEventListener('pointermove', pointerMove);
      canvas.removeEventListener('pointerup', pointerEnd);
      canvas.removeEventListener('pointercancel', pointerEnd);
      canvas.removeEventListener('lostpointercapture', pointerEnd);
      canvas.removeEventListener('wheel', wheel);
    },
  };
}
