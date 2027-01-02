import npmDownloads from "../../npm-downloads.json";
import { m } from "../../paraglide/messages";

/** Heights are set by eye so each logo carries equal weight. */
const logos = [
  {
    src: "/images/used-by/starbucks.svg",
    alt: "Starbucks",
    width: 130,
    height: 21,
  },
  {
    src: "/images/used-by/kraft-heinz.png",
    alt: "Kraft Heinz",
    width: 112,
    height: 19,
  },
  { src: "/images/used-by/disney.svg", alt: "Disney", width: 75, height: 32 },
  { src: "/images/used-by/bose.svg", alt: "Bose", width: 110, height: 13 },
  {
    src: "/images/used-by/michelin.svg",
    alt: "Michelin",
    width: 126,
    height: 23,
  },
  {
    src: "/images/used-by/eth-zurich.svg",
    alt: "ETH Zurich",
    width: 90,
    height: 15,
  },
  { src: "/images/used-by/brave.svg", alt: "Brave", width: 81, height: 25 },
  {
    src: "/images/used-by/lovable.svg",
    alt: "",
    width: 18,
    height: 19,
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
      <div className="page flex flex-col gap-7 py-7 xl:flex-row xl:items-center xl:gap-7">
        <p className="flex shrink-0 items-center gap-x-3.5 gap-y-1.5 xl:flex-col xl:items-start">
          <span className="text-[36px] leading-none font-medium tracking-[-0.045em] text-brand tabular-nums">
            {yearlyDownloads()}
          </span>
          <span className="max-w-[170px] text-[13px] leading-[1.35] text-ink-muted">
            {m.home_proof_downloads_suffix()}
          </span>
        </p>
        {/* Two columns on phones, four on tablets, then one row. */}
        <ul className="grid grow grid-cols-2 items-center gap-x-4 gap-y-5 sm:grid-cols-4 sm:gap-y-6 lg:flex lg:justify-between">
          {logos.map((logo) => (
            <li key={logo.src} className="flex items-center gap-1.5">
              <img
                src={logo.src}
                alt={logo.alt}
                width={logo.width}
                height={logo.height}
                style={{ height: logo.height }}
                className="w-auto"
              />
              {logo.wordmark && (
                <span className="text-[18px] leading-none font-bold tracking-[-0.03em]">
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
