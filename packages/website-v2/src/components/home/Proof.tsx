import type { CSSProperties } from "react";
import npmDownloads from "../../npm-downloads.json";
import { m } from "../../paraglide/messages";

/** One-color artwork. Heights are set by eye so each logo carries equal weight. */
const logos = [
  { src: "/images/used-by/mono/starbucks.svg", alt: "Starbucks", height: 24 },
  { src: "/images/used-by/mono/disney.svg", alt: "Disney", height: 36 },
  { src: "/images/used-by/mono/bose.svg", alt: "Bose", height: 14 },
  { src: "/images/used-by/mono/michelin.svg", alt: "Michelin", height: 25 },
  { src: "/images/used-by/mono/brave.svg", alt: "Brave", height: 28 },
  {
    src: "/images/used-by/mono/lovable.svg",
    alt: "",
    height: 20,
    wordmark: "Lovable",
  },
];

/** Downloads of the last 52 full weeks, for example "17.8M". */
function yearlyDownloads(): string {
  const total = npmDownloads.weeks
    .slice(-52)
    .reduce((sum, week) => sum + week.downloads, 0);
  return `${(total / 1_000_000).toFixed(1)}M`;
}

/** The yearly npm download count and customer logos, closing the hero. */
export function Proof() {
  return (
    <div className="border-y border-line">
      <div className="page flex flex-col gap-7 py-7 xl:flex-row xl:items-center xl:gap-12">
        <p className="flex shrink-0 items-center gap-3.5">
          <span className="text-[36px] leading-none font-medium tracking-[-0.045em] text-brand tabular-nums">
            {yearlyDownloads()}
          </span>
          <span className="max-w-[170px] text-[13px] leading-[1.35] text-ink-muted">
            {m.home_proof_downloads_suffix()}
          </span>
        </p>
        {/* Two rows of three that reach both page edges, then one row. */}
        <ul className="grid grow grid-cols-3 items-center gap-y-6 lg:flex lg:justify-between">
          {logos.map((logo) => (
            <li
              key={logo.src}
              className="flex items-center gap-1.5 justify-self-center nth-[3n]:justify-self-end nth-[3n+1]:justify-self-start sm:gap-2"
            >
              <img
                src={logo.src}
                alt={logo.alt}
                style={{ "--logo": `${logo.height}px` } as CSSProperties}
                className="h-[calc(var(--logo)*0.7)] w-auto sm:h-(--logo)"
              />
              {logo.wordmark && (
                <span className="text-[15px] leading-none font-bold tracking-[-0.03em] sm:text-[20px]">
                  {logo.wordmark}
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
