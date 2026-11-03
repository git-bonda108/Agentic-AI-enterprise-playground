import Image from "next/image";
import { cn } from "@/lib/utils";
import { BRAND } from "@/lib/brand";

/**
 * The client's logo for white-label editions. Light and dark artwork swap with the theme; `onDark` forces the light-on-dark
 * artwork for surfaces that are always dark (the sign-in hero). Falls back to the agent-graph mark for the unbranded product.
 */
export function BrandLogo({ height = 28, onDark = false, compact = false, className }: { height?: number; onDark?: boolean; compact?: boolean; className?: string }) {
  const art = compact ? BRAND.mark : BRAND.logo;
  if (!art) return <BrandMark size={height} className={className} />;
  const width = Math.round((art.width / art.height) * height);
  const alt = `${BRAND.clientName ?? BRAND.productName} logo`;
  if (onDark) return <Image src={art.dark} alt={alt} width={width} height={height} priority className={cn("shrink-0", className)} />;
  return (
    <span className={cn("inline-flex shrink-0", className)} style={{ width, height }}>
      <Image src={art.light} alt={alt} width={width} height={height} priority className="dark:hidden" />
      <Image src={art.dark} alt={alt} width={width} height={height} priority className="hidden dark:block" />
    </span>
  );
}

/**
 * The brand mark: an agent graph. A bright core node with three satellite agents on an orbit, joined by beams,
 * and a spark at the top right for the playground's experimental side. Drawn as a single SVG so it scales from
 * the favicon to the sign-in page, on the brand gradient tile.
 */
export function BrandMark({ size = 32, className, tile = true }: { size?: number; className?: string; tile?: boolean }) {
  if (BRAND.mark) {
    // White-label edition: the client's mark on a white tile, so it reads on both themes.
    const w = Math.round(size * 0.8);
    const h = Math.round((BRAND.mark.height / BRAND.mark.width) * w);
    return (
      <span className={cn("relative inline-grid shrink-0 place-items-center rounded-[22%] border border-black/5 bg-white shadow-sm", className)} style={{ width: size, height: size }} aria-hidden>
        <Image src={BRAND.mark.light} alt="" width={w} height={h} />
      </span>
    );
  }
  return (
    <span
      className={cn("relative inline-grid shrink-0 place-items-center rounded-[26%] text-white", tile && "gradient-brand animate-gradient-shift shadow-md shadow-violet-900/30", className)}
      style={{ width: size, height: size }}
      aria-hidden
    >
      <svg viewBox="0 0 64 64" width={size * 0.78} height={size * 0.78} fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="bm-core" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0.75" />
          </radialGradient>
        </defs>
        <circle cx="32" cy="32" r="21" stroke="#ffffff" strokeOpacity="0.45" strokeWidth="1.6" strokeDasharray="3.5 4.5" />
        <path d="M32 32 L32 11" stroke="#ffffff" strokeOpacity="0.85" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M32 32 L13.8 42.5" stroke="#ffffff" strokeOpacity="0.85" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M32 32 L50.2 42.5" stroke="#ffffff" strokeOpacity="0.85" strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="32" cy="11" r="5" fill="#ffffff" />
        <circle cx="13.8" cy="42.5" r="5" fill="#ffffff" />
        <circle cx="50.2" cy="42.5" r="5" fill="#ffffff" />
        <circle cx="32" cy="32" r="8.5" fill="url(#bm-core)" />
        <circle cx="32" cy="32" r="8.5" stroke="#ffffff" strokeOpacity="0.9" strokeWidth="1.5" />
        <path d="M53 8 L54.6 12.4 L59 14 L54.6 15.6 L53 20 L51.4 15.6 L47 14 L51.4 12.4 Z" fill="#ffffff" />
      </svg>
    </span>
  );
}
