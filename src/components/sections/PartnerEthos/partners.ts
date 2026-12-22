import partnerFemaleImg from '@/assets/images/partner-female.jpg';
import partnerFemaleAvif from '@/assets/images/partner-female.avif';
import partnerMastrodimasImg from '@/assets/images/partner-mastrodimas.jpg';
import partnerMastrodimasAvif from '@/assets/images/partner-mastrodimas.avif';
import partnerVlachosImg from '@/assets/images/partner-vlachos.jpg';
import partnerVlachosAvif from '@/assets/images/partner-vlachos.avif';

export interface Partner {
  /** 1-based, matching the `attorneyN*` translation keys. */
  n: 1 | 2 | 3;
  avif: string;
  fallback: string;
  /**
   * Vertical `object-position` for a photograph framed differently from the
   * rest, per surface. Omitted, each surface keeps its own default (20% on the
   * card, 14% on the detail page) — those were tuned for head-and-shoulders
   * crops, and a portrait shot wider than that sinks the head down the frame.
   */
  focus?: { card?: string; page?: string };
}

/*
 * Partners 1 and 3 have their own portraits (`partner-vlachos`,
 * `partner-mastrodimas`), supplied by the firm and converted to greyscale to
 * sit with the third. Both are the same 1050x768 frame with the head near the
 * top edge, so they share one card focus.
 *
 * The stock `partner-male` portrait that used to stand in for both is no
 * longer referenced; its files are left in `assets/images`.
 */
export const partners: Partner[] = [
  // A square head-and-chest frame with the head near the top edge: the card's
  // default 20% starts below the hairline, so the strip is lifted a little.
  { n: 1, avif: partnerVlachosAvif, fallback: partnerVlachosImg, focus: { card: '6%' } },
  // Cropped hair-to-waist from a full-length frame: pinned to the top edge
  // on both surfaces so the defaults' headroom does not reappear.
  { n: 2, avif: partnerFemaleAvif, fallback: partnerFemaleImg, focus: { card: '0%', page: '0%' } },
  {
    n: 3,
    avif: partnerMastrodimasAvif,
    fallback: partnerMastrodimasImg,
    focus: { card: '6%' },
  },
];

/**
 * The detail-page route prefix.
 *
 * `partner/1` rather than `partner-1` or `partner?id=1`: App's `routeOf()`
 * splits the hash on `[?&]` to shed OAuth redirect payloads, so a query-style
 * id would be thrown away with them. A slash survives that split untouched,
 * and it keeps the id visibly a parameter rather than part of the page name —
 * so a future page genuinely called `partner-something` cannot collide with it.
 */
export const PARTNER_ROUTE_PREFIX = 'partner/';

/** The `href` a link to a partner's detail page should carry. */
export function partnerHref(n: Partner['n']): string {
  return `#${PARTNER_ROUTE_PREFIX}${n}`;
}

/**
 * Resolve a route name (already stripped by `routeOf()`) to a partner.
 *
 * Returns `null` for anything that is not a partner route and for an id with
 * no partner behind it — `#partner/9`, `#partner/`, `#partner/1x` — so the
 * router can fall through to the home page instead of rendering a page with
 * missing copy.
 */
export function partnerFromRoute(route: string): Partner | null {
  if (!route.startsWith(PARTNER_ROUTE_PREFIX)) return null;
  const id = route.slice(PARTNER_ROUTE_PREFIX.length);
  return partners.find((partner) => String(partner.n) === id) ?? null;
}
