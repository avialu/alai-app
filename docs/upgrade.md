# Upgrade: UI, phone experience and code quality

Goal: improve the look, the phone experience and the code, without changing what ALAI does. This file is the log: what was found, what was decided and what is still open.

## 1. Audit

Method: every screen in a real browser (Chromium) in the iPhone and Android looks, light and dark, at 320, 390 and 1440 px and at the largest text size, with axe-core (WCAG 2.2 AA); a load measurement on a slow connection; failure tests (Google blocked, no network, broken input); and a full read of the code. Line numbers refer to the code before the upgrade.

### High
| Where | Finding |
|---|---|
| `src/worker.js:98` | A saved state over 12,000 characters was cut in the middle, which leaves broken JSON. That learner could then never sign in again, and the whole tracking page failed for everyone. |
| `public/js/app.js:451` | When Google's sign-in script does not load (blocked, weak connection), the sign-in screens showed no button and no message. Sign-in is required after the first lesson, so the learner was stuck. |
| `public/admin.html:17` | In dark mode, the rows that mark where a learner got stuck were white text on pale yellow, unreadable. |

### Medium
| Where | Finding |
|---|---|
| `public/app.css:5` | The basic text size was 19px. `SPEC.md` promises 20px and up. |
| `public/app.css:3` | Secondary buttons in the light iPhone look had a contrast of 4.41. The minimum is 4.5. |
| `public/js/app.js:289`, `:131` | After choosing an answer, or a help topic, the pressed button was disabled or hidden and the keyboard and screen reader lost their place. |
| `public/js/app.js:255` | Changing a setting redrew the screen and jumped to the top, away from what was pressed. It also counted as a new screen visit in the tracking. |
| `public/js/app.js:192` | "Enter" / "Go" on the phone keyboard did nothing in the profession question. |
| `public/js/admin.js:69` | With no connection, the tracking page stayed as it was, with no message. |
| `public/app.css:69` | On a small phone with large text, the names of the levels ran outside their box. |
| `src/worker.js:19` | The size limit trusted the size the sender declared, so it could be bypassed. |

### Low
| Where | Finding |
|---|---|
| `public/js/app.js:304`, `:319`, `:323`, `:346` | Lesson screens with no main heading, and one fixed page title for every screen. |
| `public/js/app.js:280` | An address of a step that a lesson does not have opened an empty screen. |
| `public/js/app.js:178` | The sign-in screen flashed an error until the settings arrived from the server. |
| `src/google.js:19` | A token with no expiry was accepted. Google always sends one, so this is only a safety net. |
| `public/index.html` | Scripts were found in three waves, one after the other. |
| `public/js/app.js:42`, `:46`, `public/app.css:53`, `:65`, `public/locales/he.js` | Leftovers from when the server ran an AI: unused code, styles and six texts. |
| `public/js/app.js:213` | The rules that choose the next lesson had no tests, because they sat inside the screens file. |

### Already good
No known vulnerabilities in the dependencies, SQL always with parameters, no text from people inserted as HTML, keyboard focus is visible, reduced motion is respected, no sideways scrolling, and home-screen installation is complete. First screen on a slow connection: about 1.1 seconds (good is up to 2.5), with no layout shifts.

### Top five by value for risk
1. Sign-in failure gets a message and a "try again" button.
2. Broken saved state can no longer be created, and can no longer take the tracking page down.
3. Text size and contrast as the spec promises.
4. The keyboard and screen reader keep their place.
5. Settings stay in place when changed.

## 2. Plan

Small slices, each tested and pushed on its own:

1. **Server and tracking page:** saved state is never cut, broken rows are tolerated, real size limit, readable dark mode, message when there is no connection.
2. **Accessibility and states:** loading and failure of the Google sign-in, focus, headings and page titles, "Enter" on the phone keyboard, settings that stay in place, wrong addresses.
3. **Look and phone layout:** text size, contrast, levels on small phones, the decision as the visual signature.
4. **Code and load time:** lesson-choosing rules and DOM helpers in their own files, tests, removal of leftovers, one wave of scripts.

## 3. Decisions

- **One branch and one PR, a commit per slice.** The script asked for a PR per slice; Avia asked to push everything to one branch without stopping.
- **The plain phone-app look stays.** `SPEC.md` asks for a regular, familiar look, so there is no new font or layout. The one bold element is the moment the product is about: the three decisions, in the green, yellow and blue of the ALAI icon.
- **No new dependency.** The browser checks ran from outside the repo. The app stays with no build step and no runtime packages.
- **Lesson rules and DOM helpers left `app.js`.** `plan.js` chooses the next lesson and is tested; `dom.js` holds the building blocks. The screens stay together in `app.js`.
- **Leftover texts and styles from the AI-server days were removed.** The old event names stay in `admin.js`, because old events in the database still use them.

### Speed log
Slow phone connection (150 ms, 1.6 Mbit/s) and a processor four times slower, in the local server.

| Idea | Before → after | Verdict |
|---|---|---|
| Ask for all scripts at once (`modulepreload`) | first screen 1,070 → 790 ms; repeat visit 910 → 660 ms | kept |

## 4. Verification

- 25 automated tests pass (13 before), including the whole server against a real SQLite database with the real migrations.
- Every lesson walked from start to finish by clicking, in both forms of address and through each of the three decisions: 82 runs, no errors.
- Every screen at 320, 390 and 1440 px and at the largest text size, in both looks, light and dark, plus the help sheet, the privacy page and the tracking page. No sideways scrolling and no contrast failures. axe-core reports one item, and it is a false alarm: a row that is partly under the bottom menu until the page is scrolled.
- Getting to know you completed with the keyboard only.
- Google sign-in tested with a stand-in for Google: success, refusal, and a blocked script.
- **Not tested:** a real Google sign-in, a real iPhone or Android phone, and a real screen reader. None of them is available where this work was done.

## 5. Review

Read again for correctness, readability, structure, security and speed. Fixed on the way: the "try again" button stayed on screen after a successful sign-in, a server that never answers left the sign-in screen on "loading", and tables on the tracking page were wider than a 320px screen. Breaking the new rules on purpose makes the tests fail, as it should.

Left as is, on purpose:
- **A stricter Content-Security-Policy.** A mistake there would block the Google sign-in for everyone, and that cannot be tested without the real one. No text from people is inserted as HTML, so the gain is small.
- **A limit on how often a device can save.** Anyone can write rows to the database through the public address. The worst case is using up the free daily quota. A limit is a change in behaviour that needs a decision.
- **Browser tests inside the repo.** They would need a large dependency, and every deploy would wait for it.

## 6. Answers from Avia

- **Merge:** approved. Still to do: one real Google sign-in on a phone.
- **How long to keep learners' information:** it stays, with no automatic deletion. Anyone can still ask by email to have theirs deleted, as the privacy page says.

- **Limit on saves:** approved and added, per device and per network, because a device id is easy to make up. It does not stop someone from using up the free daily number of requests to the server, which no code here can prevent.
- **Address on commits:** the merge through GitHub used Avia's Gmail address. History stays as it is, and `CLAUDE.md` now says how to merge.

## 7. A warmer look

After the upgrade Avia found the plain phone-app look not nice enough, compared three directions in pictures (warm blocks, calm green, and one for a 20-year-old) and chose the warm one. It replaces the decision in section 3 to keep the plain look.

- **Same screens, order and texts.** Only the look changed, so nobody has to learn the app again.
- **Colours and drawings come from the icon.** The drawings are three small SVG files made of its blocks. They are decoration, so a screen reader skips them.
- **Rubik is served from our own site** (two files, 45 KB), not from Google, so no one else learns who visits.
- **Chat colours stay blue and grey**, because the first lesson teaches that blue is the learner and grey is the AI.
- **The levels became a staircase** of blocks. On small phones and in large text they are still a list.
- **Checked:** every screen in both looks, light and dark, at 320, 390 and 1440 px and at the largest text size, plus all lessons from start to finish. No contrast failures and no sideways scrolling. Not checked: a real phone.
