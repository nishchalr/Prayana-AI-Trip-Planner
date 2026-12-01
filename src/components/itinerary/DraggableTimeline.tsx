import React, { useState } from 'react';
import { Reorder, useDragControls } from 'framer-motion';
import { usePrayana } from '../../context/PrayanaContext';
import { MonolithStop, StrainLevel } from '../../types';
import { CompassLoader } from '../common/CompassLoader';
import { 
  GripVertical, 
  Clock, 
  Mountain, 
  Pin, 
  Trash2, 
  ArrowUp, 
  ArrowDown, 
  Navigation,
  CheckCircle2,
  SkipForward,
  AlertTriangle 
} from 'lucide-react';

const getStrainColor = (strain: StrainLevel) => {
  switch (strain) {
    case 'LOW':
      return '#047857'; // Deep Sage / Forest
    case 'MODERATE':
      return '#B45309'; // Muted Ochre / Bronze
    case 'ELEVATED':
      return '#B91C1C'; // Muted Crimson / Brick
  }
};

interface TimelineStopItemProps {
  stop: MonolithStop;
  idx: number;
  totalCount: number;
  totalDays: number;
  activeDay: number;
  isLight: boolean;
  isSelected: boolean;
  isHovered: boolean;
  onHover: (id: string | null) => void;
  onSelect: (id: string | null) => void;
  onMove: (from: number, to: number) => void;
  onMoveToDay: (id: string, targetDay: number) => void;
  onTogglePin: (id: string, pinned: boolean) => void;
  onSetVisitStatus: (id: string, status: 'UPCOMING' | 'VISITED' | 'SKIPPED') => void;
  onRemove: (id: string) => void;
}

const TimelineStopItem: React.FC<TimelineStopItemProps> = ({
  stop,
  idx,
  totalCount,
  totalDays,
  activeDay,
  isLight,
  isSelected,
  isHovered,
  onHover,
  onSelect,
  onMove,
  onMoveToDay,
  onTogglePin,
  onSetVisitStatus,
  onRemove,
}) => {
  const dragControls = useDragControls();
  const strainColor = getStrainColor(stop.effortRating);
  const isVisited = stop.visitStatus === 'VISITED';
  const isSkipped = stop.visitStatus === 'SKIPPED';
  const navLat = stop.coords?.lat ?? 15.335;
  const navLng = stop.coords?.lng ?? 76.46;
  const navHref = `https://www.google.com/maps/dir/?api=1&destination=${navLat},${navLng}`;

  return (
    <Reorder.Item
      value={stop}
      dragListener={false}
      dragControls={dragControls}
      layout
      onMouseEnter={() => onHover(stop.id)}
      onMouseLeave={() => onHover(null)}
      transition={{ type: 'spring', stiffness: 420, damping: 24 }}
      className={`metallic-sheen relative pl-4 pr-3 py-3 border transition-colors overflow-hidden ${
        isVisited
          ? isLight
            ? 'bg-emerald-50 border-emerald-700/45'
            : 'bg-emerald-950/35 border-semantic-nominal/50'
          : isSkipped
          ? isLight
            ? 'bg-[#EAE8E1]/85 border-[var(--hairline)] opacity-75'
            : 'bg-[#141414]/70 border-[rgba(242,240,235,0.08)] opacity-60'
          : isSelected
          ? 'border-ink-primary bg-[#1C1C1C] shadow-lg ring-1 ring-[#F2F0EB]/20'
          : isHovered
          ? 'border-ink-primary bg-[#1A1A1A] translate-x-1 shadow-md'
          : 'bg-[#151515] border-[rgba(242,240,235,0.1)] hover:border-ink-secondary'
      }`}
    >
      {/* Left Vertical Effort Strain / Visit Indicator Bar */}
      <div
        className="absolute left-0 top-0 bottom-0 w-1.5 transition-colors"
        style={{ backgroundColor: isVisited ? '#10B981' : isSkipped ? '#6B7280' : strainColor }}
        title={`Effort Strain: ${stop.effortRating}`}
      />

      <div className="flex items-start justify-between gap-2">
        {/* Left: Touch-Safe Drag Handle & Stop Sequence Number */}
        <div className="flex items-center space-x-1 shrink-0">
          <div
            onPointerDown={(e) => dragControls.start(e)}
            style={{ touchAction: 'none' }}
            className="p-2 -ml-1 cursor-grab active:cursor-grabbing text-ink-muted hover:text-ink-primary transition-colors"
            title="Drag handle to reorder"
          >
            <GripVertical className="w-3.5 h-3.5" />
          </div>
          <span className="font-mono text-[13px] font-bold text-ink-primary">
            0{stop.index}
          </span>
        </div>

        {/* Center: Title & Terrain Specs */}
        <div
          className="flex-1 cursor-pointer min-w-0"
          onClick={() => onSelect(isSelected ? null : stop.id)}
        >
          <div className="flex items-center flex-wrap gap-1.5">
            <h4
              className={`font-serif text-base text-ink-primary leading-tight ${
                isSkipped ? 'line-through opacity-75' : ''
              }`}
            >
              {stop.title}
            </h4>
            {isVisited && (
              <span className="text-[10px] px-1.5 py-0.5 bg-semantic-nominal/20 border border-semantic-nominal text-semantic-nominal font-bold">
                VISITED ✓
              </span>
            )}
            {isSkipped && (
              <span className="text-[10px] px-1.5 py-0.5 bg-[#222222] border border-[rgba(242,240,235,0.2)] text-ink-muted font-bold">
                SKIPPED
              </span>
            )}
            {stop.isPinned && (
              <span className="text-[11px] px-1 bg-[#252525] border border-[rgba(242,240,235,0.2)] text-ink-primary font-bold">
                PINNED
              </span>
            )}
          </div>
          <div className="text-[11px] text-ink-secondary mt-0.5">
            {stop.subtitle}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-muted mt-2">
            <div className="flex items-center space-x-1">
              <Clock className="w-2.5 h-2.5" />
              <span>{stop.optimalTime} ({stop.dwellMinutes}m)</span>
            </div>
            <div className="flex items-center space-x-1">
              <Mountain className="w-2.5 h-2.5" />
              <span>+{stop.elevationDeltaM}m · {stop.slopeDeg}°</span>
            </div>
            <div className="flex items-center space-x-1">
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: strainColor }}
              />
              <span style={{ color: strainColor }}>
                {stop.effortRating}
              </span>
            </div>
          </div>

          {/* Navigate / Visited / Skip Controls on every stop */}
          <div
            className="flex flex-wrap items-center gap-1.5 mt-2.5 pt-2 border-t border-[rgba(242,240,235,0.06)]"
            onClick={(e) => e.stopPropagation()}
          >
            <a
              href={navHref}
              target="_blank"
              rel="noreferrer"
              className="px-2 py-1 border border-[rgba(242,240,235,0.2)] bg-[#1A1A1A] text-ink-primary hover:bg-ink-primary hover:text-canvas text-[10px] font-bold flex items-center gap-1 transition-colors"
            >
              <Navigation className="w-3 h-3" />
              <span>Navigate</span>
            </a>

            <button
              type="button"
              onClick={() => onSetVisitStatus(stop.id, isVisited ? 'UPCOMING' : 'VISITED')}
              className={`px-2 py-1 border text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                isVisited
                  ? 'border-semantic-nominal bg-semantic-nominal/25 text-semantic-nominal'
                  : 'border-[rgba(242,240,235,0.2)] bg-[#1A1A1A] text-ink-secondary hover:border-semantic-nominal hover:text-semantic-nominal'
              }`}
            >
              <CheckCircle2 className="w-3 h-3" />
              <span>{isVisited ? 'Visited ✓' : 'Visited'}</span>
            </button>

            <button
              type="button"
              onClick={() => onSetVisitStatus(stop.id, isSkipped ? 'UPCOMING' : 'SKIPPED')}
              className={`px-2 py-1 border text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                isSkipped
                  ? isLight
                    ? 'border-amber-700 bg-amber-500/15 text-amber-900'
                    : 'border-amber-400 bg-amber-500/20 text-amber-300'
                  : isLight
                  ? 'border-[var(--hairline-strong)] bg-[#F4F3EF] text-ink-secondary hover:border-amber-700 hover:text-amber-900'
                  : 'border-[rgba(242,240,235,0.2)] bg-[#1A1A1A] text-ink-secondary hover:border-amber-400 hover:text-amber-300'
              }`}
            >
              <SkipForward className="w-3 h-3" />
              <span>{isSkipped ? 'Unskip' : 'Skip'}</span>
            </button>
          </div>
        </div>

        {/* Right: Quick Action Controls */}
        <div className="flex items-center space-x-1 shrink-0">
          <button
            type="button"
            disabled={idx === 0}
            onClick={() => onMove(idx, idx - 1)}
            className="p-1 text-ink-muted hover:text-[var(--bg-canvas)] hover:bg-[var(--ink-primary)] transition-colors disabled:opacity-20 cursor-pointer"
            title="Move up"
          >
            <ArrowUp className="w-3 h-3" />
          </button>
          <button
            type="button"
            disabled={idx === totalCount - 1}
            onClick={() => onMove(idx, idx + 1)}
            className="p-1 text-ink-muted hover:text-[var(--bg-canvas)] hover:bg-[var(--ink-primary)] transition-colors disabled:opacity-20 cursor-pointer"
            title="Move down"
          >
            <ArrowDown className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => onTogglePin(stop.id, !stop.isPinned)}
            className={`p-1 transition-colors cursor-pointer ${
              stop.isPinned
                ? 'text-ink-primary bg-[#252525]'
                : 'text-ink-muted hover:text-[var(--bg-canvas)] hover:bg-[var(--ink-primary)]'
            }`}
            title={stop.isPinned ? 'Unpin' : 'Pin stop'}
          >
            <Pin className="w-3 h-3" />
          </button>
          {totalDays > 1 && (
            <select
              aria-label={`Move ${stop.title} to day`}
              value={stop.day ?? activeDay}
              onChange={(e) => onMoveToDay(stop.id, Number(e.target.value))}
              onClick={(e) => e.stopPropagation()}
              className="text-[10px] font-mono bg-[#1A1A1A] text-ink-secondary border border-[rgba(242,240,235,0.16)] px-1 py-0.5 cursor-pointer focus:outline-none"
              title="Move stop to another day"
            >
              {Array.from({ length: totalDays }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>
                  D{String(d).padStart(2, '0')}
                </option>
              ))}
            </select>
          )}
          {totalCount > 1 && (
            <button
              type="button"
              onClick={() => onRemove(stop.id)}
              className="p-1 text-ink-muted hover:text-semantic-hazard hover:bg-red-500/15 transition-colors cursor-pointer"
              title="Remove stop"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>
    </Reorder.Item>
  );
};

export const DraggableTimeline: React.FC = () => {
  const { 
    dayRouteStops,
    activeDay,
    activeTrip,
    reorderRouteStops,
    reorderDayRouteStops,
    moveStopToDay,
    updateRouteStop, 
    setStopVisitStatus,
    removeRouteStop,
    activeStopId,
    setActiveStopId,
    hoveredStopId,
    setHoveredStopId,
    activeTraveler,
    optimizeActiveRoute,
    theme
  } = usePrayana();

  const totalDays = Math.max(1, activeTrip.totalDays || 1);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [solverBadge, setSolverBadge] = useState<string | null>(null);

  const handleOptimize = async () => {
    if (isOptimizing) return;
    setIsOptimizing(true);
    try {
      const [res] = await Promise.all([
        optimizeActiveRoute(),
        new Promise<void>(resolve => setTimeout(resolve, 650)),
      ]);
      if (res) {
        setSolverBadge(`${res.solverStatus} · ${Math.round(res.solveTimeMs)}MS`);
      }
    } finally {
      setIsOptimizing(false);
    }
  };

  const handleDragEnd = (newOrder: MonolithStop[]) => {
    reorderDayRouteStops(newOrder);
  };

  return (
    <div className="relative w-full h-full bg-[#121212] border border-[rgba(242,240,235,0.12)] p-4 flex flex-col justify-between font-mono text-[12px] select-none">
      {isOptimizing && (
        <CompassLoader
          variant="overlay"
          theme={theme}
          statusText="Optimizing your daily route..."
        />
      )}
      {/* Timeline Column Header */}
      <div className="pb-3 border-b border-[rgba(242,240,235,0.08)] mb-3 flex items-center justify-between gap-2">
        <div>
          <div className="text-[11px] text-ink-muted uppercase tracking-widest">
            SYNCHRONIZED TIMELINE //
          </div>
          <div className="font-serif text-2xl text-ink-primary mt-0.5">
            Day {String(activeDay).padStart(2, '0')} Schedule
          </div>
        </div>
        <div className="flex items-center space-x-1.5 shrink-0">
          <button
            onClick={handleOptimize}
            disabled={isOptimizing || dayRouteStops.length < 2}
            className="text-[11px] text-ink-primary hover:bg-ink-primary hover:text-canvas bg-[#1C1C1C] px-2 py-0.5 border border-[rgba(242,240,235,0.22)] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            title="Run CP-SAT Effort-Aware Route Optimization"
          >
            {isOptimizing ? 'SOLVING...' : solverBadge ? `[ ${solverBadge} ]` : '[ OPTIMIZE CP-SAT ]'}
          </button>
          <span className="text-[11px] text-ink-secondary bg-[#181818] px-2 py-0.5 border border-[rgba(242,240,235,0.1)] whitespace-nowrap">
            {dayRouteStops.length} NODES
          </span>
        </div>
      </div>

      {/* Reorderable List */}
      <div data-lenis-prevent className="flex-1 overflow-y-auto overscroll-contain pr-1">
        {dayRouteStops.length === 0 ? (
          <div className="p-6 text-center text-[12px] text-ink-muted border border-dashed border-[rgba(242,240,235,0.14)]">
            NO STOPS SCHEDULED FOR DAY {String(activeDay).padStart(2, '0')} — USE ADD STOP [+] OR MOVE A STOP HERE.
          </div>
        ) : (
        <Reorder.Group
          axis="y"
          values={dayRouteStops}
          onReorder={handleDragEnd}
          className="space-y-0"
        >
          {dayRouteStops.map((stop, idx) => {
            const isSelected = activeStopId === stop.id;
            const isHovered = hoveredStopId === stop.id;
            const nextStop = dayRouteStops[idx + 1];

            return (
              <React.Fragment key={stop.id}>
                <TimelineStopItem
                  stop={stop}
                  idx={idx}
                  totalCount={dayRouteStops.length}
                  totalDays={totalDays}
                  activeDay={activeDay}
                  isLight={theme === 'light'}
                  isSelected={isSelected}
                  isHovered={isHovered}
                  onHover={setHoveredStopId}
                  onSelect={setActiveStopId}
                  onMove={reorderRouteStops}
                  onMoveToDay={moveStopToDay}
                  onTogglePin={(id, pinned) => updateRouteStop(id, { isPinned: pinned })}
                  onSetVisitStatus={setStopVisitStatus}
                  onRemove={removeRouteStop}
                />

                {/* Vertical Hairline Transit Connector between stops */}
                {nextStop && (
                  <div className="flex items-center justify-center my-1.5">
                    <div className="flex items-center space-x-2 text-[11px] font-mono text-ink-muted bg-[#0E0E0E] px-2.5 py-0.5 border border-[rgba(242,240,235,0.08)]">
                      <span className="text-[#8A8882]">↓</span>
                      <span>{Math.max(6, Math.round(nextStop.distanceKm * 5))} MIN TRANSIT</span>
                      <span className="text-[rgba(242,240,235,0.2)]">·</span>
                      <span>{nextStop.distanceKm} KM</span>
                    </div>
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </Reorder.Group>
        )}
      </div>

      {/* Footer Pacing Summary */}
      <div className="pt-3 border-t border-[rgba(242,240,235,0.08)] flex items-center justify-between text-[11px] text-ink-muted mt-2">
        <span>DRAG TO REORDER INSTANTLY WITH MAP</span>
        <span className="text-semantic-nominal">SYNC LOCKED</span>
      </div>
    </div>
  );
};
