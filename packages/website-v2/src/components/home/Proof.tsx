import npmDownloads from "../../npm-downloads.json";
import { m } from "../../paraglide/messages";

const logos = [
  { src: "/images/used-by/starbucks.svg", alt: "Starbucks", height: 28 },
  { src: "/images/used-by/kraft-heinz.png", alt: "Kraft Heinz", height: 21 },
  { src: "/images/used-by/bose.svg", alt: "Bose", height: 16 },
  { src: "/images/used-by/disney.svg", alt: "Disney", height: 28 },
  { src: "/images/used-by/eth-zurich.svg", alt: "ETH Zurich", height: 17 },
  { src: "/images/used-by/brave.svg", alt: "Brave", height: 25 },
  { src: "/images/used-by/michelin.svg", alt: "Michelin", height: 24 },
  { src: "/images/used-by/idealista.svg", alt: "idealista", height: 20 },
];

/** Downloads of the last 52 full weeks, for example "17.8M". */
function yearlyDownloads(): string {
  const total = npmDownloads.weeks
    .slice(-52)
    .reduce((sum, week) => sum + week.downloads, 0);
  return `${(total / 1_000_000).toFixed(1)}M`;
}

const cell =
  "flex h-[68px] items-center justify-center px-3 sm:h-[88px] xl:px-2.5";

/** Strip of customer logos and the yearly npm download count, joined to the hero. */
export function Proof() {
  return (
    <div className="border-y border-line">
      <ul className="page cells grid-cols-3 sm:grid-cols-5 xl:grid-cols-[repeat(9,1fr)_1.45fr]">
        {logos.map((logo) => (
          <li key={logo.alt} className={cell}>
            <img
              src={logo.src}
              alt={logo.alt}
              style={{ height: logo.height }}
              className="max-w-[min(140px,100%)] object-contain"
            />
          </li>
        ))}
        <li
          className={`${cell} gap-1.5 text-[18px] font-bold tracking-[-0.02em]`}
        >
          <img
            src="/images/used-by/lovable.svg"
            alt=""
            className="h-[18px] w-auto"
          />
          Lovable
        </li>
        <li
          className={`${cell} gap-x-2 bg-panel-soft text-center max-sm:col-span-3 max-sm:h-[52px] sm:flex-col`}
        >
          <span className="text-[19px] leading-tight font-medium tracking-[-0.03em] text-brand tabular-nums">
            {yearlyDownloads()}
          </span>
          <span className="text-[12px] leading-[1.3] text-balance text-ink-muted">
            {m.home_proof_downloads_suffix()}
          </span>
        </li>
      </ul>
    </div>
  );
}
