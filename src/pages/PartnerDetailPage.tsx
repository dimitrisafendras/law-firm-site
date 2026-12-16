import { useEffect } from 'react';
import type { CSSProperties, JSX } from 'react';
import { useTranslation } from '@/i18n';
import { Navbar, Container, Card, EditableText, AuthNavControl } from '@/components';
import { VkmLogo } from '@/assets/VkmLogo';
import { CircuitField } from '@/components/CircuitField/CircuitField';
import { AmbientParticles } from '@/components/AmbientParticles';
import type { Partner } from '@/components/sections/PartnerEthos/partners';
import './PartnerDetailPage.css';

interface PartnerDetailPageProps {
  partner: Partner;
}

/**
 * One partner, at `#partner/<n>`.
 *
 * Every string but one is an `attorneyN*` key the team section already uses, so
 * the card and this page can never disagree about a name, a rank or a
 * specialism, and an admin editing either one edits both.
 *
 * The exception is the biography. The card holds about forty words before it
 * outgrows the other two cards in its set, and a profile is where a reader
 * comes for the long version: training, languages, the kind of work. So the
 * card keeps `attorneyNBio` and this page reads `attorneyNBioLong`, several
 * paragraphs separated by a blank line. They are edited separately on purpose.
 *
 * Same ground as the auth pages — Navbar over a `.page-ramp` main with the
 * circuit field — so it stands on the site's ground rather than beside it. No
 * footer: this page is one profile with a way back to the team section at the
 * top of it, and a full sitemap under a single biography is a second navigation
 * for a page that has exactly one destination. `App` resolves the id before
 * rendering; an id with no partner behind it never reaches this component.
 *
 * ─── The composition, and why it is this one ────────────────────────────────
 *
 * The practice detail page is built from the same four regions under the same
 * names, and PracticeDetailPage.tsx documents the reasoning once for both:
 *
 *   rail      one line: the way back on the left, the page's index on the right
 *   plate     the figure — a portrait here, the practice page's artwork there
 *   identity  h1 with a chip column on the right
 *   panels    prose on the left, a numbered ledger on the right
 *
 * Two things are this page's own. The focus/origin pair has moved out of the
 * identity and onto the plate's foot, where it captions the portrait instead of
 * sitting between the role and the call to action costing the identity a whole
 * row. And the three specialisations are the same numbered ledger the practice
 * page gives its five services — as pills they filled the top eighth of a
 * full-height panel and left the rest empty, which is the fault this layout
 * exists to remove.
 */
export default function PartnerDetailPage({ partner }: PartnerDetailPageProps): JSX.Element {
  const { n, avif, fallback, focus } = partner;
  const { t } = useTranslation();

  /*
   * A hash the document has no element for leaves the scroll position exactly
   * where it was, so arriving from a card halfway down the home page would open
   * this one halfway down. Keyed on `n` so moving between two partners resets
   * too.
   *
   * Still needed with the page held to one screen: the gate is a media query,
   * so below it this page scrolls like any other, and above it the reader may
   * still have scrolled the home page before clicking.
   *
   * `behavior: 'instant'` rather than the default: index.css sets
   * `scroll-behavior: smooth` on the root for in-page anchors, and the default
   * `'auto'` defers to it — which would animate a page that has already been
   * replaced all the way up from wherever the team section happened to be.
   */
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [n]);

  const name = t(`attorney${n}Name`);

  return (
    <>
      <Navbar
        logo={
          <a href="#" className="firm-logo" aria-label={t('firmName')}>
            <VkmLogo className="firm-logo__mark" />
          </a>
        }
        links={[
          { label: t('navTeam'), href: '#team' },
          { label: t('navPractice'), href: '#practice' },
          { label: t('navClients'), href: '#clients' },
          { label: t('navContact'), href: '#contact' },
        ]}
        cta={<AuthNavControl />}
      />

      <main className="partner-page page-ramp page-ramp--short">
        <CircuitField />
        <AmbientParticles />

        <Container className="partner-page__inner">
          {/* The way back and what this page is, on one line over the hairline
              that is the composition's top edge — two stacked micro-labels
              before, two rows for two labels. */}
          <div className="partner-page__rail">
            <a className="partner-page__back" href="#team">
              <span aria-hidden="true">&#8592;</span>
              <EditableText tKey="partnerBackToTeam" as="span" />
            </a>
            {/* The rank rides in the rail with the page's category, the way the
                practice page's overline carries its domain numeral. It used to
                be an accent pill beside the name — see the note on
                `.partner-page__rank`. */}
          </div>

          <div className="partner-page__stage">
            <Card as="figure" lensing={false} className="glass--matte partner-page__plate">
              <picture>
                <source type="image/avif" srcSet={avif} />
                <img
                  src={fallback}
                  alt={name}
                  className="partner-page__image"
                  style={focus?.page ? ({ '--portrait-focus': focus.page } as CSSProperties) : undefined}
                  width={512}
                  height={640}
                  decoding="async"
                />
              </picture>

              {/* Captions the portrait rather than interrupting the identity.
                  A `dl` again: the specialties are a label/value pair now like
                  the focus beside them, so there is no prose left needing a
                  wrapper that a `dl` would not accept as a child. */}
              <dl className="partner-page__plate-foot">
                <div className="partner-page__meta-item">
                  <EditableText
                    tKey="partnerSpecialtiesLabel"
                    as="dt"
                    className="partner-page__meta-label"
                  />
                  {/* Two keys in one value, so the `dd` is composed here rather
                      than being a single `EditableText` — each specialism stays
                      separately editable. */}
                  <dd className="partner-page__meta-value">
                    <EditableText tKey={`attorney${n}Spec1`} as="span" /> &amp;{' '}
                    <EditableText tKey={`attorney${n}Spec2`} as="span" />
                  </dd>
                </div>
                <div className="partner-page__meta-item">
                  <EditableText
                    tKey="teamFocusLabel"
                    as="dt"
                    className="partner-page__meta-label"
                  />
                  <EditableText
                    tKey={`attorney${n}Focus`}
                    as="dd"
                    className="partner-page__meta-value"
                  />
                </div>
              </dl>
            </Card>

            <div className="partner-page__identity">
              {/* The designation as an eyebrow above the name's left edge, then
                  the name. It stays OUTSIDE the `h1` on purpose: it would
                  otherwise join the page's accessible heading, and this page's
                  title is the name. Source order is the reading order. */}
              <div className="partner-page__namerow">
                <EditableText
                  tKey={`attorney${n}Title`}
                  as="span"
                  className="partner-page__honorific"
                />
                <EditableText tKey={`attorney${n}Name`} as="h1" className="partner-page__name" />
              </div>
              <EditableText
                tKey="partnerContactCta"
                as="a"
                className="btn btn--primary btn--md partner-page__cta"
                elementProps={{ href: '#contact' }}
              />
            </div>

            <Card
              as="section"
              lensing={false}
              className="glass--matte partner-page__panel partner-page__panel--prose"
              aria-labelledby={`partner-about-${n}`}
            >
              <EditableText
                tKey="partnerAboutLabel"
                as="h2"
                className="partner-page__panel-title"
                elementProps={{ id: `partner-about-${n}` }}
              />
              {/* The scrolling region is this wrapper and never the Card: the
                  Card is the material, and a scrollbar on it would drag the
                  glass's own light layers off the top of the surface. */}
              <div className="partner-page__panel-body">
                <EditableText
                  tKey={`attorney${n}BioLong`}
                  as="div"
                  className="partner-page__bio"
                  multiline
                />
              </div>
            </Card>

            <Card
              as="section"
              lensing={false}
              className="glass--matte partner-page__panel partner-page__panel--ledger"
              aria-labelledby={`partner-specialties-${n}`}
            >
              <EditableText
                tKey="partnerSpecialtiesLabel"
                as="h2"
                className="partner-page__panel-title"
                elementProps={{ id: `partner-specialties-${n}` }}
              />
              <div className="partner-page__panel-body">
                <ul className="partner-page__ledger">
                  {([1, 2, 3] as const).map((slot) => (
                    <li key={slot} className="partner-page__ledger-row">
                      {/* An ornament, not a rank — the three are unordered,
                          which is why this stays a `ul` and the index is
                          hidden. */}
                      <span className="partner-page__ledger-index" aria-hidden="true">
                        {String(slot).padStart(2, '0')}
                      </span>
                      <EditableText
                        tKey={`attorney${n}Spec${slot}`}
                        as="span"
                        className="partner-page__ledger-text"
                      />
                    </li>
                  ))}
                </ul>
              </div>
            </Card>
          </div>
        </Container>
      </main>
    </>
  );
}
