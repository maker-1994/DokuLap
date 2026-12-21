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
          className="w-full h-full -rotate-90 overflow-visible"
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
            className="stroke-[#E9EFEA] dark:stroke-[#1B2B25]"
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
                strokeWidth={isHovered ? strokeWidth + 3 : strokeWidth}
                strokeLinecap="round"
                strokeDasharray={`${arc.drawLen} ${circumference}`}
                strokeDashoffset={arc.offset}
                style={{
                  opacity: dimmed ? 0.35 : 1,
                  transition: 'stroke-width 180ms ease, opacity 180ms ease',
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
              <span className="text-2xl font-bold text-[#8A9892] dark:text-[#667D73] tabular-nums">
                0
              </span>
              <span className="text-[11px] font-medium text-[#6B7A74] dark:text-[#7E948B] leading-tight mt-0.5">
                {emptyLabel}
              </span>
            </>
          ) : activeSeg ? (
            <>
              <span className="text-2xl font-bold text-[#12201A] dark:text-white tabular-nums leading-none">
                {activeSeg.pct}%
              </span>
              <span className="text-[11px] font-semibold text-[#52615B] dark:text-[#A8BCB3] leading-tight mt-1">
                {activeSeg.label}
              </span>
              <span className="text-[10px] text-[#6B7A74] dark:text-[#7E948B] tabular-nums mt-0.5">
                {activeSeg.value} {unit}
              </span>
            </>
          ) : (
            <>
              <span className="text-2xl font-bold text-[#12201A] dark:text-white tabular-nums leading-none">
                {centerValue}
              </span>
              <span className="text-[11px] font-medium text-[#52615B] dark:text-[#96ABA2] leading-tight mt-1">
                {centerLabel}
              </span>
            </>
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
              className={`w-full text-left rounded-xl px-3 py-2 transition-colors ${
                isActive
                  ? 'bg-[#EEF4F1] dark:bg-[#172822]'
                  : 'hover:bg-[#F4F7F5] dark:hover:bg-[#15221D]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-2 font-semibold text-[#12201A] dark:text-[#EBF2EE] truncate">
                  <span
                    className="w-3.5 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: seg.color }}
                  />
                  <span className="truncate">{seg.label}</span>
                </span>
                <span className="font-mono text-[#52615B] dark:text-[#96ABA2] tabular-nums shrink-0">
                  {seg.value} · {pct}%
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full rounded-full bg-[#E9EFEA] dark:bg-[#1B2B25] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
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
      {items.map((item) => {
        const barPct = item.value > 0 ? Math.max(8, Math.round((item.value / maxValue) * 100)) : 0;
        const sharePct = total > 0 ? Math.round((item.value / total) * 100) : 0;
        const fillStyle: React.CSSProperties = {
          width: `${barPct}%`,
          background: item.gradientTo
            ? `linear-gradient(90deg, ${item.color} 0%, ${item.gradientTo} 100%)`
            : item.color,
        };

        const rowContent = (
          <>
            <div className="flex items-baseline justify-between gap-2 mb-1.5">
              <div className="min-w-0 flex items-baseline gap-2">
                <span className="text-xs font-bold text-[#12201A] dark:text-white truncate">
                  {item.label}
                </span>
                {item.sublabel && (
                  <span className="text-[11px] text-[#6B7A74] dark:text-[#7E948B] truncate hidden sm:inline">
                    {item.sublabel}
                  </span>
                )}
              </div>
              <span className="text-xs font-mono tabular-nums text-[#52615B] dark:text-[#96ABA2] shrink-0">
                <strong className="text-[#12201A] dark:text-white font-semibold">
                  {item.value}
                </strong>
                {unit ? ` ${unit}` : ''}
                {showPercentOfTotal && total > 0 ? ` (${sharePct}%)` : ''}
              </span>
            </div>
            <div className="h-3.5 w-full rounded-full bg-[#EBF1EE] dark:bg-[#192822] p-0.5 overflow-hidden">
              <div
                className="h-full rounded-full relative transition-all duration-500 ease-out"
                style={fillStyle}
              >
                {item.value > 0 && (
                  <span className="absolute right-1 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-white/70" />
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
              className="w-full text-left group rounded-xl -mx-2 px-2 py-1 hover:bg-[#F4F7F5] dark:hover:bg-[#15221D] transition-colors"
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
          <p className="text-[#52615B] dark:text-[#96ABA2]">
            Periode aktif:{' '}
            <span className="font-bold text-[#12201A] dark:text-white">
              {activePoint.fullLabel}
            </span>
          </p>
          <div className="flex items-center gap-3 font-mono tabular-nums">
            <span className="flex items-center gap-1.5 text-[#12201A] dark:text-white font-semibold">
              <span className="w-2.5 h-2 rounded-full bg-[#0F5C4D] dark:bg-[#10B981]" />
              {activePoint.total} total
            </span>
            <span className="flex items-center gap-1.5 text-[#52615B] dark:text-[#96ABA2]">
              <span className="w-2.5 h-2 rounded-full bg-[#52B79F] dark:bg-[#6EE7C8]" />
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
              className="w-full border-t border-dashed border-[#DCE5E0] dark:border-[#1E2E28]"
            />
          ))}
        </div>

        <div className="relative grid grid-cols-6 gap-2.5 sm:gap-4 items-end h-[178px]">
          {data.map((d) => {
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
                  className={`text-[11px] font-mono font-semibold tabular-nums transition-opacity ${
                    isSelected
                      ? 'text-[#0F5C4D] dark:text-[#6EE7C8] opacity-100'
                      : 'text-[#6B7A74] dark:text-[#7E948B] opacity-75 group-hover:opacity-100'
                  }`}
                >
                  {d.total}
                </span>

                {/* Vertical Oval Stadium Track */}
                <div className="w-6 sm:w-8 flex-1 rounded-full bg-[#EBF1EE] dark:bg-[#192822] p-0.5 flex items-end overflow-hidden transition-transform group-active:scale-[0.97]">
                  {d.total > 0 && (
                    <div
                      className={`w-full rounded-full relative overflow-hidden transition-all duration-500 ease-out ${
                        isSelected
                          ? 'bg-gradient-to-t from-[#0B463B] via-[#0F5C4D] to-[#1D8C73] dark:from-[#0D7A5F] dark:to-[#34D399] shadow-sm'
                          : 'bg-gradient-to-t from-[#0F5C4D]/65 to-[#4FA892]/75 dark:from-[#166655]/80 dark:to-[#34D399]/70 group-hover:from-[#0F5C4D] group-hover:to-[#1D8C73]'
                      }`}
                      style={{ height: `${totalHeightPct}%` }}
                    >
                      {d.selesai > 0 && (
                        <div
                          className="absolute inset-x-0 bottom-0 rounded-full bg-white/18"
                          style={{ height: `${doneRatioPct}%` }}
                        />
                      )}
                      <span className="absolute top-1.5 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-white/65" />
                    </div>
                  )}
                </div>

                <span
                  className={`text-[11px] tracking-tight whitespace-nowrap ${
                    isSelected
                      ? 'font-bold text-[#12201A] dark:text-white'
                      : 'font-medium text-[#6B7A74] dark:text-[#7E948B]'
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
