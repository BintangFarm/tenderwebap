import { useState } from 'react';

const PALETTE = ['#2563eb', '#0ea5e9', '#10b981', '#f59e0b', '#6366f1', '#ec4899', '#64748b'];

export interface ChartItem {
  label: string;
  value: number;
  secondary?: number;
  hint?: string;
}

export function BarChart({
  data,
  valueFormatter = (v) => String(v),
  horizontal = false,
  color = '#2563eb',
  onItemClick,
}: {
  data: ChartItem[];
  valueFormatter?: (v: number) => string;
  horizontal?: boolean;
  color?: string;
  onItemClick?: (item: ChartItem) => void;
}) {
  const [hovered, setHovered] = useState<number | null>(null);

  if (!data.length) {
    return <div className="ot-empty-state">No chart data available for current filters.</div>;
  }

  const maxVal = Math.max(...data.map((d) => d.value), 1);

  if (horizontal) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {data.map((item, idx) => {
          const pct = Math.max(2, (item.value / maxVal) * 100);
          return (
            <div
              key={`${item.label}-${idx}`}
              onMouseEnter={() => setHovered(idx)}
              onMouseLeave={() => setHovered(null)}
              onClick={() => onItemClick?.(item)}
              style={{
                cursor: onItemClick ? 'pointer' : 'default',
                opacity: hovered !== null && hovered !== idx ? 0.65 : 1,
                transition: 'opacity 0.15s',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 12,
                  marginBottom: 4,
                  gap: 8,
                }}
              >
                <span
                  style={{
                    color: 'var(--navy-900)',
                    fontWeight: 500,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                  title={item.label}
                >
                  {item.label}
                </span>
                <span className="ot-num" style={{ fontWeight: 600, color: 'var(--slate-600)' }}>
                  {valueFormatter(item.value)}
                </span>
              </div>
              <div
                style={{
                  height: 10,
                  background: 'var(--slate-100)',
                  borderRadius: 999,
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    width: `${pct}%`,
                    height: '100%',
                    background: color,
                    borderRadius: 999,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  const width = 560;
  const height = 220;
  const padL = 16;
  const padR = 16;
  const padT = 22;
  const padB = 42;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const barSlot = innerW / data.length;
  const barW = Math.min(44, Math.max(12, barSlot * 0.62));

  return (
    <div style={{ position: 'relative' }}>
      <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
        <line x1={padL} y1={padT + innerH} x2={width - padR} y2={padT + innerH} stroke="#cbd5e1" />
        {data.map((item, idx) => {
          const barH = Math.max(2, (item.value / maxVal) * innerH);
          const x = padL + idx * barSlot + (barSlot - barW) / 2;
          const y = padT + innerH - barH;
          const isHov = hovered === idx;
          return (
            <g
              key={`${item.label}-${idx}`}
              onMouseEnter={() => setHovered(idx)}
              onMouseLeave={() => setHovered(null)}
              onClick={() => onItemClick?.(item)}
              style={{ cursor: onItemClick ? 'pointer' : 'default' }}
            >
              <rect
                x={x}
                y={y}
                width={barW}
                height={barH}
                rx={4}
                fill={isHov ? '#1d4ed8' : color}
              />
              <text
                x={x + barW / 2}
                y={padT + innerH + 16}
                textAnchor="middle"
                fontSize="10"
                fill="#475569"
              >
                {item.label.length > 11 ? `${item.label.slice(0, 10)}..` : item.label}
              </text>
              {isHov && (
                <text
                  x={x + barW / 2}
                  y={Math.max(12, y - 6)}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill="#0f172a"
                >
                  {valueFormatter(item.value)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function LineTrendChart({
  data,
  valueFormatter = (v) => String(v),
  color = '#2563eb',
}: {
  data: ChartItem[];
  valueFormatter?: (v: number) => string;
  color?: string;
}) {
  const [hovered, setHovered] = useState<number | null>(null);

  if (!data.length) {
    return <div className="ot-empty-state">No trend data available.</div>;
  }

  const width = 560;
  const height = 220;
  const padL = 20;
  const padR = 20;
  const padT = 24;
  const padB = 36;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const maxVal = Math.max(...data.map((d) => d.value), 1);

  const points = data.map((d, idx) => {
    const x = data.length === 1 ? padL + innerW / 2 : padL + (idx / (data.length - 1)) * innerW;
    const y = padT + innerH - (d.value / maxVal) * innerH;
    return { x, y, ...d };
  });

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const areaPath = `${linePath} L ${points[points.length - 1].x} ${padT + innerH} L ${points[0].x} ${padT + innerH} Z`;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
      <defs>
        <linearGradient id="otLineGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor={color} stopOpacity="0.01" />
        </linearGradient>
      </defs>
      <line x1={padL} y1={padT + innerH} x2={width - padR} y2={padT + innerH} stroke="#cbd5e1" />
      <path d={areaPath} fill="url(#otLineGrad)" />
      <path d={linePath} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" />
      {points.map((p, idx) => (
        <g
          key={`${p.label}-${idx}`}
          onMouseEnter={() => setHovered(idx)}
          onMouseLeave={() => setHovered(null)}
        >
          <circle cx={p.x} cy={p.y} r={hovered === idx ? 6 : 4} fill="#ffffff" stroke={color} strokeWidth={2.5} />
          <text x={p.x} y={padT + innerH + 16} textAnchor="middle" fontSize="11" fill="#475569">
            {p.label}
          </text>
          {(hovered === idx || data.length <= 6) && (
            <text
              x={p.x}
              y={Math.max(12, p.y - 10)}
              textAnchor="middle"
              fontSize="10"
              fontWeight="600"
              fill="#0f172a"
            >
              {valueFormatter(p.value)}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}

export function DonutChart({
  data,
  onSegmentClick,
}: {
  data: Array<{ label: string; value: number }>;
  onSegmentClick?: (label: string) => void;
}) {
  const total = data.reduce((acc, d) => acc + d.value, 0);
  if (!data.length || total === 0) {
    return <div className="ot-empty-state">No distribution data available.</div>;
  }

  const size = 160;
  const cx = size / 2;
  const cy = size / 2;
  const r = 56;
  const circumference = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ flexShrink: 0 }}>
        {data.map((seg, idx) => {
          const frac = seg.value / total;
          const dash = frac * circumference;
          const strokeDasharray = `${dash} ${circumference - dash}`;
          const strokeDashoffset = -offset;
          offset += dash;
          return (
            <circle
              key={`${seg.label}-${idx}`}
              cx={cx}
              cy={cy}
              r={r}
              fill="transparent"
              stroke={PALETTE[idx % PALETTE.length]}
              strokeWidth={22}
              strokeDasharray={strokeDasharray}
              strokeDashoffset={strokeDashoffset}
              transform={`rotate(-90 ${cx} ${cy})`}
              style={{ cursor: onSegmentClick ? 'pointer' : 'default' }}
              onClick={() => onSegmentClick?.(seg.label)}
            />
          );
        })}
        <text x={cx} y={cy - 4} textAnchor="middle" fontSize="16" fontWeight="700" fill="#0f172a">
          {total.toLocaleString()}
        </text>
        <text x={cx} y={cy + 14} textAnchor="middle" fontSize="10" fill="#64748b">
          Records
        </text>
      </svg>

      <div style={{ flex: 1, minWidth: 160, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {data.map((seg, idx) => {
          const pct = ((seg.value / total) * 100).toFixed(1);
          return (
            <div
              key={`${seg.label}-leg-${idx}`}
              onClick={() => onSegmentClick?.(seg.label)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                fontSize: 12,
                cursor: onSegmentClick ? 'pointer' : 'default',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: 3,
                    background: PALETTE[idx % PALETTE.length],
                    display: 'inline-block',
                  }}
                />
                <span style={{ color: 'var(--navy-900)', fontWeight: 500 }}>{seg.label}</span>
              </div>
              <span className="ot-num" style={{ color: 'var(--slate-600)' }}>
                {seg.value.toLocaleString()} ({pct}%)
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function GroupedComparisonChart({
  data,
  series,
  valueFormatter = (v) => String(v),
}: {
  data: Array<{ label: string; values: number[] }>;
  series: Array<{ name: string; color: string }>;
  valueFormatter?: (v: number) => string;
}) {
  if (!data.length) {
    return <div className="ot-empty-state">No comparison data available.</div>;
  }
  const maxVal = Math.max(...data.flatMap((d) => d.values), 1);

  return (
    <div>
      <div style={{ display: 'flex', gap: 16, marginBottom: 12, flexWrap: 'wrap' }}>
        {series.map((s) => (
          <div key={s.name} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
            <span style={{ width: 10, height: 10, borderRadius: 2, background: s.color, display: 'inline-block' }} />
            <span style={{ color: 'var(--slate-600)', fontWeight: 500 }}>{s.name}</span>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {data.map((row, rIdx) => (
          <div key={`${row.label}-${rIdx}`}>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--navy-900)', marginBottom: 4 }}>
              {row.label}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {row.values.map((val, vIdx) => (
                <div key={vIdx} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div style={{ flex: 1, height: 8, background: 'var(--slate-100)', borderRadius: 999, overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${Math.max(1, (val / maxVal) * 100)}%`,
                        height: '100%',
                        background: series[vIdx]?.color || '#2563eb',
                      }}
                    />
                  </div>
                  <span className="ot-num" style={{ fontSize: 11, width: 110, color: 'var(--slate-600)' }}>
                    {valueFormatter(val)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
