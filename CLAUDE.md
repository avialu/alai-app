# ALAI: instructions for Claude

A Hebrew web app that teaches people around 60+ to use AI and stay in control of the decision. Live at https://alai.avia-lurie.workers.dev.
Avia owns the project and often works from a phone.

## Read first
- `SPEC.md`: what the product is, screen principles, privacy, limits. When a decision changes, update it in the same PR.
- `README.md`: written for a first-time reader; also local run, deploy, adding a language. Its screenshots are in `docs/screenshots/`: update them when those screens change.

## Where things live
- `public/locales/he.js`: ALL user-facing texts and lessons. Never hard-code Hebrew in the screens.
- `public/js/app.js`: screens. `dom.js`: building blocks. `plan.js`: which lesson comes next. `src/worker.js`: server. `migrations/`: D1 schema.
- `public/app.css`: the look, with all colours at the top. `public/icons/link-preview.png`: the picture chat apps show for a shared link. `public/art/`: drawings made of the icon's blocks. `public/fonts/`: Rubik, served from our own site.
- Plain JS, no build step.
- A new file that `app.js` imports also goes into the `modulepreload` list in `public/index.html` (a test checks).
- `docs/upgrade.md`: log of the UI and code upgrade, with its decisions and open questions.

## Check
- `npm test`
- UI change: run locally (README) and look at it at phone size, in the iPhone and Android looks and in dark mode.

## Deploy
- Cloudflare: Avia's personal account, Worker `alai`, D1 database `alai`.
- Every push to `main` goes live (Workers Builds).
- A push does NOT apply migrations. Schema change: add a new file in `migrations/`, never edit an applied one. The remote migration changes live data: ask Avia first.
- Secret: `ADMIN_KEY`.

## Merge, after Avia approves
- Never use GitHub's merge button or API: it signs the commit with Avia's Gmail address, and the repo is public. Merge with git and push:
  `git switch main && git pull && git merge --no-ff <branch> -m "<PR title> (#<number>)" && npm test && git log origin/main.. --format='%ae %ce' | sort -u && git push`
- The only address that may show up before the push is `170428061+avialu@users.noreply.github.com`. Set it with `git config user.email`.

## Rules
- General rules: avialu/aviai, `shared/rules.md` and `roles/code-writer/role.md`. Always: free plans only, run the checks above before saying something is done, work on a branch with a PR, merge to `main` only when Avia approves, no passwords or keys in code, commits, PRs or logs (they are Cloudflare secrets), and ask Avia before deleting data or Cloudflare resources or making anything public.
- ALAI runs no AI: practice uses prepared answers, and the real thing happens in the learner's own free app. Never connect it to an AI on Avia's account, and never ask learners for a key.
- Privacy: never store or log what users write (the one exception is in `SPEC.md`). Anything new that is collected also goes into `public/privacy.html`.
- Code and keys in English, interface in Hebrew (RTL).
