import * as Cesium from 'cesium';

const WORLD_HEIGHT = 18_000_000;
const PLACE_HEIGHT = 15_000;
const generations = new WeakMap();

export function placeDestination(place) {
  const { longitude, latitude, routeBounds } = place;
  if (!Number.isFinite(longitude) || !Number.isFinite(latitude) ||
      Math.abs(longitude) > 180 || Math.abs(latitude) > 90)
    throw new RangeError('Invalid world place coordinates');
  if (!routeBounds) return { longitude, latitude, height: PLACE_HEIGHT };
  const [west, south, east, north] = routeBounds;
  if (![west, south, east, north].every(Number.isFinite) ||
      west > east || south > north) throw new RangeError('Invalid route bounds');
  const midlat = (south + north) / 2;
  const span = Math.max((east - west) * 111_000 * Math.cos(midlat * Math.PI / 180),
    (north - south) * 111_000);
  return {
    longitude: (west + east) / 2,
    latitude: midlat,
    height: Math.max(PLACE_HEIGHT, Math.min(1_000_000, span * 2.5)),
  };
}

/** Global → region → destination, or the reverse, on the same 3D globe. */
export function worldPlaceFlight(viewer, place, world = false) {
  const target = placeDestination(place);
  const generation = (generations.get(viewer) || 0) + 1;
  generations.set(viewer, generation);
  viewer.camera.cancelFlight();
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const regionHeight = Math.max(300_000, target.height * 2);
  const stages = world
    ? [regionHeight, WORLD_HEIGHT]
    : [regionHeight, target.height];
  const fly = (index) => {
    if (generations.get(viewer) !== generation) return;
    viewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(target.longitude, target.latitude, stages[index]),
      orientation: { heading: 0, pitch: -Cesium.Math.PI_OVER_TWO, roll: 0 },
      duration: reduced ? 0.3 : (world ? 1.3 : 1.8),
      onComplete: index === 0 ? () => fly(1) : undefined,
    });
  };
  fly(0);
  return target;
}

/** Give catalog markers a small, reversible destination control. */
export function installWorldPlaceNavigation(viewer) {
  const handler = viewer.screenSpaceEventHandler;
  const original = handler.getInputAction(Cesium.ScreenSpaceEventType.LEFT_CLICK);
  const panel = document.createElement('div');
  panel.setAttribute('role', 'region');
  panel.setAttribute('aria-label', 'Local no globo');
  panel.style.cssText = 'display:none;position:absolute;z-index:20;bottom:1rem;left:1rem;max-width:min(23rem,calc(100% - 2rem));padding:1rem;color:#fff;background:#102633e8;border:1px solid #78d7df;border-radius:10px;font:14px/1.45 system-ui,sans-serif;box-shadow:0 6px 24px #0008';
  const title = document.createElement('strong');
  const detail = document.createElement('div');
  const source = document.createElement('a');
  source.textContent = 'GeoNames · CC BY 4.0';
  source.target = '_blank';
  source.rel = 'noopener noreferrer';
  source.style.color = '#aaf0fb';
  const world = document.createElement('button');
  world.type = 'button';
  world.textContent = 'Ver mundo';
  world.style.cssText = 'display:block;margin-top:.7rem;padding:.45rem .8rem;cursor:pointer';
  panel.append(title, detail, source, world);
  viewer.container.append(panel);
  let selected = null;
  world.addEventListener('click', () => {
    if (!selected) return;
    worldPlaceFlight(viewer, selected, true);
    panel.style.display = 'none';
  });
  handler.setInputAction((event) => {
    const picked = viewer.scene.pick(event.position);
    const place = picked?.id?.worldPlace ? picked.id : picked?.primitive?.id;
    if (!place?.worldPlace) {
      original?.(event);
      return;
    }
    selected = place;
    title.textContent = place.name;
    detail.textContent = `${place.category === 'praia' ? 'Praia' : place.category} · ${place.latitude.toFixed(5)}, ${place.longitude.toFixed(5)} · ${place.routeBounds ? 'percurso enquadrado por limites aproximados · ' : ''}imagem de proximidade não verificada`;
    source.textContent = place.attribution;
    if (place.source) {
      source.href = place.source;
      source.style.display = '';
    } else {
      source.removeAttribute('href');
      source.style.display = 'none';
    }
    panel.style.display = 'block';
    worldPlaceFlight(viewer, place);
  }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
  const destroy = viewer.destroy.bind(viewer);
  viewer.destroy = () => {
    panel.remove();
    return destroy();
  };
}
