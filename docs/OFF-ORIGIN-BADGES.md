# The five badges on the landing page load from img.shields.io

Found by `node gate-kit.js links` on 2026-12-21. Recorded rather than fixed, because the fix is a
decision only the owner can make.

`docs/index.html` loads five images from `img.shields.io`:

| Badge | What it claims | Who owns the number |
|---|---|---|
| `github/license/...` | the licence | this repository |
| `badge/release-none` | that there is no release yet | this repository |
| `github/stars/...` | a star count | GitHub |
| `github/last-commit/...` | a commit date | GitHub |
| `github/issues/...` | an open-issue count | GitHub |

**Why this is a finding and not a nit.** A page that describes itself by asking an image service is
making a network request on the first screen of a project whose siblings are all offline-first. A
badge that fails to load leaves a gap rather than an error, so the failure is silent — which is the
worse half of it.

**Why it is not fixed here.** `drsamonline/badge-kit` draws badges locally, and two of these five are
claims this repository owns: the licence and "no release yet". The other three are counts GitHub
owns, and a local badge for those would freeze a number on the day it was drawn — exactly the false
claim badge-kit exists to prevent. The decision:

1. **Drop the three GitHub counters.** The page states nothing it cannot check; the repository page
   already shows stars, last commit and issues.
2. **Keep them, off the page.** A README badge is not fetched until someone reads the README.
3. **Keep them and accept the exception**, declared in `GATE.json`'s `ignore` list so the check
   records the decision instead of failing on it.

Until one is chosen, `links` stays red on this repository. **A blocked red beats a false green.**


## Decided, 2026-12-29 — moved to the README

The five images are gone from `docs/index.html`. The page is the offline-first artifact and it was
fetching its own badges from the network; the README, viewed on GitHub, is where a shields.io badge
belongs, and the counters are stated there in words. `links` now checks 4 references and reports none
missing.

The numbers were never this repository's to keep fresh — stars, issues, last commit and the licence are
GitHub's own figures, and a badge that cannot load (it had `onerror="this.style.display='none'"`) was
showing nothing to a reader who was offline anyway.
