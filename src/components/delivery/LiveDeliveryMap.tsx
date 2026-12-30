import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  useMap as useGoogleMap,
  useMapsLibrary,
} from "@vis.gl/react-google-maps";
import { useDarkMode } from "../DarkModeProvider";
import { useGoogleMapsStatus } from "../../hooks/useGoogleMapsStatus";
import { DarkTrackingMap, TrackingMapStyle } from "./DarkTrackingMap";
import { Polyline } from "../Polyline";

export interface RouteMetrics {
  distanceMeters: number;
  durationSeconds: number;
  streetName: string;
  coordinates: [number, number][];
}

interface LiveDeliveryMapProps {
  center: [number, number];
  driverPos: [number, number];
  targetPos?: [number, number] | null;
  routeCoords?: [number, number][];
  vehicleType?: string;
  mode?: "radar" | "navigation" | "idle";
  forceSatellite?: boolean;
  lockOnDriver?: boolean;
  zoom?: number;
  interactive?: boolean;
  onUserDrag?: () => void;
  onRouteCalculated?: (metrics: RouteMetrics) => void;
  className?: string;
}

function GoogleCameraController({
  center,
  lockOnDriver,
}: {
  center: [number, number];
  lockOnDriver: boolean;
}) {
  const map = useGoogleMap();
  useEffect(() => {
    if (map && lockOnDriver && center[0] && center[1]) {
      try {
        map.panTo({ lat: center[0], lng: center[1] });
      } catch {}
    }
  }, [map, lockOnDriver, center[0], center[1]]);
  return null;
}

function GoogleDirectionsRoute({
  origin,
  destination,
  strokeColor,
  casingColor,
  onRouteCalculated,
}: {
  origin: [number, number];
  destination: [number, number];
  strokeColor: string;
  casingColor: string;
  onRouteCalculated?: (metrics: RouteMetrics) => void;
}) {
  const map = useGoogleMap();
  const routesLib = useMapsLibrary("routes");
  const [path, setPath] = useState<google.maps.LatLngLiteral[]>([]);
  const lastKeyRef = useRef<string>("");
  const onRouteCalculatedRef = useRef(onRouteCalculated);
  onRouteCalculatedRef.current = onRouteCalculated;

  useEffect(() => {
    if (!routesLib || !map || !origin[0] || !destination[0]) return;
    const reqKey = `${origin[0].toFixed(4)},${origin[1].toFixed(4)}_${destination[0].toFixed(4)},${destination[1].toFixed(4)}`;
    if (reqKey === lastKeyRef.current) return;
    lastKeyRef.current = reqKey;

    let cancelled = false;
    try {
      const directionsService = new google.maps.DirectionsService();
      directionsService.route(
        {
          origin: { lat: origin[0], lng: origin[1] },
          destination: { lat: destination[0], lng: destination[1] },
          travelMode: google.maps.TravelMode.DRIVING,
        },
        (result, status) => {
          if (cancelled || status !== google.maps.DirectionsStatus.OK || !result?.routes?.[0]) {
            return;
          }
          const route = result.routes[0];
          const leg = route.legs?.[0];
          const pts = (route.overview_path || []).map((p) => ({
            lat: p.lat(),
            lng: p.lng(),
          }));
          setPath(pts);

          if (onRouteCalculatedRef.current && leg) {
            const firstStep = leg.steps?.[0]?.instructions
              ? leg.steps[0].instructions.replace(/<[^>]*>/g, "")
              : route.summary || "";
            onRouteCalculatedRef.current({
              distanceMeters: leg.distance?.value ?? 0,
              durationSeconds: leg.duration?.value ?? 0,
              streetName: firstStep,
              coordinates: pts.map((p) => [p.lat, p.lng]),
            });
          }
        }
      );
    } catch (e) {
      console.warn("Google DirectionsService failed:", e);
    }

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, origin[0], origin[1], destination[0], destination[1]]);

  if (path.length < 2) return null;

  return (
    <>
      <Polyline
        path={path}
        strokeColor={casingColor}
        strokeWeight={8}
        strokeOpacity={0.35}
      />
      <Polyline
        path={path}
        strokeColor={strokeColor}
        strokeWeight={5}
        strokeOpacity={0.95}
      />
    </>
  );
}

export function LiveDeliveryMap({
  center,
  driverPos,
  targetPos,
  routeCoords = [],
  vehicleType,
  mode = "navigation",
  forceSatellite = false,
  lockOnDriver = true,
  zoom = 15,
  interactive = true,
  onUserDrag,
  onRouteCalculated,
  className = "",
}: LiveDeliveryMapProps) {
  const { isDarkMode } = useDarkMode();
  const { isAvailable, apiKey } = useGoogleMapsStatus();

  const resolvedLeafletStyle: TrackingMapStyle = forceSatellite
    ? "satellite"
    : isDarkMode
    ? "dark"
    : "light";

  const isCar = vehicleType === "car" || vehicleType === "van";

  const driverMarkerNode = useMemo(() => {
    if (mode === "radar" && !targetPos) {
      return (
        <div className="relative w-20 h-20 flex items-center justify-center">
          <span className="absolute w-20 h-20 rounded-full bg-[#38B794]/20 border border-[#38B794]/40 animate-ping" />
          <span className="absolute w-12 h-12 rounded-full bg-[#38B794]/25 border border-[#38B794]/50" />
          <span className="relative w-6 h-6 rounded-full bg-[#0E7673] dark:bg-[#38B794] border-4 border-white shadow-lg" />
        </div>
      );
    }

    return (
      <div className="w-10 h-10 rounded-full bg-[#0E7673] dark:bg-[#38B794] border-4 border-white shadow-xl flex items-center justify-center text-white dark:text-[#062625]">
        {isCar ? (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
            <path d="M5 11l1.5-4.5h11L19 11m-1.5 5a1.5 1.5 0 0 1-1.5-1.5a1.5 1.5 0 0 1 1.5-1.5a1.5 1.5 0 0 1 1.5 1.5a1.5 1.5 0 0 1-1.5 1.5m-11 0A1.5 1.5 0 0 1 5 14.5A1.5 1.5 0 0 1 6.5 13A1.5 1.5 0 0 1 8 14.5A1.5 1.5 0 0 1 6.5 16M18.92 6c-.2-.58-.76-1-1.42-1h-11c-.66 0-1.22.42-1.42 1L3 12v8a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-1h12v1a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-8z" />
          </svg>
        ) : (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2L4.5 20.29l.71.71L12 18l6.79 3 .71-.71z" />
          </svg>
        )}
      </div>
    );
  }, [mode, targetPos, isCar]);

  // Direct Google Maps API rendering when key is configured and valid
  if (isAvailable && apiKey) {
    return (
      <div className={`relative w-full h-full overflow-hidden ${className}`}>
        <APIProvider
          apiKey={apiKey}
          version="weekly"
          onError={() => {
            (window as any).__googleMapsAuthFailed = true;
            try {
              sessionStorage.setItem("gmp_auth_failed", "true");
            } catch {}
            window.dispatchEvent(new Event("google-maps-auth-failed"));
          }}
        >
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={{ lat: center[0], lng: center[1] }}
            defaultZoom={zoom}
            mapTypeId={forceSatellite ? "satellite" : "roadmap"}
            colorScheme={isDarkMode ? "DARK" : "LIGHT"}
            disableDefaultUI={true}
            gestureHandling={interactive ? "greedy" : "none"}
            onDragstart={() => {
              if (onUserDrag) onUserDrag();
            }}
            style={{ width: "100%", height: "100%" }}
            internalUsageAttributionIds={["gmp_mcp_codeassist_v1_aistudio"]}
          >
            <GoogleCameraController center={center} lockOnDriver={lockOnDriver} />

            <AdvancedMarker position={{ lat: driverPos[0], lng: driverPos[1] }}>
              {driverMarkerNode}
            </AdvancedMarker>

            {targetPos && (
              <AdvancedMarker position={{ lat: targetPos[0], lng: targetPos[1] }}>
                <div className="relative w-10 h-10 flex items-center justify-center">
                  <span className="absolute w-10 h-10 rounded-full bg-[#38B794]/25 animate-ping" />
                  <span className="relative w-5 h-5 rounded-full bg-[#38B794] border-3 border-white shadow-lg" />
                </div>
              </AdvancedMarker>
            )}

            {mode === "navigation" && targetPos && (
              <GoogleDirectionsRoute
                origin={driverPos}
                destination={targetPos}
                strokeColor={isDarkMode ? "#38B794" : "#0E7673"}
                casingColor={isDarkMode ? "#062625" : "#FFFFFF"}
                onRouteCalculated={onRouteCalculated}
              />
            )}
          </GoogleMap>
        </APIProvider>
      </div>
    );
  }

  // Fallback map strictly synced with phone's Light / Dark mode
  return (
    <DarkTrackingMap
      center={center}
      driverPos={driverPos}
      targetPos={targetPos}
      routeCoords={routeCoords}
      vehicleType={vehicleType}
      mode={mode}
      mapStyle={resolvedLeafletStyle}
      lockOnDriver={lockOnDriver}
      zoom={zoom}
      interactive={interactive}
      onUserDrag={onUserDrag}
      className={className}
    />
  );
}
