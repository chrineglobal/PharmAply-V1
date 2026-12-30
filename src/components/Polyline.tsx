import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { useMap } from '@vis.gl/react-google-maps';

type PolylineEventProps = {
  onClick?: (e: google.maps.MapMouseEvent) => void;
  onDrag?: (e: google.maps.MapMouseEvent) => void;
  onDragStart?: (e: google.maps.MapMouseEvent) => void;
  onDragEnd?: (e: google.maps.MapMouseEvent) => void;
  onMouseOver?: (e: google.maps.MapMouseEvent) => void;
  onMouseOut?: (e: google.maps.MapMouseEvent) => void;
};

export type PolylineProps = google.maps.PolylineOptions & PolylineEventProps;

export const Polyline = forwardRef<google.maps.Polyline | null, PolylineProps>((props, ref) => {
  const {
    onClick,
    onDrag,
    onDragStart,
    onDragEnd,
    onMouseOver,
    onMouseOut,
    ...polylineOptions
  } = props;

  const map = useMap();
  const polyline = useRef<google.maps.Polyline | null>(null);

  useImperativeHandle(ref, () => polyline.current);

  useEffect(() => {
    if (!map) return;
    if (typeof google === 'undefined' || !google.maps) return;

    if (!polyline.current) {
      try {
        polyline.current = new google.maps.Polyline();
      } catch (err) {
        console.warn("Could not create google.maps.Polyline:", err);
        return;
      }
    }

    polyline.current.setMap(map);

    return () => {
      try {
        polyline.current?.setMap(null);
      } catch {}
    };
  }, [map]);

  useEffect(() => {
    if (polyline.current) {
      polyline.current.setOptions(polylineOptions);
    }
  }, [polylineOptions]);

  // Event bindings
  useEffect(() => {
    if (!polyline.current || typeof google === 'undefined' || !google.maps) return;

    const listeners: google.maps.MapsEventListener[] = [];
    try {
      if (onClick) listeners.push(google.maps.event.addListener(polyline.current, 'click', onClick));
      if (onDrag) listeners.push(google.maps.event.addListener(polyline.current, 'drag', onDrag));
      if (onDragStart) listeners.push(google.maps.event.addListener(polyline.current, 'dragstart', onDragStart));
      if (onDragEnd) listeners.push(google.maps.event.addListener(polyline.current, 'dragend', onDragEnd));
      if (onMouseOver) listeners.push(google.maps.event.addListener(polyline.current, 'mouseover', onMouseOver));
      if (onMouseOut) listeners.push(google.maps.event.addListener(polyline.current, 'mouseout', onMouseOut));
    } catch {}

    return () => {
      try {
        listeners.forEach(listener => google?.maps?.event?.removeListener(listener));
      } catch {}
    };
  }, [onClick, onDrag, onDragStart, onDragEnd, onMouseOver, onMouseOut]);

  return null;
});
