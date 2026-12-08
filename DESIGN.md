---
version: alpha
name: Airbnb-design-analysis
description: A warm, generous consumer marketplace anchored on a clean white canvas and Airbnb Rausch (#ff385c), the single brand voltage that carries every primary CTA, search-button orb, and rating dot. Type runs Airbnb Cereal VF at modest weights — display sits at 22–28px in weight 500/600 rather than the heavy 700+ that fintech and enterprise systems use; the brand trusts photography and generous whitespace over typographic muscle. Three product entries (Homes, Experiences, Services) sit in the top nav with hand-illustrated 32-icon glyphs and "NEW" badges, signaling a marketplace expansion rather than a feature dump. Pill-shaped search bars (`{rounded.full}`), softly rounded property cards (`{rounded.lg}` ~14px), and 32px button radii read as friendly and human — there is no hard corner anywhere except the body grid.

colors:
  primary: "#ff385c"
  primary-active: "#e00b41"
  primary-disabled: "#ffd1da"
  primary-error-text: "#c13515"
  primary-error-text-hover: "#b32505"
  luxe: "#460479"
  plus: "#92174d"
  ink: "#222222"
  body: "#3f3f3f"
  muted: "#6a6a6a"
  muted-soft: "#929292"
  hairline: "#dddddd"
  hairline-soft: "#ebebeb"
  border-strong: "#c1c1c1"
  canvas: "#ffffff"
  surface-soft: "#f7f7f7"
  surface-card: "#ffffff"
  surface-strong: "#f2f2f2"
  on-primary: "#ffffff"
  on-dark: "#ffffff"
  legal-link: "#428bff"
  star-rating: "#222222"
  scrim: "#000000"

typography:
  display-xl:
    fontFamily: "'Airbnb Cereal VF', Circular, -apple-system, system-ui, Roboto, 'Helvetica Neue', sans-serif"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 1.43
    letterSpacing: 0
  display-lg:
    fontFamily: "'Airbnb Cereal VF', Circular, sans-serif"
    fontSize: 22px
    fontWeight: 500
    lineHeight: 1.18
    letterSpacing: -0.44px
  display-md:
    fontFamily: "'Airbnb Cereal VF', Circular, sans-serif"
    fontSize: 21px
    fontWeight: 700
    lineHeight: 1.43
    letterSpacing: 0
  display-sm:
    fontFamily: "'Airbnb Cereal VF', Circular, sans-serif"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 1.20
    letterSpacing: -0.18px
  title-md:
    fontFamily: "'Airbnb Cereal VF', Circular, sans-serif"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: 0
  title-sm:
    fontFamily: "'Airbnb Cereal VF', Circular, sans-serif"
    fontSize: 16px
    fontWeight: 500
    lineHeight: 1.25
    letterSpacing: 0
  rating-display:
    fontFamily: "'Airbnb Cereal VF', Circular, sans-serif"
    fontSize: 64px
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: -1px
  body-md:
    fontFamily: "'Airbnb Cereal VF', Circular, sans-serif"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: 0
  body-sm:
    fontFamily: "'Airbnb Cereal VF', Circular, sans-serif"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.43
    letterSpacing: 0
  caption:
    fontFamily: "'Airbnb Cereal VF', Circular, sans-serif"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 1.29
    letterSpacing: 0
  caption-sm:
    fontFamily: "'Airbnb Cereal VF', Circular, sans-serif"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.23
    letterSpacing: 0
  badge:
    fontFamily: "'Airbnb Cereal VF', Circular, sans-serif"
    fontSize: 11px
    fontWeight: 600
    lineHeight: 1.18
    letterSpacing: 0
  micro-label:
    fontFamily: "'Airbnb Cereal VF', Circular, sans-serif"
    fontSize: 12px
    fontWeight: 700
    lineHeight: 1.33
    letterSpacing: 0
  uppercase-tag:
    fontFamily: "'Airbnb Cereal VF', Circular, sans-serif"
    fontSize: 8px
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: 0.32px
    textTransform: uppercase
  button-md:
    fontFamily: "'Airbnb Cereal VF', Circular, sans-serif"
    fontSize: 16px
    fontWeight: 500
    lineHeight: 1.25
    letterSpacing: 0
  button-sm:
    fontFamily: "'Airbnb Cereal VF', Circular, sans-serif"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 1.29
    letterSpacing: 0
  link:
    fontFamily: "'Airbnb Cereal VF', Circular, sans-serif"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.43
    letterSpacing: 0
  nav-link:
    fontFamily: "'Airbnb Cereal VF', Circular, sans-serif"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: 0

rounded:
  none: 0px
  xs: 4px
  sm: 8px
  md: 14px
  lg: 20px
  xl: 32px
  full: 9999px

spacing:
  xxs: 2px
  xs: 4px
  sm: 8px
  md: 12px
  base: 16px
  lg: 24px
  xl: 32px
  xxl: 48px
  section: 64px

components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.button-md}"
    rounded: "{rounded.sm}"
    padding: 14px 24px
    height: 48px
  button-primary-active:
    backgroundColor: "{colors.primary-active}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.sm}"
  button-primary-disabled:
    backgroundColor: "{colors.primary-disabled}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.sm}"
  button-secondary:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.button-md}"
    rounded: "{rounded.sm}"
    padding: 13px 23px
    height: 48px
  button-tertiary-text:
    backgroundColor: transparent
    textColor: "{colors.ink}"
    typography: "{typography.button-md}"
  button-pill-rausch:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.button-sm}"
    rounded: "{rounded.full}"
    padding: 10px 20px
  search-orb:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.full}"
    height: 48px
  icon-button-circle:
    backgroundColor: "{colors.surface-strong}"
    textColor: "{colors.ink}"
    rounded: "{rounded.full}"
    height: 32px
  icon-button-outline:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    rounded: "{rounded.full}"
    height: 40px
  top-nav:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.nav-link}"
    height: 80px
  product-tab-active:
    backgroundColor: transparent
    textColor: "{colors.ink}"
    typography: "{typography.nav-link}"
    rounded: "{rounded.none}"
  product-tab-inactive:
    backgroundColor: transparent
    textColor: "{colors.muted}"
    typography: "{typography.nav-link}"
  search-bar-pill:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.full}"
    padding: 14px 24px
    height: 64px
  search-field-segment:
    backgroundColor: transparent
    textColor: "{colors.ink}"
    typography: "{typography.caption}"
    padding: 8px 24px
  category-strip:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.muted}"
    typography: "{typography.button-sm}"
  category-tab-active:
    backgroundColor: transparent
    textColor: "{colors.ink}"
    typography: "{typography.button-sm}"
    rounded: "{rounded.none}"
  property-card:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.md}"
  property-card-photo:
    rounded: "{rounded.md}"
  experience-card:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.title-md}"
    rounded: "{rounded.md}"
  city-link-block:
    backgroundColor: transparent
    textColor: "{colors.ink}"
    typography: "{typography.title-sm}"
  rating-display-card:
    backgroundColor: transparent
    textColor: "{colors.ink}"
    typography: "{typography.rating-display}"
  guest-favorite-badge:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.badge}"
    rounded: "{rounded.full}"
    padding: 4px 10px
  new-tag:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.uppercase-tag}"
    rounded: "{rounded.full}"
    padding: 2px 6px
  amenity-row:
    backgroundColor: transparent
    textColor: "{colors.ink}"
    typography: "{typography.body-md}"
    padding: 12px 0
  reviews-card:
    backgroundColor: transparent
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
  host-card:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.md}"
    padding: 24px
  reservation-card:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.body-md}"
    rounded: "{rounded.md}"
    padding: 24px
  date-picker-day:
    backgroundColor: transparent
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.full}"
  date-picker-day-selected:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-dark}"
    rounded: "{rounded.full}"
  text-input:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.body-md}"
    rounded: "{rounded.sm}"
    padding: 14px 12px
    height: 56px
  footer-light:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    padding: 48px 80px
  footer-link:
    backgroundColor: transparent
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
  legal-band:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.muted}"
    typography: "{typography.caption-sm}"
---

## How canon applies this

Source: <https://getdesign.md/airbnb/design-md>, adopted for the whole web app on 2026-12-08. The tokens live in `frontend/web/app/globals.css`; the rules for components are in CLAUDE.md → "Keep the design". Where canon departs from the system below:

- **Font:** Airbnb Cereal VF is licensed to Airbnb, so canon uses **Inter** (the substitute this file names), served from the site via `@fontsource-variable/inter`.
- **Dark mode:** Airbnb's public web has none; canon keeps its dark theme (neutral greys, same Rausch for actions, a lighter red for text).
- **Brand red as text:** `accent-fg` is Rausch Active (#e00b41), which passes 4.5:1 on white, for errors, likes and "in progress". Rausch itself (#ff385c) is the fill colour.
- **Layouts:** page structures (header, profile, franchise and work pages, feed) stay canon's own; the system supplies colour, type, shape, elevation and component styling, not Airbnb's page layouts or listing content.
- **Covers:** canon's poster covers take the property-card treatment (14px corners), not the 1:1 photo aspect.

## Overview

Airbnb is the canonical example of a generous, photography-led consumer marketplace. The base canvas is **pure white** (`{colors.canvas}` — #ffffff) with deep near-black ink (`{colors.ink}` — #222222) for headlines and body, and a single voltage of **Rausch** (`{colors.primary}` — #ff385c) carrying every primary CTA, the search-button orb, the heart save state, and inline brand links. There is no secondary brand color in mainline marketing — the **Luxe purple** (`{colors.luxe}` — #460479) and **Plus magenta** (`{colors.plus}` — #92174d) tokens are sub-brand accents that only appear inside Airbnb Luxe / Plus contexts.

Type runs **Airbnb Cereal VF** (a custom variable font Airbnb licenses), with **Circular** as the historic in-house fallback and a system stack underneath. Cereal sits at modest weights — display headlines render at 22–28px in weight 500–600, not the heavy 700+ weights that financial or enterprise systems lean on. The hero h1 on the homepage is just 28px / 700, which would feel small on a typical SaaS page; here it works because the layout leans on photography for visual weight rather than typographic muscle.

The shape language is **soft**. Buttons are 8px radius (`{rounded.sm}`), property cards are ~14px (`{rounded.md}`), the search bar is fully pill-shaped (`{rounded.full}`), wishlist hearts and search orbs are circles (`{rounded.full}`), and category strip rounded corners run at 32px (`{rounded.xl}`). There is essentially no hard corner anywhere except the body grid itself — every interactive element is rounded.

**Key Characteristics:**
- Single accent color: `{colors.primary}` (#ff385c — "Rausch") carries every primary CTA, the search orb, the heart save state, and the brand wordmark. Used scarcely — most pages are 90% white + ink with one or two Rausch moments.
- Custom variable type: `Airbnb Cereal VF`. Display weights sit at 500–700, body at 400. Modest weight is intentional — the system trusts photography for visual heft.
- Pill-shaped global search bar: white surface, fully rounded (`{rounded.full}`), terminated by a circular Rausch search orb (`{component.search-orb}`).
- Property cards are photo-first: rectangles with `{rounded.md}` corner clipping, a floating badge top-left, a heart icon top-right, then 4–5 lines of meta beneath.
- Editorial dropdowns (footer, language picker) are clean text columns over the white canvas — no card surface, no shadow.
- The design system caps elevation at one shadow tier (`box-shadow: rgba(0,0,0,0.02) 0 0 0 1px, rgba(0,0,0,0.04) 0 2px 6px, rgba(0,0,0,0.1) 0 4px 8px`) — used on hover-floated cards and search/account dropdowns.
- 8px base spacing system, with major sections at `{spacing.section}` (64px).

## Colors

- **Rausch** (`{colors.primary}` — #ff385c): the single brand color. Primary CTA backgrounds, the search orb, the heart save state, inline brand links.
- **Rausch Active** (`{colors.primary-active}` — #e00b41): the press / pointer-down variant.
- **Rausch Disabled** (`{colors.primary-disabled}` — #ffd1da): a pale tint used on disabled CTAs.
- **Canvas** (#ffffff) is the page floor; **Surface Soft** (#f7f7f7) the lightest fill (disabled fields, sub-nav hover); **Surface Strong** (#f2f2f2) the circular icon-button surface.
- **Hairline** (#dddddd) is the default 1px border; **Hairline Soft** (#ebebeb) a lighter divider; **Border Strong** (#c1c1c1) for disabled outlines and form inputs.
- **Ink** (#222222) is the dominant text color, never pure black; **Body** (#3f3f3f) for long-form copy; **Muted** (#6a6a6a) for sub-titles, inactive tabs and "View all" links; **Muted Soft** (#929292) for disabled text.
- **Star Rating** uses ink, not gold: yellow stars feel cheap in this context.
- **Error** (#c13515) for inline validation text. **Scrim** is black at 50% for modal backdrops.

## Typography

One variable family for everything; no separate display face.

| Token | Size | Weight | Line Height | Letter Spacing | Use |
|---|---|---|---|---|---|
| `{typography.rating-display}` | 64px | 700 | 1.1 | -1px | The one loud number (rating) |
| `{typography.display-xl}` | 28px | 700 | 1.43 | 0 | Page h1 |
| `{typography.display-lg}` | 22px | 500 | 1.18 | -0.44px | Detail-page h1 |
| `{typography.display-md}` | 21px | 700 | 1.43 | 0 | Section heads |
| `{typography.display-sm}` | 20px | 600 | 1.20 | -0.18px | Sub-section titles |
| `{typography.title-md}` | 16px | 600 | 1.25 | 0 | Card and link-block titles |
| `{typography.title-sm}` | 16px | 500 | 1.25 | 0 | Footer column heads |
| `{typography.body-md}` | 16px | 400 | 1.5 | 0 | Running text |
| `{typography.body-sm}` | 14px | 400 | 1.43 | 0 | Card meta, dates |
| `{typography.caption}` | 14px | 500 | 1.29 | 0 | Field labels |
| `{typography.caption-sm}` | 13px | 400 | 1.23 | 0 | Legal line |
| `{typography.badge}` | 11px | 600 | 1.18 | 0 | Floating badges |
| `{typography.button-md}` | 16px | 500 | 1.25 | 0 | Primary CTA labels |
| `{typography.button-sm}` | 14px | 500 | 1.29 | 0 | Pill labels |
| `{typography.nav-link}` | 16px | 600 | 1.25 | 0 | Top nav labels |

If Cereal is unavailable, **Inter** is the closest open-source substitute.

## Layout

- **Spacing:** 4px base (2px micro-step): 2, 4, 8, 12, 16, 24, 32, 48, 64.
- **Sections** get 64px vertical room; card grids sit just 16px apart ("open hero, dense marketplace below").
- **Container:** ~1280px on home and editorial pages, ~1080px on detail pages.
- **Footer:** link columns at desktop, collapsing to one column on mobile, over a legal band.

## Elevation

One shadow tier plus flat. Flat for body, hero, footer and editorial bands; the single shadow for hovered cards, the search bar, and dropdown menus; a 50% black scrim behind modals. Depth comes from photography, white-on-white separation and rounded clipping, not layered shadows.

## Components

- **button-primary:** Rausch fill, white text, 8px radius, 48px tall, weight 500. Press state flips to Rausch Active; disabled is the pale tint.
- **button-secondary:** white fill, ink text, 1px ink outline, 8px radius.
- **button-tertiary-text:** plain ink text, underlined on hover.
- **button-pill-rausch:** pill-shaped Rausch CTA, 14px label.
- **search-bar-pill:** white, fully rounded, hairline border with the shadow tier, ending in the **search-orb** (a Rausch circle with a white magnifier).
- **top-nav:** white, 80px tall, 1px bottom hairline; wordmark left, utilities and the account menu right. Active tab: ink label with a 2px ink rule.
- **property-card:** photo first with 14px clipping, floating white pill badge top-left, then title (16/600), muted meta (14/400).
- **date-picker-day-selected / selected chips:** ink fill, white text, full circle or pill.
- **text-input:** white, 1px outline, 8px radius, 56px tall; label above in muted caption. On focus the border becomes 2px ink: no glow, no ring.
- **footer-light:** white like the page; columns headed in title-sm, links in body-sm ink; a legal band in muted caption-sm beneath.

## Responsive Behavior

| Name | Width | Key Changes |
|---|---|---|
| Mobile | < 744px | Nav collapses; search collapses to a single tappable pill; cards stack 1-up; footer 1 column. |
| Tablet | 744–1128px | Search narrows; cards 2-up. |
| Desktop | 1128–1440px | Full nav and search; cards 4-up. |
| Wide | > 1440px | Content caps at 1440px (listing) / ~1280px (editorial). |

Touch targets: primary CTAs at least 48×48px; the search orb 48px; heart buttons 32px with generous padding. Grids drop columns at each breakpoint rather than reflowing rows.
