# ALAI: first version spec

**The AI helps. The decision is mine.** (In the app: "ה-AI עוזר. ההחלטה עליי.")

The app's interface is in Hebrew. All its texts are in `public/locales/he.js`; this document only describes them.

## Goal
People around 60 and over will want to keep using AI on their own, and will understand that it is a tool: accessible and easy, but the person is in control and decides whether to trust the answer.

## Test users
| | Starting point | What needs to happen |
|---|---|---|
| Uses AI a little | Everyday home tasks | Understands what to bring to AI, how far to trust it and how it works |
| New to AI | Still working | Completes a work task alone and wants another one |

## Screen principles
- One main action per screen, short sentences, text 20px and up, buttons 60px high and up.
- A familiar layout: top bar, bottom menu (home, lessons, settings), lists and chat bubbles.
- A warm look built from the ALAI icon: navy, yellow, green and light blue blocks, simple drawings made of the same blocks, and the Rubik font. Dark mode follows the phone.
- Colour has a job: yellow is the recommended lesson, and the three decisions (fits / fix / check) are green, yellow and light blue, each with its own drawing. In a chat, the learner is blue and the AI is grey, because a lesson teaches it.
- Never at the cost of clarity: every icon has a word next to it, and nothing moves except the help button when someone is stuck.
- Screens are checked at 320 and 390 px, in both looks, in dark mode and at the largest text size.
- Two looks: iPhone and Android, which differ in the shape of the buttons and the bottom menu. Chosen by the phone; on a computer we ask. Can be changed in settings.
- "Help" in the top bar on every screen, at regular size. The phone's back button works.
- No sign-up needed to start. No error messages that blame the user. When something fails, the screen says so and offers a next step.

## Flow
1. **Opening**: one sentence, a notice about tracking, a "Let's start" button.
2. **Getting to know you**: masculine/feminine form of address, work, profession, interests, experience with AI, age. One question per screen, can be skipped.
3. **Home**: one recommended lesson based on the answers, and all lessons by topic.
4. **Lesson**: a task from the user's own world with a ready message → a prepared answer, marked as practice → "The decision is mine" (fits / fix / check) → a short question → explanation → the same task in a real AI. "Fix" shows how to ask for the change in the same chat. The learner's own task has no prepared answer, so it goes straight to the real AI.
5. **Real AI**: the learner's own free ChatGPT, Gemini or Claude: choose one, copy the message, come back, and go over the answer with a short checklist. Optional. The screen says that ChatGPT and Gemini can often be tried in the browser without an account.
6. **Finish**: progress in level. After the first lesson a Google sign-in is required to go on (the only sign-in; email codes would need a paid plan). Saved: Google account id, name and email.

## Help at any moment
The user taps what isn't clear and gets a fixed answer, including an explanation of the current screen. After the answer: "That helped" / "Not yet". A question can also be written or spoken and sent to whoever built ALAI. It is saved, and no answer comes back in the app.

## Levels and pace
- **No tests, no scores.** The learner never sees right or wrong, a pass or a fail. Choosing an answer marks it as chosen and shows a short explanation. They always move forward, at their own pace.
- **Core lessons:** level 1 = what AI is, when to trust, what not to write, opening a real AI app. Level 2 = asking well, sources, scams. A level is reached by finishing its core lessons. Level 4 (technical) stays closed and shows as "later".
- **Getting to know ALAI:** a short first lesson on help, back, chat bubbles and read-aloud.
- **Shortcut:** people who likely know the basics (use AI already, age up to 54, or two smooth lessons in a row) are offered a few questions to find where to continue. If every answer shows they know it, earlier lessons are skipped (they stay open). Either way the result screen just says where they continue.
- **Quiet pacing:** each lesson keeps right answers, wrong answers and help requests, for the owner's tracking page only. Two wrong answers or two help requests make "practise this again" the next suggestion, once. A smooth lesson brings up the shortcut.
- **Learning more:** from level 1 Campus IL is shown (beginners, Hebrew); from level 2 also the Anthropic courses (advanced, English), each with its difficulty.

## What the AI is used for
**ALAI does not run an AI.** Learners never use the owner's account, and are never asked for a key. The examples and the prepared answers follow these lines: help with wording, summaries, ideas and planning. Not diagnose, not set a dosage, not give a financial recommendation. In an emergency, refer to 101 (the Israeli ambulance service). Work practice uses sample documents.

## Tracking and privacy
Saved: Google name and email, the getting-to-know-you answers, screens, time on each step, returns, a one-minute stall, the topic of a help request, decisions, completion.
**Not saved**: a task the user wrote in order to copy it. ALAI cannot see what happens in the real AI. The exception: a question for which the user explicitly pressed "Send to whoever built ALAI".
Kept with no automatic deletion. A learner can ask by email to see, correct or delete theirs.
Tracking screen: `/admin.html`, with a password. Each learner is shown by name and email; people who didn't sign in yet are under "עוד לא התחברו". Learners signed in with an address in `OWNER_EMAILS` (the owner's) are always test runs, shown apart under "הבדיקות שלי". (The `tester` column from migration 0002 is no longer used.)

## Technical
Cloudflare Worker + static files + D1. No AI. No build. Code and keys in English, all texts in `public/locales/he.js`. Another language = another file.
Tracking screen password: 10 wrong tries per network per hour, then it waits for the next hour.
Saves: one device can write up to 5,000 database rows a day, and one network up to 30,000, out of the 100,000 a day that the free plan allows. Past that the server refuses until the next day (UTC). Lessons go on, progress stays on the device, and Google sign-in is never limited.
The limits store a keyed code of the network address, not the address. The code changes daily, and counts of earlier days are deleted at the next save from a new network or when the owner signs in.

## Acceptance tests
- Each of the two finishes a first lesson without being helped.
- Afterwards they explain in their own words why an answer should be checked.
- They open a second lesson on their own initiative.
- The tracking shows on which screen they got stuck.

## Out of scope for now
English, level 4 content, uploading files and screenshots, payment.
