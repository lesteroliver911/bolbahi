<img src="docs/brand/bolbahi-mark.svg" width="72" alt="BolBahi logo">

# BolBahi · बोल बही

**Every rupee said out loud, written down right.**

BolBahi is a voice-first record book for the bookkeeper of a women's Self-Help Group (SHG) in India. She speaks the meeting in Hindi (or English). Attendance, savings, instalments, interest, new loans, the cash-box count, the minutes and every member's balance fill themselves. Members can hear their own balance read aloud. Officers and banks see the group marked on the same 100-mark grading sheet a bank loan depends on, and a CSV arranged in LokOS meeting order.

Built for the Scaler × Wispr **India Runs on Voice** hackathon.

## Run it

You need Docker. Then, from this folder:

```bash
docker compose up --build
```

Open **http://localhost:3000**. No `.env` file and no API keys are needed.

Use **Chrome** for live voice. Every other part of the app works in any browser.

## Try it in 2 minutes

1. Open **localhost:3000/meeting?demo=walk** for a sample meeting you step through. No microphone needed. Tap **Next** to fill in each line; the app stays quiet and every button works. (The sample is kept out of the app itself, so the home screen is what a bookkeeper would see.)
   The sample is a full meeting: attendance, money for each member, a question when two members share a name ("सुनीता देवी या सुनीता कुमारी?"), a spoken correction, a new loan, and the cash count (₹50 short). It ends on the summary with every balance updated.
2. Open **localhost:3000/meeting?demo=walk-assistant** for the same idea in assistant mode. This time the app listens to the whole room: members chat about tea and the rain, the bookkeeper calls out the money, and the app writes only the entries, leaves out the chatter, asks when a name is unclear, and speaks up when the room moves on while Pooja's instalment is ₹50 short. Same books at the end.
3. Tap **En** in the header (next to **अ** for Hindi) to see and hear everything in English.
4. On the home screen, tap **Start meeting**, then the mic, and say for example (or tap **Let it listen** to have it hear the whole room). The keypad button next to the mic fills in the same entries by tap:
   - `गीता देवी नहीं आईं` or `Geeta Devi did not come` (attendance)
   - `सुनीता देवी, बचत सौ, किस्त पाँच सौ` or `Sunita Devi, savings 100, instalment 500`
   - `नहीं, पाँच सौ नहीं, साढ़े चार सौ` (correct the last amount)
   - `समूह ने लक्ष्मी को दस हज़ार का लोन दिया, दस महीने के लिए` (new loan)
   - `डिब्बे में दो हज़ार रुपये हैं` (cash count)
5. Or tap **पूरी बैठक सुनने दें / Let it listen to the whole meeting** and just talk: the assistant writes what it should and stays quiet otherwise.
6. If voice is not available, tap **Tap instead**: member, then type, then amount on a big number pad.
7. During a meeting, say **क्या बाकी है?** ("what is left?") or tap the button: the app lists who is still open.
8. Open **Our group's grade** on the home screen for the officer and bank view: eight groups ranked on the grading sheet, then this group line by line.

## What works with no keys

| Part | How it works |
|---|---|
| Understanding what she says | Rule-based parser written for this app: Hindi number words (साढ़े पाँच सौ, ढाई हज़ार), names with spelling variants, corrections, loans, cash count, attendance. Hindi, romanised Hindi and English |
| Listening | Chrome's built-in speech recognition (`hi-IN`). Needs Chrome and an internet connection |
| Speaking back | The browser's built-in voice |
| No mic, no Chrome | Tap mode and a typing box, so a meeting can always be finished |
| Storage | One JSON file in a Docker volume. A hosted copy can use a Redis store instead (see `.env.example`) |

Two keys are optional and only add to this: `SARVAM_API_KEY` (Indian-language speech service) and `OPENROUTER_API_KEY` (AI suggestions for sentences the rules do not understand; always shown for confirmation, never saved on its own). See `.env.example`. In this prototype both are stubs that report "key not set".

## Honest limits

- Live listening uses Chrome's speech service, so it needs a connection. Offline, on-device Hindi speech with open models is the next step.
- The CSV is arranged in LokOS meeting order to make data entry easier. It is not an official LokOS import file.
- The grade follows one state's grading sheet and is indicative only. The real grading is done by federation or block staff. It is not a credit decision.
- In the block view only the first group is live. The other seven are sample data.

## Code

About 3,400 lines written for this project, in `web/src` and `web/scripts`.

```
docker-compose.yml        one service, port 3000, data volume
web/src/lib/engine/       pure logic: numbers, names, parser, ledger, exports, grading sheet, gap check
web/src/lib/store.ts      JSON file storage
web/src/app/api/          API route handlers
web/src/lib/voice/        speech in and out (browser)
web/src/app/              screens: home, meeting, summary, officer
web/src/data/             demo group, scripted meeting with expected results, parser cases
web/scripts/check.ts      tests: every demo step and parser case (176 checks)
docs/RESEARCH.md          market research with sources, and what it changed
```

Develop without Docker (Node 22):

```bash
cd web
npm ci
npm test            # 176 checks
npm run typecheck
npm run dev         # http://localhost:3000
```
