# Accessibility Audit

## December 18, 2026 follow-up

Reviewed the 13 currently published HTML pages, including the privacy policy and
terms added since the original audit. Added repeatable checks in
`tools/audit-accessibility-current.mjs` and
`tools/test-accessibility-interactions.mjs`; detailed scanner results are in
`tools/accessibility-current-results.json`.

Corrected low-contrast code text in the privacy policy; service actions clipped
by their hover-only positioning; and a contact email that overflowed with
increased text spacing. Service actions now stay in normal document flow with
descriptive accessible names. Updated generic photo descriptions using visual
inspection, including the dynamically generated service galleries. Instagram
post links retain their visible project descriptions instead of receiving the
same generic profile label.

Kept keyboard focus inside the privacy dialog and restored it on dismissal.
The mobile navigation now identifies itself as a modal dialog while open and
isolates all background branches, including the newer legal navigation. Menu
and submenu buttons identify the content they control. Same-page navigation
closes the menu and moves focus to its destination. Keyboard focus keeps the
sticky header visible, and navigation scrolling accounts for header overlap.
Reduced-motion preferences also disable jQuery slide animations.

Contact submissions expose a busy state, announce pending work outside that
busy region, disable duplicate submissions, and restore the form after success
or failure. Tests intercept all submissions; no real inquiries were sent.

Removed the two images requested during this review: the Tint Shoppe PPF
package chart (`ppf-2`) and green PPF coverage illustration (`ppf-5`). Removed
their six original/responsive files and all page and script references.

Final local verification: 34 axe scans at desktop/mobile sizes, including open
consent, gallery, FAQ, and mobile-navigation states, reported zero detected
violations. All 26 checks at 320 CSS pixels, with and without increased text
spacing, reported no detected text clipping or horizontal page overflow. Nine
keyboard/form interaction scenarios and all ten privacy regression scenarios
passed, with no uncaught script errors or missing local resources in the scan.

These results do not establish full WCAG conformance or legal compliance.
Scanner items marked incomplete (particularly contrast over images and visual
overlap) still require judgment; they are not automatically passes. Human NVDA,
JAWS, or VoiceOver testing and browser/assistive-technology coverage beyond
headless Edge remain outstanding. Narrow-width and spacing checks are not a
substitute for testing every browser zoom setting. Offsite Instagram video
accessibility remains outside this website's control.

The earlier review below is retained as history.

Reviewed December 15, 2026. Scope: homepage, eight service pages, the 404 page,
and the new accessibility-assistance page. The archived `beachy-template`
directory is not part of the audit.

## Corrections

- Added a main landmark and working skip-to-content link on each public page.
- Replaced placeholder logo descriptions and redundant decorative image names.
- Hid duplicate decorative headings from assistive technology.
- Made desktop service dropdowns available when keyboard focus enters them.
- Added Escape handling, focus containment, and background isolation to the
  mobile menu, with state cleanup when changing viewport sizes.
- Replaced mouse-only FAQ interactions with native buttons and announced
  expanded states; collapsed answers are hidden from assistive technology.
- Corrected service-page heading levels in the rendered document.
- Changed gallery filters to toggle buttons with announced selected states.
- Replaced the homepage photo viewer with a native modal dialog, named controls,
  photo descriptions, arrow-key navigation, Escape dismissal, and focus return.
  The viewer navigates only photos visible under the current filter/limit.
- Added a pause/play control for background video and stopped automatic playback
  when reduced motion is requested; reduced decorative animation as well.
- Added form autocomplete, required-field instructions, and live status/error
  announcements. Preserved native field validation.
- Improved keyboard focus visibility, placeholder text and gallery badge contrast.
- Removed per-character link animations so accessible names and text remain intact.

## Verification

`tools/audit-accessibility.mjs` uses Playwright with installed Edge and axe-core
4.10.3. It scans all eleven pages at 1440px and 390px widths against WCAG A/AA tags
through WCAG 2.2 plus axe best practices, and saves `tools/accessibility-results.json`.
It also checks keyboard activation of skip links, FAQs, mobile menus, gallery
filters and the photo dialog, reduced-motion video behavior, desktop dropdown
visibility, and mocked form error/success responses. No actual form messages
are sent. Desktop and mobile screenshots are generated in the temporary folder.

Final regression run: all 22 page/viewport scans reported zero detected violations. All
scripted interaction checks passed, with zero uncaught page script errors and
zero missing local resources observed during the run.

## Contrast And Embed Follow-Up

The initial automated run blocked external requests. The follow-up enabled real
Google fonts and the existing Behold/Instagram widget while blocking submissions
and analytics. DevTools DOM and accessibility-tree inspection confirmed a closed
shadow root. Post links were named "video, post 1 of 6" and similar. Hover-preview
videos looped, were removed from the tab order, and exposed no native playback
controls or caption tracks. Feed settings had autoplay disabled but hover previews
enabled. The ordinary page-level axe scan could not inspect the closed root.

Replaced that widget with five locally hosted still previews and descriptive
links to the same six Instagram posts. One source thumbnail was entirely black,
so that post has a text link. These are curated static previews: future Instagram
posts do not appear automatically. No Instagram script, player, or media CDN is
now needed to use this section. Core services and contact information are also
available as native text elsewhere on the site. Offsite Instagram playback and
caption quality remain outside this site's technical test.

`tools/review-accessibility.mjs` records the detailed follow-up in
`tools/accessibility-review-results.json`. It samples rendered element screenshots
with foreground text temporarily made transparent and checks background pixels
within text bounds against WCAG contrast thresholds. All 31 measured text regions
on the homepage and representative PPF page passed: at least 4.5:1 for normal
text or 3:1 for qualifying large text. They include gradient panels, photo-backed
service headings, breadcrumbs, the FAQ phone number, and address.

The FAQ phone number initially measured 2.61:1; its dark backing raised it to
17.76:1 in the sampled view. Hero/service media now has an 80% black scrim,
limiting even a white source pixel to approximately #333333. Gallery captions
have solid dark backings. Removed decorative heading text that interfered with
reading and narrow-screen layout. The 404 copy has a solid dark background and
its heading has a solid fill.

At 320 CSS pixels the homepage body and document widths were both 320px, with
no visible text ranges outside the viewport. This is a narrow-viewport test,
not a full browser-zoom or text-spacing assessment.

Formspree backs a native HTML form, not an iframe; responses were intercepted
for tests and no messages were sent. Map destinations are outbound links, not
embeds. Unused YouTube popup placeholders have about:blank sources and no active
triggers. Google fonts supply typography; Google Ads is nonvisual and was blocked
during measurements. Neither was treated as an interactive embed.

Added /accessibility.html, linked from site footers, with existing phone/form
contact routes and an accurate statement of the review's limits.

## Limits And Follow-Up

Automated checks cannot establish complete WCAG conformance or legal compliance.
Scanners still mark some backgrounds, heading context, and standalone call buttons
as needing judgment; those markers alone prove neither failure nor conformance.
The measurements cover representative rendered views and shared styles, not every
media frame, interactive state, browser, or operating system. No human NVDA,
JAWS, or VoiceOver session was performed. Commission that review plus browser
zoom/text-spacing and image-description quality testing. Caption spoken social
videos, check future content/plugins, and retain the remediation history.
The help page and audit records do not provide legal immunity.

The checks exercise the local source. Publishing and checking the production
deployment are separate from these results.
