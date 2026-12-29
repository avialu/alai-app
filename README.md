# ALAI

A web app that helps people around 60 and over take their first steps with AI, and stay the ones who decide. Short lessons use everyday tasks, such as a letter to the city or a dinner from what is in the fridge, and every answer ends with the same question: does it fit, does it need fixing, or should it be checked first? People practise with prepared answers, then do the same task in their own free ChatGPT, Gemini or Claude.

**Try it: https://alai.avia-lurie.workers.dev** (the interface is in Hebrew)

Built with plain JavaScript, with no framework, no build step and no runtime dependencies. It runs on a Cloudflare Worker with a D1 database.

| Home | A practice answer, and your decision | When to trust an answer | Lessons, Android look in dark mode |
|---|---|---|---|
| ![Home screen with one recommended lesson](docs/screenshots/home.png) | ![A sample recipe, followed by three choices](docs/screenshots/decision.png) | ![A confident wrong answer, and the explanation](docs/screenshots/trust.png) | ![List of lessons in dark mode](docs/screenshots/lessons-dark.png) |

## How it works

1. A few questions, all optional, about work, interests and experience with AI. They choose the examples.
2. The home screen recommends one lesson. The learner sees how a request is written, reads a prepared answer and decides what to do with it.
3. A short explanation follows. There are no scores, and nobody is told that they failed.
4. The same task is then done for real in ChatGPT, Gemini or Claude, with step-by-step help and a short checklist for the answer that came back.

After the first lesson, a Google sign-in is needed to go on, so that progress follows the person between phone and computer.

## What made it interesting to build

- **Teaching AI without running one.** An early version called an AI model on the server. Now the app practises with prepared answers and hands over to the learner's own free app, so it needs no key, has no AI bill, and people finish with a tool they can keep using.
- **Help that knows where you are.** The help button on every screen explains that screen, in fixed and tested words.
- **Designed for the reader.** Large text and buttons, one main action per screen, read-aloud, voice input, and a warm look built from the blocks of the app's icon, in light and dark.
- **Privacy.** A task people write in order to copy it never leaves their device. The app records which screens they visited and where they got stuck. The one exception is a question they choose to send to the developer.
- **Hebrew grammar.** Texts address each person in the right gender, from a single text file.

## Run it

```
npm install
npm test
cd test
npx wrangler d1 migrations apply alai --local -c wrangler.test.jsonc
npx wrangler dev -c wrangler.test.jsonc
```

This runs locally and needs no Cloudflare account. The tracking screen is at `/admin.html`, and its local password is `test-key`.

## Find your way around

- `public/js/app.js`: the screens
- `public/js/plan.js`: which lesson comes next
- `public/locales/he.js`: all texts and lessons. Wording is changed only here
- `src/worker.js`: the server, which saves progress and the tracking data
- `public/admin.html`: the tracking screen, which shows where learners got stuck
- `migrations/`: the database schema
- [SPEC.md](SPEC.md): what the product is, its screen principles, privacy and limits

To add a language, copy `public/locales/he.js` to `en.js`, translate the values, register it in `public/js/i18n.js`, and set `state.lang`.

## Deploy

Every push to `main` is tested and deployed by Cloudflare Workers Builds. To run your own copy, create a D1 database and put its id in `wrangler.jsonc`, along with your own `OWNER_EMAILS` and `GOOGLE_CLIENT_ID`.

- `ADMIN_KEY` is a secret on the Worker, the password for `/admin.html`. Set it with `npx wrangler secret put ADMIN_KEY`.
- A push does not apply new files in `migrations/`. Run `npx wrangler d1 migrations apply alai --remote`.
- `GOOGLE_CLIENT_ID` is the OAuth client ID for the site's address. Without it, no sign-in is asked for.

## License

[MIT](LICENSE). The Rubik font in `public/fonts/` is under the [SIL Open Font License](public/fonts/OFL.txt).

This is an independent project. It is not affiliated with OpenAI, Google or Anthropic. ChatGPT, Gemini and Claude are trademarks of their owners.
