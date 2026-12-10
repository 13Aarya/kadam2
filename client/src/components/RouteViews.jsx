import { useEffect, useRef, useState } from 'react';

export function Route3D({ stream }) {
  const canvas = useRef(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let scene;
    let watch;
    let gone = false;
    import('../three/routeScene.js').then(({ createRouteScene }) => {
      if (gone) return;
      scene = createRouteScene(canvas.current, { latlng: stream.latlng, altitude: stream.altitudeM, still: window.matchMedia('(prefers-reduced-motion: reduce)').matches });
      const box = canvas.current.parentElement;
      watch = new ResizeObserver(() => scene.resize(box.clientWidth, box.clientHeight));
      watch.observe(box);
    }).catch(() => !gone && setFailed(true));
    return () => { gone = true; watch?.disconnect(); scene?.dispose(); };
  }, [stream]);
  if (failed) return <p className="grid size-full place-items-center bg-leaf p-6 text-center">This browser cannot show 3D. Choose Map instead.</p>;
  return <canvas ref={canvas} className="block size-full cursor-grab active:cursor-grabbing" role="img" aria-label="The route in 3D. Height shows altitude, exaggerated." />;
}

export function RouteMap({ stream }) {
  const box = useRef(null);
  useEffect(() => {
    let map;
    let gone = false;
    import('leaflet').then(({ default: L }) => {
      if (gone) return;
      map = L.map(box.current, { scrollWheelZoom: false });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(map);
      L.polyline(stream.latlng, { color: '#fff', weight: 8 }).addTo(map);
      const line = L.polyline(stream.latlng, { color: '#17705a', weight: 4.5 }).addTo(map);
      L.circleMarker(stream.latlng[0], { radius: 7, color: '#0f3d33', fillColor: '#ffb703', fillOpacity: 1 }).addTo(map).bindTooltip('Start');
      map.fitBounds(line.getBounds(), { padding: [30, 30] });
    });
    return () => { gone = true; map?.remove(); };
  }, [stream]);
  return <div ref={box} className="size-full bg-leaf" aria-label="Route on a map" />;
}
