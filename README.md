# Kadai Kural · கடை குரல்

**A voice-first udhaar (credit) ledger for kirana shopkeepers.**
The shopkeeper just speaks, in Tamil, English, Hindi or a mix, and the app records credit, payments and balances, answers questions out loud, and sends polite WhatsApp reminders.

> "Ramesh annan ku 250 rupaai udhaar, arisi um paruppum"
> → "ரமேஷ் அண்ணன், 250 ரூபாய் உதார் குறிச்சாச்சு. மொத்தம் 640 ரூபாய் பாக்கி."

**Live demo:** https://kural-rose.vercel.app (open in Chrome, allow the mic) · **Video:** https://youtu.be/ILrHcXgshvk

Built for *Build for Bharat*, Round 2, by team **Infinity Loopers**. Theme: **Livelihoods and small business**.

---

## Run it (no secret keys, no backend)

### Option 1: Docker (one command)
```bash
docker compose up --build
```
Open **http://localhost:8080** (port set in `docker-compose.yml`) in **Google Chrome** and allow the microphone.

### Option 2: Node
```bash
npm install
npm run dev        # http://localhost:5173
npm test           # 19 end-to-end conversation tests, no browser needed
```

**Environment variables:** none (see `.env.example`). The app starts without a `.env` file. Speech recognition and speech output use the browser's built-in Web Speech API, and data stays on the device in `localStorage`.

**Browser:** Google Chrome on Android or desktop (Edge works too). Safari and Firefox don't support the Web Speech recognition API, so on those browsers the app shows a typing box instead. Chrome's speech recognition needs an internet connection. The microphone only works on `https://` or `localhost`.

---

## Try these voice commands

Tap the big mic once, speak, and wait for the reply. When the app asks a question, the mic re-opens by itself.

| What you say | What happens |
|---|---|
| **Ramesh annan ku 250 rupaai udhaar, arisi um paruppum** | Reads back "250 ரூபாய் உதார். சரியா?" → say **aama** → saved, "மொத்தம் 640 ரூபாய் பாக்கி" |
| **Ramesh 300 kuduthaar** | Two Rameshes exist, so it asks "ரமேஷ் அண்ணன் ஆ, ரமேஷ் குமார் ஆ?" → say **annan** → confirm → "இப்போ 340 ரூபாய் பாக்கி" |
| **Yaar yaar ku 1000 ku mela baaki irukku?** | Speaks and shows everyone owing more than ₹1,000 |
| **Lakshmi akka evvalavu baaki?** | Speaks Lakshmi akka's balance |
| **Innaikku summary** | Today's credit and collection, top 3 pending, then "ரிமைண்டர் அனுப்பலாமா?" → **aama** → WhatsApp buttons with a polite Tamil message for each customer |
| **Adhu thappu, cancel pannu** | "கடைசி என்ட்ரி … கேன்சல் பண்ணட்டுமா?" → **aama** → removed |
| **Selvi akka ku 150 udhaar** | Unknown name, so it asks "புது கஸ்டமரா? Selvi Akka னு சேவ் பண்ணட்டுமா?" → **aama** |
| **Fathima ku 6000 udhaar** | Over ₹5,000, so it needs an explicit **aama** before saving |
| *(during a confirmation)* **illa, 350** | Corrects the amount and asks again |
| **Lakshmi akka ku irunooru ainbadhu** | Tamil number words work: 250 |
| **Murugan anna two fifty credit** | English numbers, Indian style: 250 |
| **रमेश कुमार को 250 रुपये उधार** | Hindi, so the reply is in Hindi |

Demo customers already loaded: Ramesh Annan (₹390), Ramesh Kumar (₹150), Lakshmi Akka (₹1,250), Murugan Anna (₹980), Fathima (₹1,500). **⚙ debug → Reset demo data** restores them.

---

## How it handles real shop conditions

| Problem | What Kadai Kural does |
|---|---|
| Hands busy, eyes on the customer | Tap once and speak (no hold). The mic re-opens automatically for follow-up questions. Yes/No and name buttons are also on screen. |
| Code-mixed speech | Tamil script, Tanglish, English and Hindi are all transliterated to one phonetic form, so "ரமேஷ்", "Ramesh" and "रमेश" match. Items are normalised too: arisi/rice/chawal → rice. |
| Accents, misheard names | Fuzzy matching (edit distance on phonetic keys): "Latchmi" → Lakshmi, "Muruga" → Murugan. Two close matches → asks which one. |
| Wrong amount = lost trust | Every entry is read back before saving. Over ₹5,000 always needs an explicit "aama". "illa, 350" corrects it. Voice undo is available. |
| Noise, silence | No speech for 6 seconds or low confidence → "சரியா கேக்கல, திரும்ப சொல்லுங்க" with the mic kept open. After 3 failures a big number pad and customer buttons appear. |
| Mic blocked or unsupported browser | A large Tamil + English message explains how to fix it, with a typing box as a fallback. |
| Reply language | Replies in the language the shopkeeper used most. Tamil replies are written in Tamil script so the Tamil voice pronounces them properly, with an English subtitle on screen. |

**Quick mode** (⚙ debug) skips the read-back for amounts up to ₹5,000, for shopkeepers who want maximum speed during the rush.

---

## Architecture

```
Mic ─► Web Speech API (ta-IN / en-IN / hi-IN) ─► transcript
                                                    │
                      src/logic/  (pure JS, unit-tested in Node)
                      ├─ text.js      Tamil/Devanagari → Latin, phonetic keys
                      ├─ numbers.js   "irunooru ainbadhu", "two fifty", "पांच सौ"
                      ├─ parser.js    intent, amount, name, items
                      ├─ matcher.js   fuzzy customer match + disambiguation
                      ├─ engine.js    conversation state machine (confirm, undo, new customer…)
                      ├─ replies.js   Tamil / English / Hindi replies + reminder text
                      └─ store.js     ledger in localStorage
                                                    │
Speaker ◄─ speechSynthesis ◄─ reply ◄───────────────┘     WhatsApp ◄─ wa.me link
```

The React UI (`src/App.jsx`) only handles the mic, speaker and screen. Every decision is made in `src/logic/engine.js`, so the whole voice flow is tested in `tests/engine.test.js` without a browser.

**Stack:** React 18 + Vite, Web Speech API, localStorage, nginx (Docker). No server, database or API keys.

## Deploying a live link
- **GitHub Pages:** push to `main`, then go to *Settings → Pages → Source: GitHub Actions*. The included workflow tests, builds and publishes.
- **Vercel / Netlify:** import the repo with build command `npm run build` and output folder `dist`.

## Known limits (prototype)
- Data lives on one phone (localStorage). Cloud backup and multi-device sync come later.
- Chrome's free recogniser needs internet. An on-device model is on the roadmap.
- WhatsApp reminders open a pre-filled chat, and the shopkeeper presses send. Nothing is sent automatically.
- Demo phone numbers are placeholders.

## License
MIT
