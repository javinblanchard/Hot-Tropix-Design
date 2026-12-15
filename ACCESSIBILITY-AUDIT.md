# Accessibility Audit

Reviewed December 15, 2026. Scope: homepage, eight service pages, and the
404 page. The archived `beachy-template` directory is not part of the audit.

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
- Preserved accessible names on text links that use character animations.

## Verification

`tools/audit-accessibility.mjs` uses Playwright with installed Edge and axe-core
4.10.3. It scans all ten pages at 1440px and 390px widths against WCAG A/AA tags
through WCAG 2.2 plus axe best practices, and saves `tools/accessibility-results.json`.
It also checks keyboard activation of skip links, FAQs, mobile menus, gallery
filters and the photo dialog, reduced-motion video behavior, desktop dropdown
visibility, and mocked form error/success responses. No actual form messages
are sent. Desktop and mobile screenshots are generated in the temporary folder.

Final run: all 20 page/viewport scans reported zero detected violations. All
scripted interaction checks passed, with zero uncaught page script errors and
zero missing local resources observed during the run.

## Limits And Follow-Up

Automated checks cannot establish complete WCAG conformance or legal compliance.
Some contrast over images/video and link-context checks require manual judgment;
see the `incomplete` entries in the results. Testing blocked third-party requests
(analytics, Google fonts and the Instagram widget), so embedded third-party content
and its media captions still need a separate review. No human screen-reader session
with NVDA, JAWS or VoiceOver was performed. A follow-up should include those
sessions, browser zoom/reflow checks, and image-description quality review.

The checks exercise the local source. Publishing and checking the production
deployment are separate from these results.
