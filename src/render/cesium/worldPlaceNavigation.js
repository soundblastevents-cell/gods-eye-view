import * as Cesium from 'cesium';

const WORLD_HEIGHT = 18_000_000;
const PLACE_HEIGHT = 15_000;

/** Keep both legs on the same Cesium 3D globe. */
export function worldPlaceFlight(viewer, place, world = false) {
  const { longitude, latitude } = place;
  if (!Number.isFinite(longitude) || !Number.isFinite(latitude) ||
      Math.abs(longitude) > 180 || Math.abs(latitude) > 90)
    throw new RangeError('Invalid world place coordinates');
  viewer.camera.cancelFlight();
  viewer.camera.flyTo({
    destination: Cesium.Cartesian3.fromDegrees(
      longitude, latitude, world ? WORLD_HEIGHT : PLACE_HEIGHT,
    ),
    orientation: { heading: 0, pitch: -Cesium.Math.PI_OVER_TWO, roll: 0 },
    duration: world ? 2.5 : 3.5,
  });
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
    detail.textContent = `${place.category === 'praia' ? 'Praia' : place.category} · ${place.latitude.toFixed(5)}, ${place.longitude.toFixed(5)} · imagem de proximidade sujeita à cobertura disponível`;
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
