import React, { useRef, useState } from "react";
import { ChevronsRight, Loader2 } from "lucide-react";

interface SlideToConfirmProps {
  label: string;
  onConfirm: () => void;
  disabled?: boolean;
  loading?: boolean;
  className?: string;
}

export function SlideToConfirm({
  label,
  onConfirm,
  disabled = false,
  loading = false,
  className = "",
}: SlideToConfirmProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startXRef = useRef(0);
  const confirmedRef = useRef(false);

  const handleSize = 48;

  const getMaxDrag = () => {
    const width = trackRef.current?.clientWidth || 260;
    return Math.max(80, width - handleSize - 8);
  };

  const startDrag = (clientX: number) => {
    if (disabled || loading || confirmedRef.current) return;
    setDragging(true);
    startXRef.current = clientX - dragX;
  };

  const moveDrag = (clientX: number) => {
    if (!dragging || disabled || loading) return;
    const max = getMaxDrag();
    const next = Math.max(0, Math.min(max, clientX - startXRef.current));
    setDragX(next);
  };

  const endDrag = () => {
    if (!dragging) return;
    setDragging(false);
    const max = getMaxDrag();
    if (dragX >= max * 0.72) {
      confirmedRef.current = true;
      setDragX(max);
      onConfirm();
      setTimeout(() => {
        confirmedRef.current = false;
        setDragX(0);
      }, 900);
    } else {
      setDragX(0);
    }
  };

  const progress = dragX / getMaxDrag();

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={disabled || loading ? -1 : 0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress * 100)}
      onKeyDown={(e) => {
        if ((e.key === "Enter" || e.key === " ") && !disabled && !loading) {
          e.preventDefault();
          onConfirm();
        }
      }}
      onPointerMove={(e) => moveDrag(e.clientX)}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onPointerLeave={() => {
        if (dragging) endDrag();
      }}
      className={`relative h-14 w-full rounded-full bg-white text-[#0A3D3B] select-none touch-none overflow-hidden shadow-lg flex items-center justify-center px-14 ${
        disabled || loading ? "opacity-60 cursor-not-allowed" : "cursor-grab active:cursor-grabbing"
      } ${className}`}
    >
      {/* Subtle mint fill tracking behind handle */}
      <div
        aria-hidden="true"
        className="absolute inset-y-0 left-0 bg-[#38B794]/25 pointer-events-none transition-all"
        style={{
          width: `${Math.min(100, (dragX + handleSize + 4) / (trackRef.current?.clientWidth || 260) * 100)}%`,
          transitionDuration: dragging ? "0ms" : "220ms",
        }}
      />

      <span
        className="text-sm font-bold tracking-tight whitespace-nowrap truncate pointer-events-none transition-opacity"
        style={{ opacity: Math.max(0.2, 1 - progress * 1.1) }}
      >
        {label}
      </span>

      {/* Draggable Mint Handle */}
      <div
        onPointerDown={(e) => {
          (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
          startDrag(e.clientX);
        }}
        className="absolute left-1 top-1 bottom-1 w-12 rounded-full bg-[#38B794] hover:bg-[#2EA181] text-[#062625] flex items-center justify-center shadow-md"
        style={{
          transform: `translateX(${dragX}px)`,
          transition: dragging ? "none" : "transform 220ms cubic-bezier(0.16, 1, 0.3, 1)",
        }}
      >
        {loading ? (
          <Loader2 size={20} className="animate-spin text-[#062625]" />
        ) : (
          <ChevronsRight size={22} strokeWidth={2.5} />
        )}
      </div>
    </div>
  );
}
