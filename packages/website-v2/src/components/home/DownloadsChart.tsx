import { useMemo, useRef, useState } from "react";
import type { PointerEvent } from "react";
import npmDownloads from "../../npm-downloads.json";
import { Section, SectionHead } from "./Section";
import { DitherCanvas } from "../dither/DitherCanvas";
import { areaScene } from "../dither/scenes";
import { m } from "../../paraglide/messages";
import { getLocale } from "../../paraglide/runtime";
import {
  DEFAULT_LOCALE,
  INTL_LOCALE_MAP,
  isSupportedLocale,
} from "../../i18n/config";

const VW = 1000;
const VH = 220;
const PAD = 8;

const ranges = [
  { key: "90d", label: "90d", weeks: 13 },
  { key: "6m", label: "6m", weeks: 26 },
  { key: "12m", label: "12M", weeks: 53 },
] as const;

type RangeKey = (typeof ranges)[number]["key"];

type Week = { weekEnding: string; downloads: number };

const allWeeks: Week[] = npmDownloads.weeks;

function getIntlLocale(): string {
  const rawLocale = getLocale();
  const locale = isSupportedLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
  return INTL_LOCALE_MAP[locale];
}

function formatDay(value: Date, intlLocale: string): string {
  return value.toLocaleDateString(intlLocale, {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatMonth(value: Date, intlLocale: string): string {
  return value.toLocaleDateString(intlLocale, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Short count for labels: 667k, 1M, 1.4M. */
function formatCount(value: number): string {
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }
  return value >= 1000 ? `${Math.round(value / 1000)}k` : String(value);
}

const toPercent = (value: number, total: number) =>
  `${((value / total) * 100).toFixed(2)}%`;

function weekStart(weekEnding: string): Date {
  const start = new Date(`${weekEnding}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - 6);
  return start;
}

/**
 * Weekly npm downloads of @inlang/sdk with 90d / 6m / 12M ranges, drawn from
 * the statically generated npm-downloads.json.
 */
export function DownloadsChart() {
  const intlLocale = getIntlLocale();
  const [range, setRange] = useState<RangeKey>("12m");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  const data = useMemo(() => {
    const take = ranges.find((r) => r.key === range)?.weeks ?? allWeeks.length;
    return allWeeks.slice(Math.max(0, allWeeks.length - take));
  }, [range]);

  const { points, ticks } = useMemo(() => {
    const values = data.map((week) => week.downloads);
    const max = Math.max(...values);
    const min = Math.min(...values);
    const floor = min * 0.4;
    const span = Math.max(1, max - floor);
    const toY = (value: number) =>
      VH - PAD - ((value - floor) / span) * (VH - PAD * 2);
    const points = data.map((week, i) => {
      const x = data.length === 1 ? VW : (i / (data.length - 1)) * VW;
      return [x, toY(week.downloads)] as const;
    });

    // Pick a "nice" tick step that yields at most about 5 axis labels.
    const stepCandidates = [1, 2, 2.5, 5]
      .flatMap((base) =>
        [1_000, 10_000, 100_000, 1_000_000].map(
          (magnitude) => base * magnitude,
        ),
      )
      .sort((a, b) => a - b);
    const step =
      stepCandidates.find((candidate) => span / candidate <= 5) ??
      stepCandidates[stepCandidates.length - 1];
    const ticks: Array<{ value: number; y: number }> = [];
    for (
      let value = Math.ceil(floor / step) * step;
      value <= max;
      value += step
    ) {
      ticks.push({ value, y: toY(value) });
    }
    return { points, ticks };
  }, [data]);

  const linePath = points
    .map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`)
    .join(" ");
  const area = useMemo(
    () => areaScene(points.map(([x, y]) => [x / VW, y / VH] as const)),
    [points],
  );
  const latest = allWeeks[allWeeks.length - 1];
  const latestDate = latest
    ? formatDay(new Date(`${latest.weekEnding}T00:00:00Z`), intlLocale)
    : "";

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const wrap = wrapRef.current;
    if (!wrap || points.length === 0) return;
    const rect = wrap.getBoundingClientRect();
    const frac = Math.min(
      1,
      Math.max(0, (event.clientX - rect.left) / rect.width),
    );
    setHoverIdx(Math.round(frac * (data.length - 1)));
  };

  const hovered = hoverIdx !== null ? data[hoverIdx] : null;
  const hoveredPoint = hoverIdx !== null ? points[hoverIdx] : null;

  return (
    <Section id="adoption">
      <SectionHead
        title={m.home_adoption_heading()}
        lead={
          <>
            {m.home_adoption_subtitle_prefix()}{" "}
            <code className="text-[15px] text-ink-secondary">@inlang/sdk</code>
            {latest && (
              <>
                {" "}
                ·{" "}
                {m.home_adoption_last_week({
                  count: formatCount(latest.downloads),
                  date: latestDate,
                })}
              </>
            )}
          </>
        }
        action={
          <div className="inline-flex gap-1 rounded-md border border-line-strong p-1">
            {ranges.map((r) => (
              <button
                key={r.key}
                type="button"
                aria-pressed={range === r.key}
                onClick={() => {
                  setRange(r.key);
                  setHoverIdx(null);
                }}
                className={`min-h-9 min-w-12 cursor-pointer rounded-md px-3 text-[14px] font-medium tabular-nums transition-colors ${
                  range === r.key
                    ? "bg-ink text-paper"
                    : "text-ink-muted hover:bg-surface-strong hover:text-ink"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        }
      />

      <div className="panel pt-10">
        <div
          ref={wrapRef}
          className="relative h-[220px] cursor-crosshair md:h-[320px]"
          onPointerMove={onPointerMove}
          onPointerLeave={() => setHoverIdx(null)}
        >
          {ticks.map((tick) => (
            <span
              key={tick.value}
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 border-t border-line"
              style={{ top: toPercent(tick.y, VH) }}
            />
          ))}
          <DitherCanvas scene={area} />
          <svg
            viewBox={`0 0 ${VW} ${VH}`}
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full"
            role="img"
            aria-label={m.home_adoption_chart_aria()}
          >
            <path
              d={linePath}
              fill="none"
              stroke="var(--color-brand-bright)"
              strokeWidth="2"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {ticks.map((tick) => (
            <span
              key={tick.value}
              className="pointer-events-none absolute left-5 -translate-y-1/2 rounded-md bg-paper px-1.5 text-[13px] leading-[1.4] text-ink-muted tabular-nums md:left-[22px]"
              style={{ top: toPercent(tick.y, VH) }}
            >
              {formatCount(tick.value)}
            </span>
          ))}
          {hovered && hoveredPoint && (
            <>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 border-l border-dashed border-ink-faint"
                style={{ left: toPercent(hoveredPoint[0], VW) }}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute h-2.5 w-2.5 -translate-1/2 rounded-full border-2 border-brand-bright bg-paper"
                style={{
                  left: toPercent(hoveredPoint[0], VW),
                  top: toPercent(hoveredPoint[1], VH),
                }}
              />
              <div
                className="pointer-events-none absolute z-[5] flex -translate-x-1/2 translate-y-[-128%] flex-col gap-0.5 rounded-md bg-ink px-3 py-2 whitespace-nowrap text-paper"
                style={{
                  // Keeps the tooltip inside the rails at either end.
                  left: `clamp(84px, ${toPercent(hoveredPoint[0], VW)}, 100% - 84px)`,
                  top: `max(72px, ${toPercent(hoveredPoint[1], VH)})`,
                }}
              >
                <span className="text-[14px] font-medium">
                  {m.home_adoption_tooltip_downloads({
                    count: hovered.downloads.toLocaleString(intlLocale),
                  })}
                </span>
                <span className="text-[13px] text-white/70">
                  {m.home_adoption_tooltip_week_of({
                    date: formatDay(weekStart(hovered.weekEnding), intlLocale),
                  })}
                </span>
              </div>
            </>
          )}
        </div>
        <div className="gutter flex items-baseline justify-between gap-4 border-t border-line py-4 text-[14px] text-ink-muted">
          <span>
            {data[0] && formatMonth(weekStart(data[0].weekEnding), intlLocale)}
          </span>
          <span className="text-right">
            {latest && m.home_adoption_through({ date: latestDate })}
          </span>
        </div>
      </div>
    </Section>
  );
}
