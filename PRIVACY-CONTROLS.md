# Website privacy controls

The shared `/assets/js/privacy-consent.js` uses basic Google Consent Mode v2. No Google Ads tag, phone conversion script, or measurement requests load before an affirmative choice. Rejection, an expired or unreadable preference, and Global Privacy Control keep measurement off. Advertising personalization and analytics storage remain denied after acceptance.

Every main website page, the privacy policy, the accessibility page, and the 404 page have policy links and a privacy settings button. The old beachy template HTML pages were removed, and `_config.yml` excludes the remaining template assets from GitHub Pages output.

Oxanium and Sarabun are served from `/assets/fonts/google/` through `/assets/css/fonts.css`, with their SIL Open Font License notices included. The compiled stylesheets and Sass source use this local font stylesheet. `tools/vendor-fonts.mjs` can refresh the files explicitly; it is not run by the website. `SOURCES.json` records the original download URLs and file hashes.

The browser preference `ht-ad-consent` lasts 180 days. Withdrawing consent reloads the page, clears accessible first-party Google advertising cookies, and restores the business number. Storage events propagate withdrawal to other tabs. Previously transmitted information and cookies on Google's domains cannot be deleted by this website. If browser storage fails, the choice only lasts for the current page.

Conversion and interaction events are discarded while measurement is off; they are not replayed on later acceptance. Contact forms still work without advertising permission. Existing Google Ads account settings, including retention and any account-managed destinations or enhanced conversion settings, cannot be inspected or changed through these website files. The policy describes the website integration; business inquiry retention and provider practices should be kept accurate as those practices change.

Run `node tools/test-privacy-consent.mjs` in the supplied Windows runtime. Tests use headless Edge and mock external Google and Formspree requests, so they do not send real conversions or inquiries. They check the consent boundary, form behavior, saved choices, withdrawal across tabs, GPC, expiration, storage failure, keyboard focus, and mobile dialog size. Actual Google Ads account reporting requires a separate deployment check.

Increment the consent script's `version` if advertising purposes or recipients materially change, update `privacy.html`, and run the tests before deployment. The changes in this workspace do not publish the site.
