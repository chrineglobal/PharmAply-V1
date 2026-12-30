import React, { useEffect, useMemo } from "react";
import { MapContainer, TileLayer, Marker, Polyline, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";

export type TrackingMapStyle = "dark" | "light" | "satellite";

interface DarkTrackingMapProps {
  center: [number, number];
  driverPos: [number, number];
  targetPos?: [number, number] | null;
  routeCoords?: [number, number][];
  traveledCoords?: [number, number][];
  bearing?: number;
  vehicleType?: string;
  mode?: "radar" | "navigation" | "idle";
  mapStyle?: TrackingMapStyle;
  lockOnDriver?: boolean;
  zoom?: number;
  interactive?: boolean;
  onUserDrag?: () => void;
  className?: string;
  fitRouteOnMount?: boolean;
}

function computeBearing(from: [number, number], to: [number, number]): number {
  const lat1 = (from[0] * Math.PI) / 180;
  const lat2 = (to[0] * Math.PI) / 180;
  const dLng = ((to[1] - from[1]) * Math.PI) / 180;
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  const brng = (Math.atan2(y, x) * 180) / Math.PI;
  return (brng + 360) % 360;
}

function createVehicleIcon(rotation: number, isCar: boolean): L.DivIcon {
  const svg = isCar
    ? `<svg width="28" height="44" viewBox="0 0 36 60" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter: drop-shadow(0 8px 14px rgba(0,0,0,0.65)); transform: rotate(${rotation}deg); transition: transform 0.35s ease-out;">
        <rect x="4" y="4" width="28" height="52" rx="11" fill="#F8FAFC" stroke="#0A3D3B" stroke-width="1.5"/>
        <rect x="7" y="15" width="22" height="12" rx="4" fill="#0A3D3B"/>
        <rect x="8" y="29" width="20" height="12" rx="3" fill="#E2E8F0"/>
        <rect x="7" y="43" width="22" height="7" rx="3" fill="#0A3D3B"/>
        <rect x="7" y="6" width="6" height="3" rx="1.5" fill="#38B794"/>
        <rect x="23" y="6" width="6" height="3" rx="1.5" fill="#38B794"/>
        <rect x="8" y="52" width="5" height="2" rx="1" fill="#EF4444"/>
        <rect x="23" y="52" width="5" height="2" rx="1" fill="#EF4444"/>
      </svg>`
    : `<svg width="28" height="44" viewBox="0 0 36 56" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter: drop-shadow(0 8px 12px rgba(0,0,0,0.65)); transform: rotate(${rotation}deg); transition: transform 0.35s ease-out;">
        <rect x="14" y="4" width="8" height="12" rx="4" fill="#1E293B"/>
        <path d="M8 15H28" stroke="#F8FAFC" stroke-width="3.5" stroke-linecap="round"/>
        <rect x="11" y="14" width="14" height="24" rx="7" fill="#F8FAFC" stroke="#0A3D3B" stroke-width="1.5"/>
        <rect x="9" y="34" width="18" height="16" rx="5" fill="#38B794" stroke="#0A3D3B" stroke-width="1.5"/>
        <circle cx="18" cy="18" r="2.2" fill="#38B794"/>
      </svg>`;

  return L.divIcon({
    html: `<div style="width:44px;height:44px;display:flex;align-items:center;justify-content:center;">${svg}</div>`,
    className: "pharmaply-driver-vehicle-icon",
    iconSize: [44, 44],
    iconAnchor: [22, 22],
  });
}

function createRadarPulseIcon(): L.DivIcon {
  return L.divIcon({
    html: `
      <div style="position:relative;width:88px;height:88px;display:flex;align-items:center;justify-content:center;">
        <span style="position:absolute;width:82px;height:82px;border-radius:9999px;background:rgba(56,183,148,0.16);border:1.5px solid rgba(56,183,148,0.35);animation:ping 2.4s cubic-bezier(0,0,0.2,1) infinite;"></span>
        <span style="position:absolute;width:54px;height:54px;border-radius:9999px;background:rgba(56,183,148,0.22);border:1px solid rgba(56,183,148,0.5);"></span>
        <span style="position:relative;width:24px;height:24px;border-radius:9999px;background:#38B794;border:4px solid #0E3331;box-shadow:0 0 22px rgba(56,183,148,0.7);display:flex;align-items:center;justify-content:center;">
          <span style="width:7px;height:7px;border-radius:9999px;background:#FFFFFF;"></span>
        </span>
      </div>
    `,
    className: "pharmaply-radar-icon",
    iconSize: [88, 88],
    iconAnchor: [44, 44],
  });
}

function createDestinationIcon(): L.DivIcon {
  return L.divIcon({
    html: `
      <div style="position:relative;width:44px;height:44px;display:flex;align-items:center;justify-content:center;">
        <span style="position:absolute;width:42px;height:42px;border-radius:9999px;background:rgba(56,183,148,0.24);animation:ping 2s cubic-bezier(0,0,0.2,1) infinite;"></span>
        <span style="position:relative;width:22px;height:22px;border-radius:9999px;background:#38B794;border:3.5px solid #FFFFFF;box-shadow:0 4px 16px rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;">
          <span style="width:6px;height:6px;border-radius:9999px;background:#0A3D3B;"></span>
        </span>
      </div>
    `,
    className: "pharmaply-dest-icon",
    iconSize: [44, 44],
    iconAnchor: [22, 22],
  });
}

function MapController({
  center,
  driverPos,
  targetPos,
  routeCoords,
  lockOnDriver,
  fitRouteOnMount,
  onUserDrag,
}: {
  center: [number, number];
  driverPos: [number, number];
  targetPos?: [number, number] | null;
  routeCoords?: [number, number][];
  lockOnDriver: boolean;
  fitRouteOnMount: boolean;
  onUserDrag?: () => void;
}) {
  const map = useMap();

  useMapEvents({
    dragstart: () => {
      if (onUserDrag) onUserDrag();
    },
  });

  useEffect(() => {
    const container = map.getContainer();
    const refresh = () => {
      try {
        map.invalidateSize({ animate: false });
      } catch {}
    };
    const t1 = setTimeout(refresh, 80);
    const t2 = setTimeout(refresh, 350);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && container) {
      ro = new ResizeObserver(refresh);
      ro.observe(container);
    }
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      if (ro) ro.disconnect();
    };
  }, [map]);

  useEffect(() => {
    if (fitRouteOnMount && targetPos && routeCoords && routeCoords.length >= 2) {
      try {
        const bounds = L.latLngBounds([driverPos, targetPos, ...routeCoords]);
        map.fitBounds(bounds, { padding: [70, 90], maxZoom: 16, animate: true });
      } catch {}
      return;
    }
    if (lockOnDriver && center && center[0] && center[1]) {
      try {
        map.panTo(center, { animate: true, duration: 0.6 });
      } catch {}
    }
  }, [center[0], center[1], lockOnDriver, fitRouteOnMount, map, targetPos?.[0], targetPos?.[1], routeCoords?.length]);

  return null;
}

export function DarkTrackingMap({
  center,
  driverPos,
  targetPos,
  routeCoords = [],
  traveledCoords = [],
  bearing,
  vehicleType,
  mode = "navigation",
  mapStyle = "dark",
  lockOnDriver = true,
  zoom = 15,
  interactive = true,
  onUserDrag,
  className = "",
  fitRouteOnMount = false,
}: DarkTrackingMapProps) {
  const isCar = vehicleType === "car" || vehicleType === "van";

  const computedBearing = useMemo(() => {
    if (typeof bearing === "number" && !isNaN(bearing)) return bearing;
    if (routeCoords.length >= 2) {
      return computeBearing(driverPos, routeCoords[1]);
    }
    if (targetPos) {
      return computeBearing(driverPos, targetPos);
    }
    return 25;
  }, [bearing, driverPos[0], driverPos[1], routeCoords, targetPos?.[0], targetPos?.[1]]);

  const vehicleIcon = useMemo(
    () => createVehicleIcon(computedBearing, isCar),
    [Math.round(computedBearing / 5) * 5, isCar]
  );

  const radarIcon = useMemo(() => createRadarPulseIcon(), []);
  const destIcon = useMemo(() => createDestinationIcon(), []);

  const tileUrl =
    mapStyle === "satellite"
      ? "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
      : mapStyle === "light"
      ? "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
      : "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png";

  const trailingPath: [number, number][] = useMemo(() => {
    if (traveledCoords.length >= 2) return traveledCoords;
    if (mode === "navigation" && targetPos) {
      // Draw a subtle behind-vehicle mint beam oriented opposite to heading
      const rad = ((computedBearing + 180) * Math.PI) / 180;
      const tailLat = driverPos[0] + Math.cos(rad) * 0.0022;
      const tailLng = driverPos[1] + Math.sin(rad) * 0.0022;
      return [[tailLat, tailLng], driverPos];
    }
    return [];
  }, [traveledCoords, mode, targetPos, driverPos[0], driverPos[1], computedBearing]);

  const remainingPath: [number, number][] = useMemo(() => {
    if (routeCoords.length >= 2) return routeCoords;
    if (targetPos) return [driverPos, targetPos];
    return [];
  }, [routeCoords, targetPos, driverPos[0], driverPos[1]]);

  return (
    <div
      className={`relative w-full h-full min-h-[180px] overflow-hidden ${
        mapStyle === "light" ? "bg-[#EDF2F1]" : "bg-[#182221]"
      } ${className}`}
      style={{
        filter:
          mapStyle === "dark"
            ? "contrast(1.1) brightness(1.02) saturate(0.8)"
            : undefined,
      }}
    >
      <MapContainer
        center={center}
        zoom={zoom}
        zoomControl={false}
        attributionControl={false}
        dragging={interactive}
        scrollWheelZoom={interactive}
        doubleClickZoom={interactive}
        touchZoom={interactive}
        boxZoom={false}
        keyboard={interactive}
        className="w-full h-full z-0"
        style={{
          width: "100%",
          height: "100%",
          background: mapStyle === "light" ? "#EDF2F1" : "#182221",
        }}
      >
        <TileLayer
          key={mapStyle}
          url={tileUrl}
          subdomains={mapStyle === "satellite" ? undefined : ["a", "b", "c", "d"]}
          maxZoom={19}
        />

        <MapController
          center={center}
          driverPos={driverPos}
          targetPos={targetPos}
          routeCoords={routeCoords}
          lockOnDriver={lockOnDriver}
          fitRouteOnMount={fitRouteOnMount}
          onUserDrag={onUserDrag}
        />

        {/* Driven / active trail behind driver in bright PharmAply Mint */}
        {mode === "navigation" && trailingPath.length >= 2 && (
          <>
            <Polyline
              positions={trailingPath}
              pathOptions={{
                color: "#38B794",
                weight: 10,
                opacity: 0.25,
                lineCap: "round",
              }}
            />
            <Polyline
              positions={trailingPath}
              pathOptions={{
                color: "#38B794",
                weight: 4.5,
                opacity: 0.98,
                lineCap: "round",
              }}
            />
          </>
        )}

        {/* Remaining route as crisp dashed light line (exact reference style) */}
        {mode === "navigation" && remainingPath.length >= 2 && (
          <>
            <Polyline
              positions={remainingPath}
              pathOptions={{
                color: "#0A3D3B",
                weight: 7,
                opacity: 0.55,
                lineCap: "round",
                lineJoin: "round",
              }}
            />
            <Polyline
              positions={remainingPath}
              pathOptions={{
                color: mapStyle === "light" ? "#0E7673" : "#E2ECEB",
                weight: 4,
                opacity: 0.95,
                dashArray: "7 10",
                lineCap: "round",
                lineJoin: "round",
              }}
            />
          </>
        )}

        {/* Target pin */}
        {targetPos && (
          <Marker position={targetPos} icon={mode === "radar" ? radarIcon : destIcon} />
        )}

        {/* Driver position marker */}
        {mode === "radar" && !targetPos ? (
          <Marker position={driverPos} icon={radarIcon} />
        ) : (
          <Marker position={driverPos} icon={vehicleIcon} />
        )}
      </MapContainer>

      {/* Subtle PharmAply dark-teal atmospheric vignette for edge legibility */}
      {mapStyle === "dark" && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[1]"
          style={{
            background:
              "radial-gradient(circle at 50% 42%, transparent 45%, rgba(6,38,37,0.45) 100%)",
          }}
        />
      )}
    </div>
  );
}
