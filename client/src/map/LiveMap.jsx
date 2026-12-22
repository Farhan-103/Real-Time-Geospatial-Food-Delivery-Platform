// Render a locked Leaflet square for the dashboard and individual order tracking.
import { useLayoutEffect, useRef } from 'react';
import L from 'leaflet';
import {
  MapContainer,
  TileLayer,
  Marker,
  Circle,
  Rectangle,
  Polyline,
  useMap,
} from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { mapConfig as config } from './mapConfig.js';
import { boxFromCenter } from '../utils/geo.js';
import { pinFor } from './model.js';

// Translate API points to Leaflet's latitude-first array.
function pair({ lat, lng }) {
  return [lat, lng];
}
// Build a centered badge using only trusted icon labels and colors.
function iconFor(kind, pulse = false) {
  const { label, size } = config.pins[kind];
  return L.divIcon({
    className: 'badge-marker',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: '<span class="dot ' + kind + (pulse ? ' pulse' : '') + '">' + label + '</span>',
  });
}
const icons = {};
for (const kind of Object.keys(config.pins)) icons[kind] = iconFor(kind, kind === 'user');
const highlighted = iconFor('restaurant', true);
// Apply a fresh fit after any container resize, preserving the selected zoom step.
function View({ center, bounds }) {
  const map = useMap();
  const { lat, lng } = center;
  const { north, south, east, west } = bounds;
  // Set limits after the container is measured, including after device rotation.
  function constrain() {
    const area = L.latLngBounds([south, west], [north, east]);
    let frame;
    // Leaflet rounds marker positions to pixels. Correct the last fraction on odd widths.
    function align() {
      const container = map.getContainer();
      const badge = container.querySelector('.badge-marker .dot.user');
      if (!badge) return;
      const area = container.getBoundingClientRect();
      const pin = badge.parentElement.getBoundingClientRect();
      const dx = area.left + area.width / 2 - pin.left - pin.width / 2;
      const dy = area.top + area.height / 2 - pin.top - pin.height / 2;
      badge.style.translate = dx + 'px ' + dy + 'px';
    }
    // Let Leaflet place the marker before measuring the two centers.
    function schedule() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(align);
    }
    map.on('moveend zoomend', schedule);
    let fit;
    // Avoid constraining getBoundsZoom to the previous container's zoom range.
    function resize() {
      const offset = fit === undefined ? 0 : map.getZoom() - fit;
      map.invalidateSize({ pan: false, animate: false });
      map.setMinZoom(0).setMaxZoom(config.maxZoom);
      fit = map.getBoundsZoom(area);
      const maximum = Math.min(fit + config.zoomSteps, config.maxZoom);
      map.setMinZoom(fit).setMaxZoom(maximum).setMaxBounds(area.pad(config.padding));
      map.setView([lat, lng], Math.min(fit + offset, maximum), {
        animate: false,
        reset: true,
      });
    }
    resize();
    schedule();
    const observer = new ResizeObserver(resize);
    observer.observe(map.getContainer());
    // Stop watching the old container or center.
    return function stop() {
      observer.disconnect();
      map.off('moveend zoomend', schedule);
      cancelAnimationFrame(frame);
    };
  }
  useLayoutEffect(constrain, [map, lat, lng, north, south, east, west]);
  return null;
}
// Keep the Leaflet instance while swapping status badges and animating changed positions.
export function Courier({ agent }) {
  const ref = useRef(null);
  const start = useRef(pair(agent.location));
  const { lat, lng } = agent.location;
  // Interpolate from the actual point in case a second update interrupts the first.
  function move() {
    const marker = ref.current;
    const from = marker.getLatLng();
    if (from.lat === lat && from.lng === lng) return;
    const time = performance.now();
    let frame;
    // Move one frame closer and stop at the exact server point.
    function step(now) {
      const t = Math.min(1, Math.max(0, (now - time) / config.moveMs));
      marker.setLatLng([from.lat + (lat - from.lat) * t, from.lng + (lng - from.lng) * t]);
      if (t < 1) frame = requestAnimationFrame(step);
    }
    frame = requestAnimationFrame(step);
    // Cancel the animation when the pin leaves the map.
    return function stop() {
      cancelAnimationFrame(frame);
    };
  }
  useLayoutEffect(move, [lat, lng]);
  return (
    <Marker
      ref={ref}
      position={start.current}
      title={agent.code}
      interactive={false}
      keyboard={false}
      icon={icons[pinFor(agent.status)]}
    />
  );
}
const captions = {
  user: 'You',
  restaurant: 'Restaurant',
  free: 'Free',
  offered: 'Offer pending',
  busy: 'On delivery',
};
// Label every pin state without making the legend interactive.
function legend([kind, label]) {
  return (
    <span key={kind}>
      <b className={'dot ' + kind}>{config.pins[kind].label}</b>
      {label}
    </span>
  );
}
// Share pin colors and pulse timing with the unrestricted admin map.
export function palette() {
  const colors = { '--pulse': config.pulseMs + 'ms', '--amber': config.pins.offered.ring };
  for (const [key, pin] of Object.entries(config.pins)) colors['--' + key] = pin.color;
  return colors;
}
// Show one fixed user point, visible shops and the couriers linked to them.
export function LiveMap({
  center,
  sideKm = config.sideKm,
  restaurants,
  agents,
  mode = 'user',
  highlightRestaurantId,
  accuracyMeters,
}) {
  const box = boxFromCenter(center.lat, center.lng, sideKm);
  const colors = palette();
  // Highlight only the selected restaurant in tracking mode.
  function shop(r) {
    return (
      <Marker
        key={r.id}
        position={pair(r.location)}
        title={r.name}
        interactive={false}
        keyboard={false}
        icon={r.id === highlightRestaurantId ? highlighted : icons.restaurant}
      />
    );
  }
  // Draw the assignment line below the marker and remove it when the agent is free.
  function courier(a) {
    const offered = a.status === 'OFFERED';
    const origin = mode === 'tracking' ? restaurants[0] : a.restaurant;
    return <AgentLayer key={a.id} agent={a} origin={origin} offered={offered} />;
  }
  return (
    <div className={'map-frame ' + mode} style={colors}>
      {accuracyMeters > config.accuracyWarning && <p role="alert">Location is approximate</p>}
      <MapContainer
        center={pair(center)}
        zoom={config.maxZoom}
        dragging={false}
        scrollWheelZoom="center"
        touchZoom="center"
        doubleClickZoom="center"
        boxZoom={false}
        keyboard={false}
        maxBoundsViscosity={1}
        trackResize={false}
        zoomAnimation={false}
      >
        <View center={center} bounds={box} />
        <TileLayer
          url={config.tiles}
          maxZoom={config.maxZoom}
          attribution="&copy; OpenStreetMap contributors"
        />
        <Rectangle
          bounds={[
            [box.south, box.west],
            [box.north, box.east],
          ]}
          interactive={false}
          pathOptions={{
            dashArray: '6 6',
            weight: 2,
            fill: false,
            color: config.pins.user.color,
          }}
        />
        {accuracyMeters > 0 && (
          <Circle
            center={pair(center)}
            radius={Math.min(accuracyMeters, config.accuracyCap)}
            interactive={false}
            pathOptions={{ weight: 1, color: config.pins.user.color }}
          />
        )}
        {restaurants.map(shop)}
        {agents.map(courier)}
        <Marker
          position={pair(center)}
          icon={icons.user}
          zIndexOffset={config.userOffset}
          interactive={false}
          keyboard={false}
        />
      </MapContainer>
      <div className="legend">{Object.entries(captions).map(legend)}</div>
    </div>
  );
}
// Keep the line and courier keyed together through each status transition.
function AgentLayer({ agent, origin, offered }) {
  return (
    <>
      {origin && agent.status !== 'FREE' && (
        <Polyline
          positions={[pair(origin.location), pair(agent.location)]}
          interactive={false}
          pathOptions={{
            dashArray: offered ? '7 6' : null,
            color: offered ? config.pins.offered.ring : config.pins.busy.color,
          }}
        />
      )}
      <Courier agent={agent} />
    </>
  );
}
