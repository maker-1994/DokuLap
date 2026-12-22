import React, { useState } from 'react';

export interface OvalSegment {
  id: string;
  label: string;
  value: number;
  color: string;
  gradientTo?: string;
  subtitle?: string;
}

interface OvalRingChartProps {
  segments: OvalSegment[];
  centerValue: string | number;
  centerLabel: string;
  emptyLabel?: string;
  unit?: string;
}

export const OvalRingChart: React.FC<OvalRingChartProps> = ({
  segments,
  centerValue,
  centerLabel,
  emptyLabel = 'Belum ada data',
  unit = '',
}) => {
  const [activeId, setActiveId] = useState<string | null>(null);
  const total = segments.reduce((sum, s) => sum + Math.max(0, s.value), 0);

  const size = 184;
  const strokeWidth = 18;
  const radius = (size - strokeWidth) / 2 - 4;
  const circumference = 2 * Math.PI * radius;
  const nonZero = segments.filter((s) => s.value > 0);
  const gapPx = nonZero.length > 1 ? 10 : 0;

  let cumulative = 0;
  const arcs = nonZero.map((seg) => {
    const rawLen = total > 0 ? (seg.value / total) * circumference : 0;
    const drawLen = Math.max(4, rawLen - gapPx);
    const offset = -cumulative;
    cumulative += rawLen;
    const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
    return { ...seg, drawLen, offset, pct };
  });

  const activeSeg = activeId ? arcs.find((a) => a.id === activeId) : null;

  return (
    <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-5">
      <div className="relative w-[176px] h-[176px] shrink-0 flex items-center justify-center">
        <svg
          viewBox={`0 0 ${size} ${size}`}
          className="anim-ring-in w-full h-full -rotate-90 overflow-visible"
          role="img"
          aria-label={centerLabel}
        >
          {/* Base oval track */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            strokeWidth={strokeWidth}
            className="stroke-[#E8EEF9] dark:stroke-[#17233E]"
          />

          {arcs.map((arc) => {
            const isHovered = activeId === arc.id;
            const dimmed = activeId !== null && !isHovered;
            return (
              <circle
                key={arc.id}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={arc.color}
                strokeWidth={isHovered ? strokeWidth + 4 : strokeWidth}
                strokeLinecap="round"
                strokeDasharray={`${arc.drawLen} ${circumference}`}
                strokeDashoffset={arc.offset}
                style={{
                  opacity: dimmed ? 0.35 : 1,
                  filter: isHovered ? `drop-shadow(0 0 8px ${arc.color}66)` : 'none',
                  transition: 'stroke-width 220ms cubic-bezier(0.16, 1, 0.3, 1), opacity 180ms ease, filter 220ms ease',
                  cursor: 'pointer',
                }}
                onMouseEnter={() => setActiveId(arc.id)}
                onMouseLeave={() => setActiveId(null)}
                onClick={() => setActiveId((prev) => (prev === arc.id ? null : arc.id))}
              />
            );
          })}
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-5">
          {total === 0 ? (
            <>
              <span className="text-2xl font-bold text-[#94A3B8] dark:text-[#64748B] tabular-nums">
                0
              </span>
              <span className="text-[11px] font-medium text-[#64748B] dark:text-[#8A9BB8] leading-tight mt-0.5">
                {emptyLabel}
              </span>
            </>
          ) : activeSeg ? (
            <div key={activeSeg.id} className="anim-num-pop flex flex-col items-center">
              <span
                className="text-2xl font-bold tabular-nums leading-none"
                style={{ color: activeSeg.color }}
              >
                {activeSeg.pct}%
              </span>
              <span className="text-[11px] font-semibold text-[#0F172A] dark:text-[#EEF2F9] leading-tight mt-1">
                {activeSeg.label}
              </span>
              <span className="text-[10px] text-[#64748B] dark:text-[#8A9BB8] tabular-nums mt-0.5">
                {activeSeg.value} {unit}
              </span>
            </div>
          ) : (
            <div key="center-default" className="anim-num-pop flex flex-col items-center">
              <span className="text-2xl font-bold text-[#0F172A] dark:text-white tabular-nums leading-none">
                {centerValue}
              </span>
              <span className="text-[11px] font-medium text-[#4E5D78] dark:text-[#94A3B8] leading-tight mt-1">
                {centerLabel}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="flex-1 w-full space-y-2.5">
        {segments.map((seg) => {
          const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
          const isActive = activeId === seg.id;
          return (
            <button
              key={seg.id}
              type="button"
              onMouseEnter={() => setActiveId(seg.id)}
              onMouseLeave={() => setActiveId(null)}
              onClick={() => setActiveId((prev) => (prev === seg.id ? null : seg.id))}
              className={`w-full text-left rounded-xl px-3 py-2 transition-all active:scale-[0.98] ${
                isActive
                  ? 'bg-[#EEF3FF] dark:bg-[#162445] translate-x-0.5'
                  : 'hover:bg-[#F4F6FB] dark:hover:bg-[#152038]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-2 font-semibold text-[#0F172A] dark:text-[#EEF2F9] truncate">
                  <span
                    className="w-3.5 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: seg.color }}
                  />
                  <span className="truncate">{seg.label}</span>
                </span>
                <span className="font-mono text-[#4E5D78] dark:text-[#94A3B8] tabular-nums shrink-0">
                  {seg.value} · {pct}%
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full rounded-full bg-[#E8EEF9] dark:bg-[#17233E] overflow-hidden">
                <div
                  className="anim-bar-x h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${pct}%`,
                    backgroundColor: seg.color,
                    minWidth: seg.value > 0 ? '8px' : '0px',
                  }}
                />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

interface OvalHorizontalBarItem {
  id: string;
  label: string;
  sublabel?: string;
  value: number;
  color: string;
  gradientTo?: string;
  onClick?: () => void;
}

interface OvalHorizontalBarChartProps {
  items: OvalHorizontalBarItem[];
  unit?: string;
  maxOverride?: number;
  showPercentOfTotal?: boolean;
}

export const OvalHorizontalBarChart: React.FC<OvalHorizontalBarChartProps> = ({
  items,
  unit = '',
  maxOverride,
  showPercentOfTotal = true,
}) => {
  const total = items.reduce((acc, i) => acc + i.value, 0);
  const maxValue = maxOverride ?? Math.max(...items.map((i) => i.value), 1);

  return (
    <div className="space-y-3">
      {items.map((item, idx) => {
        const barPct = item.value > 0 ? Math.max(8, Math.round((item.value / maxValue) * 100)) : 0;
        const sharePct = total > 0 ? Math.round((item.value / total) * 100) : 0;
        const fillStyle: React.CSSProperties = {
          width: `${barPct}%`,
          background: item.gradientTo
            ? `linear-gradient(90deg, ${item.color} 0%, ${item.gradientTo} 100%)`
            : item.color,
          animationDelay: `${idx * 45}ms`,
        };

        const rowContent = (
          <>
            <div className="flex items-baseline justify-between gap-2 mb-1.5">
              <div className="min-w-0 flex items-baseline gap-2">
                <span className="text-xs font-bold text-[#0F172A] dark:text-white truncate">
                  {item.label}
                </span>
                {item.sublabel && (
                  <span className="text-[11px] text-[#64748B] dark:text-[#8A9BB8] truncate hidden sm:inline">
                    {item.sublabel}
                  </span>
                )}
              </div>
              <span className="text-xs font-mono tabular-nums text-[#4E5D78] dark:text-[#94A3B8] shrink-0">
                <strong className="text-[#0F172A] dark:text-white font-semibold">
                  {item.value}
                </strong>
                {unit ? ` ${unit}` : ''}
                {showPercentOfTotal && total > 0 ? ` (${sharePct}%)` : ''}
              </span>
            </div>
            <div className="h-3.5 w-full rounded-full bg-[#E8EEF9] dark:bg-[#17233E] p-0.5 overflow-hidden">
              <div
                className="anim-bar-x anim-bar-gloss h-full rounded-full relative transition-all duration-500 ease-out"
                style={fillStyle}
              >
                {item.value > 0 && (
                  <span className="absolute right-1 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-white/75" />
                )}
              </div>
            </div>
          </>
        );

        if (item.onClick) {
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className="w-full text-left group rounded-xl -mx-2 px-2 py-1 hover:bg-[#EEF3FF]/70 dark:hover:bg-[#152038] transition-all active:scale-[0.99]"
            >
              {rowContent}
            </button>
          );
        }

        return (
          <div key={item.id} className="py-0.5">
            {rowContent}
          </div>
        );
      })}
    </div>
  );
};

export interface OvalMonthPoint {
  key: string;
  label: string;
  fullLabel: string;
  total: number;
  selesai: number;
}

interface OvalVerticalBarChartProps {
  data: OvalMonthPoint[];
}

export const OvalVerticalBarChart: React.FC<OvalVerticalBarChartProps> = ({ data }) => {
  const maxVal = Math.max(...data.map((d) => d.total), 4);
  const [selectedKey, setSelectedKey] = useState<string>(
    data.length > 0 ? data[data.length - 1].key : ''
  );

  const activePoint = data.find((d) => d.key === selectedKey) || data[data.length - 1];

  return (
    <div className="space-y-4">
      {activePoint && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <p className="text-[#4E5D78] dark:text-[#94A3B8]">
            Periode aktif:{' '}
            <span className="font-bold text-[#0F172A] dark:text-white">
              {activePoint.fullLabel}
            </span>
          </p>
          <div className="flex items-center gap-3 font-mono tabular-nums">
            <span className="flex items-center gap-1.5 text-[#1E40AF] dark:text-[#60A5FA] font-semibold">
              <span className="w-2.5 h-2 rounded-full bg-[#1E40AF] dark:bg-[#3B82F6]" />
              {activePoint.total} total
            </span>
            <span className="flex items-center gap-1.5 text-[#EA580C] dark:text-[#FB923C] font-semibold">
              <span className="w-2.5 h-2 rounded-full bg-[#EA580C] dark:bg-[#FB923C]" />
              {activePoint.selesai} selesai
            </span>
          </div>
        </div>
      )}

      <div className="relative pt-4 pb-1">
        {/* Subtle horizontal reference hairlines */}
        <div className="pointer-events-none absolute inset-x-0 top-4 bottom-8 flex flex-col justify-between">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="w-full border-t border-dashed border-[#D6DFEE] dark:border-[#1E2E4F]"
            />
          ))}
        </div>

        <div className="relative grid grid-cols-6 gap-2.5 sm:gap-4 items-end h-[178px]">
          {data.map((d, idx) => {
            const isSelected = activePoint?.key === d.key;
            const totalHeightPct = d.total > 0 ? Math.max(14, Math.round((d.total / maxVal) * 100)) : 0;
            const doneRatioPct = d.total > 0 ? Math.round((d.selesai / d.total) * 100) : 0;

            return (
              <button
                key={d.key}
                type="button"
                onClick={() => setSelectedKey(d.key)}
                onMouseEnter={() => setSelectedKey(d.key)}
                className="flex flex-col items-center justify-end h-full gap-2 group focus:outline-none"
                aria-label={`${d.fullLabel}: ${d.total} kunjungan`}
              >
                <span
                  className={`text-[11px] font-mono font-semibold tabular-nums transition-all ${
                    isSelected
                      ? 'text-[#EA580C] dark:text-[#FB923C] opacity-100 -translate-y-0.5'
                      : 'text-[#64748B] dark:text-[#7C8DA8] opacity-75 group-hover:opacity-100'
                  }`}
                >
                  {d.total}
                </span>

                {/* Vertical Oval Stadium Track */}
                <div className="w-6 sm:w-8 flex-1 rounded-full bg-[#E8EEF9] dark:bg-[#17233E] p-0.5 flex items-end overflow-hidden transition-transform duration-150 group-hover:scale-105 group-active:scale-95">
                  {d.total > 0 && (
                    <div
                      className={`anim-bar-y anim-bar-gloss w-full rounded-full relative overflow-hidden transition-all duration-500 ease-out ${
                        isSelected
                          ? 'bg-gradient-to-t from-[#1E40AF] via-[#2563EB] to-[#EA580C] shadow-md'
                          : 'bg-gradient-to-t from-[#1E40AF]/70 to-[#60A5FA]/80 dark:from-[#1D4ED8]/80 dark:to-[#60A5FA]/70 group-hover:from-[#1E40AF] group-hover:to-[#EA580C]'
                      }`}
                      style={{ height: `${totalHeightPct}%`, animationDelay: `${idx * 55}ms` }}
                    >
                      {d.selesai > 0 && (
                        <div
                          className="absolute inset-x-0 bottom-0 rounded-full bg-white/15"
                          style={{ height: `${doneRatioPct}%` }}
                        />
                      )}
                      <span className="absolute top-1.5 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-white/75" />
                    </div>
                  )}
                </div>

                <span
                  className={`text-[11px] tracking-tight whitespace-nowrap transition-colors ${
                    isSelected
                      ? 'font-bold text-[#1E40AF] dark:text-[#60A5FA]'
                      : 'font-medium text-[#64748B] dark:text-[#7C8DA8]'
                  }`}
                >
                  {d.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
