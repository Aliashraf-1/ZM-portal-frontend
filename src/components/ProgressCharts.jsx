"use client";

import { useMemo } from "react";

/**
 * Lightweight, dependency-free progress charts (#3).
 * Rendered with inline SVG so they work in any environment with no extra packages.
 * Used on the admin user-detail page to visualize training progress.
 */

function formatTime(seconds) {
  const total = Math.floor(Number(seconds || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return hours ? `${hours}h ${minutes}m` : `${minutes}m`;
}

/**
 * Horizontal bar chart of time spent per module.
 */
export function TimePerModuleChart({ modules }) {
  const data = useMemo(() => {
    return (modules || [])
      .map((m) => ({
        title: m.title,
        seconds: Number(m.seconds || 0),
        target: Math.max(1, Number(m.estimatedMinutes || 0) * 60),
      }))
      .filter((d) => d.seconds > 0 || d.target > 0)
      .sort((a, b) => b.seconds - a.seconds);
  }, [modules]);

  const maxSeconds = Math.max(1, ...data.map((d) => d.seconds));

  if (data.length === 0) {
    return <p className="rounded-2xl border border-dashed border-slate-300 bg-white/60 px-5 py-8 text-center text-sm text-slate-500">No training time recorded yet.</p>;
  }

  return (
    <div className="space-y-3">
      {data.map((d) => {
        const pct = Math.min(100, Math.round((d.seconds / d.target) * 100));
        const widthPct = Math.max(2, Math.round((d.seconds / maxSeconds) * 100));
        return (
          <div key={d.title} className="rounded-xl border border-slate-200 bg-white/70 p-3 dark:border-slate-700/60 dark:bg-slate-800/60">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="truncate font-bold text-slate-700 dark:text-slate-200">{d.title}</span>
              <span className="font-semibold text-slate-500 dark:text-slate-400">{formatTime(d.seconds)} / {formatTime(d.target)}</span>
            </div>
            <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700">
              <div className="h-full rounded-full bg-gradient-to-r from-blue-700 to-cyan-500" style={{ width: `${widthPct}%` }} />
            </div>
            <p className="mt-1 text-[11px] text-slate-400">{pct}% of target time</p>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Donut chart showing overall completion (modules completed / total).
 */
export function CompletionDonut({ completed, total }) {
  const value = Math.max(0, Math.min(total || 0, Number(completed || 0)));
  const pct = total > 0 ? value / total : 0;
  const radius = 54;
  const stroke = 14;
  const circumference = 2 * Math.PI * radius;
  const dash = circumference * pct;

  return (
    <div className="flex items-center gap-5">
      <svg viewBox="0 0 140 140" className="h-28 w-28 -rotate-90">
        <circle cx="70" cy="70" r={radius} fill="none" stroke="currentColor" strokeWidth={stroke} className="text-slate-200 dark:text-slate-700" />
        <circle
          cx="70" cy="70" r={radius} fill="none" stroke="url(#zd-donut-grad)" strokeWidth={stroke}
          strokeLinecap="round" strokeDasharray={`${dash} ${circumference}`}
        />
        <defs>
          <linearGradient id="zd-donut-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1768d2" />
            <stop offset="100%" stopColor="#20b5cc" />
          </linearGradient>
        </defs>
      </svg>
      <div>
        <p className="text-3xl font-black text-slate-900 dark:text-slate-100">{value}<span className="text-lg font-semibold text-slate-400">/{total}</span></p>
        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Modules completed</p>
        <p className="mt-1 text-[11px] text-slate-400">{Math.round(pct * 100)}% complete</p>
      </div>
    </div>
  );
}

/**
 * A simple line/area chart of cumulative training time over the user's visit history.
 */
export function ActivityTrendChart({ visits }) {
  const points = useMemo(() => {
    // Build a timeline from visit timestamps (chronological).
    const all = (visits || [])
      .flatMap((v) => (v.timestamps || []).map((ts) => new Date(ts).getTime()))
      .filter((t) => !Number.isNaN(t))
      .sort((a, b) => a - b);
    return all;
  }, [visits]);

  if (points.length < 2) {
    return <p className="rounded-2xl border border-dashed border-slate-300 bg-white/60 px-5 py-8 text-center text-sm text-slate-500">Not enough visit data to show a trend yet.</p>;
  }

  const width = 520;
  const height = 140;
  const pad = 8;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;

  const coords = points.map((t, i) => {
    const x = pad + (i / (points.length - 1)) * (width - pad * 2);
    const y = height - pad - ((t - min) / span) * (height - pad * 2);
    return [x, y];
  });

  const linePath = coords.map((c, i) => `${i === 0 ? "M" : "L"}${c[0].toFixed(1)},${c[1].toFixed(1)}`).join(" ");
  const areaPath = `${linePath} L${coords[coords.length - 1][0].toFixed(1)},${height - pad} L${coords[0][0].toFixed(1)},${height - pad} Z`;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white/70 p-4 dark:border-slate-700/60 dark:bg-slate-800/60">
      <p className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Activity trend</p>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full">
        <defs>
          <linearGradient id="zd-trend-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1768d2" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#1768d2" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={areaPath} fill="url(#zd-trend-grad)" />
        <path d={linePath} fill="none" stroke="#1768d2" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {coords.map((c, i) => (
          <circle key={i} cx={c[0]} cy={c[1]} r="3" fill="#20b5cc" />
        ))}
      </svg>
      <p className="mt-2 text-[11px] text-slate-400">{points.length} activity events across {new Date(min).toLocaleDateString()} → {new Date(max).toLocaleDateString()}</p>
    </div>
  );
}
