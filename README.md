# Kinotingla — local movie dictation trainer

A fully static Vite + React + TypeScript app for IELTS listening practice, with an Uzbek interface. The app processes media locally with no account, backend, paid API, or media upload. The browser downloads public model and decoder assets as needed.

## Run locally

Use Node.js **22.12 or newer** (Node 24 recommended).

```powershell
cd "D:\Coding projects\script kino"
npm ci
npm run dev
```

Open the URL Vite prints (normally `http://localhost:5173`). Drop an MP4, MKV, WebM, MOV, MP3, M4A, WAV, or OGG file, or paste a direct HTTPS media URL. `localhost` and HTTPS provide the secure context required for SHA-256 fingerprinting.

```powershell
npm run build
npm run preview
```

The production app is only `dist/`. It does not need a running Node server.

## Birinchi deploy — 5 qadam

1. Cloudflare boshqaruv paneliga kiring va **Workers & Pages** bo‘limini oching.
2. **Create** → **Pages** → **Connect to Git** ni tanlang. GitHub so‘rasa, repozitoriyga kirishga ruxsat bering.
3. `sabdur4hmonov/script-kino-eng-` repozitoriysini tanlang, **Begin setup** tugmasini bosing va **Production branch** maydonida `main` ni belgilang.
4. **Build command** maydoniga `npm run build`, **Build output directory** maydoniga `dist` yozing. **Root directory** maydonini bo‘sh qoldiring. Node versiyasi repodagi `.node-version` faylidan (24) olinadi, `.npmrc` esa build paytida keraksiz CUDA yuklashni o‘chiradi — qo‘shimcha o‘zgaruvchi shart emas. Agar loyiha nomi `kinotingla` bo‘lmasa (nom band bo‘lsa), `SITE_URL` qiymatini haqiqiy manzilga qo‘ying, masalan `https://kinotingla-uz.pages.dev` — Telegram preview rasmi shu manzildan olinadi.
5. **Save and Deploy** tugmasini bosing. Joylash tugagach, Cloudflare bergan bepul `*.pages.dev` manzilini oching. Keyingi safar `main` tarmog‘iga yuborilgan o‘zgarishlar avtomatik joylanadi.

Keyingi o‘zgarishlarni GitHub’ga yuborishdan oldin terminalda `npm run predeploy` buyrug‘ini ishga tushiring. U avval loyiha buildini yaratadi, so‘ng unit testlarni bajaradi. Yangi kompyuterda birinchi marta oldin `npm run test:fixtures` ni bajaring (ffmpeg kerak), aks holda test fayllari yo‘qligi haqida xabar chiqadi.

[Cloudflare Pages’ning Git orqali joylash bo‘yicha rasmiy qo‘llanmasi](https://developers.cloudflare.com/pages/get-started/git-integration/)

### Web Analytics (optional)

1. In the Cloudflare dashboard, open **Analytics & Logs** → **Web Analytics** → **Add site**, then enter your Pages hostname.
2. Choose manual setup and copy the beacon token into `CF_ANALYTICS_TOKEN` in `src/config.ts`. Use manual setup alone so Pages does not also inject a beacon.
3. Rebuild and redeploy. The cookieless beacon uses page and performance metrics in production only. An empty token disables it. The beacon runs in a fixed, blank same-origin frame with no referrer. Its DOM contains no media, captions, file names, inputs, or results. The parent sends only the configured token. This isolates the beacon’s performance observations from the practice page, so Core Web Vitals describe the frame only. Leave Cloudflare Pages automatic injection disabled so the practice document never runs a beacon.

The production smoke test was also run with the actual Cloudflare beacon downloaded on 2026-11-25 (SHA-256 `637381256384554e1cc3309a62fb238a51b83e7f10b2a56d8ba15dbc73ca762e`). With the collector intercepted, the observed pageview and visibility-change POSTs contained the fixed analytics frame location. Neither payload contained the test media URL, file name, or selector markers. Live collector acceptance needs an enabled site token. To repeat the browser test with a locally downloaded vendor script, set `KINOTINGLA_BEACON_FIXTURE` to that file before `npm run test:production`.

### Social preview and home-screen icons

The build uses `SITE_URL`, then `CF_PAGES_URL`, then `https://kinotingla.pages.dev` for absolute social preview links. Set `SITE_URL` to your public HTTPS origin if you deploy under another hostname. To regenerate the images and manifest with Node 24:

```powershell
npx playwright install chromium
npm run generate:social
```

Set `PLAYWRIGHT_CHANNEL=msedge` in your environment to use an installed Edge browser instead. The generator uses the bundled fonts, the SVG favicon, and the Uzbek strings.

### Error reports

Set `FEEDBACK_URL` in `src/config.ts` to your Telegram destination. Feedback and Telegram links are hidden until the placeholder is replaced. The error panel can always copy a short diagnostic. If clipboard access fails, the app offers the same text for manual copying. Unknown error messages and stack text are filtered to keep inputs private. Cloudflare builds use the provided commit SHA, and local builds read it from Git when available.

## Practice

- Pick a local video or audio file. Playback uses `URL.createObjectURL(file)`. Direct links need CORS, byte ranges, and an exposed `Content-Range` header. Platform share pages must be opened separately to obtain a local file.
- Whisper starts automatically. To start sooner, select an embedded English text track or import `.srt`/`.vtt`. When both sources are available, the app shows disagreements and lets you choose.
- Shift the whole subtitle timeline by −0.5, −0.1, +0.1 or +0.5 seconds. A positive offset plays the cue later.
- **Ctrl + Space** replays the current cue with 0.2 seconds of padding. **Enter** checks, then advances. **Shift + Enter** allows a line break. Playback speed can be 0.75× or 1×.
- Answers stay hidden during a replay. Checking aligns words with a longest common subsequence. Matches are green, extra or wrong words are red, and missing words are grey.
- Checking ignores case and punctuation and expands common contractions. For supported pronouns and similar words, **’s** accepts **is** or **has**, and **’d** accepts **had** or **would**. Integers and decimals match their spoken forms, such as **20** and **twenty**, or **3.05** and **three point zero five**. **One hundred and twenty** also matches **120**.
- Listed US and UK spelling families match, including **color/colour**, **organize/organise**, and **neighbor/neighbour** with supported endings.
- A close misspelling can receive half credit and appear under **Imlo**. For ordinary words, the ENABLE list lets the checker score a different valid English word as a substitution, with the typed word marked wrong and the expected word marked missing. Likely names are inferred from capitalization within a sentence. They can receive spelling credit for close variants and are excluded from the missing-word list.
- Differences at low-confidence Whisper words are shown as doubtful and excluded from scoring. If no words remain eligible for scoring, the result is ungraded. Revealing an answer before checking records no score.
- Click an answer or mistaken word to open its actions. **Talaffuz** uses the browser’s `speechSynthesis` with `en-US`. **Tarjima** opens Google Translate in a new tab.
- Edit the current cue, or open the cue list to jump to and edit any cue. Importing a replacement subtitle source starts a new set of attempts for this video; the current sync offset is retained.
- WPM is `(correct typed characters / 5) / active typing minutes`. Matching normalized words are credited with their original typed character lengths, so `20` does not earn the length of `twenty`. An Imlo entry contributes half its typed-character credit. Only input activity contributes time; idle gaps of 2+ seconds, playback, checking, and unfocused time are excluded. Pasted answers count toward accuracy but not WPM. Accuracy divides the matching normalized words, including half credit for spelling, by the larger of the expected and typed word counts after doubtful differences are excluded.
- Android IME events (`229`, `Unidentified`, composition) identify phone input. Physical key events identify physical keyboards. Results have separate phone/physical-keyboard tabs. Touch devices default to phone until physical key events are observed. Detection is a browser heuristic, not hardware attestation.
- `visualViewport` resize/scroll events adjust the page for mobile keyboards and keep the focused answer field visible.

## Practice modes

The studio has a mode switcher. Every mode uses the current file's own sentences and the learner's mistake words; nothing extra is downloaded. Modes are lazy-loaded (`src/modes/`), so the landing bundle is unchanged. The chosen mode is remembered per file.

- **Diktant** — the original listen-and-type flow.
- **Bo‘sh joy** — one to three words are hidden. Past mistakes are chosen first, then small function words; names, numbers and doubtful words are never hidden. A one-letter slip on a longer word counts as half (imlo).
- **Xotiradan** — the sentence is shown for half a second per word (minimum 2 s), then hidden; optionally the clip plays. Checked with the normal dictation checker.
- **Poyga** — type the sentence (or three in a row) against a bot at 20/40/60/80 WPM and a ghost of your personal best. Punctuation is not required; a wrong character blocks progress until it is fixed; paste is disabled. Car or rocket skin.
- **So‘z yomg‘iri** — movie words fall; type them before they reach the line. Three lives, levels speed up, combo multiplier, Esc pauses, the game pauses when the tab is hidden. "Eshitib yozish" hides the word and speaks it (only with a local English voice, or after the learner allows an online voice).
- **Shadowing** — listen, record yourself with the microphone, then play the original and your take back to back. Recordings stay in memory only; `Permissions-Policy` allows the microphone for this site only.
- **Klaviatura ustozi** — optional on-screen keyboard with finger colours; it highlights the next key only where that does not reveal a hidden answer (race, word rain). Hidden on touch devices.
- **Natijani ulashish** — a 1080×1920 PNG result card (mode and scores only — never the movie name, frames or subtitles) shared with the Web Share API or downloaded.

Game rounds are saved with a `mode` tag. The dictation statistics panel only counts dictation attempts, so WPM and accuracy stay comparable.

## Progress, speed test and sharing

- **Natijalarim** (header, landing and studio): words typed today, today's WPM and accuracy, minutes practised, a daily goal ring (50/100/200/500 words), a day streak, a 14-day chart (words per day + WPM line), records and 12 achievements. Every finished round in every mode adds to it. A new achievement shows a short toast.
- **Tezlik testi**: a Monkeytype-style 15/30/60-second test with frequent English words or the current movie's words. WPM = correct words' characters (plus spaces) / 5 per minute; raw WPM and keystroke accuracy are shown too. Paste is blocked.
- **Ulashish**: today's result, a race, a word-rain game or a speed test can be shared as a 1080×1920 PNG story card (Web Share API on phones, download elsewhere). Cards contain only scores and the site address — never the movie name, frames or subtitles.
- Storage: one small `localStorage` record (`kt-progress-v1`, about 1 KB per month, 13 months kept). Nothing is uploaded. Private windows or blocked storage simply don't remember progress.

## Capacity (thousands of users)

The site is static. Cloudflare Pages serves the files from its CDN without per-request limits on static assets, and every lesson — playback, transcription, checking, games, progress — runs in the visitor's own browser. 1,000 or 100,000 visitors cost the same: nothing on our side.

External downloads to keep an eye on:

- Whisper models come from Hugging Face the first time a visitor uses automatic subtitles (Tiny ≈ 40 MB, Base ≈ 80 MB, Small ≈ 250 MB), then from the browser cache. If heavy traffic ever hits Hugging Face rate limits, host the pinned model files on Cloudflare R2 (free tier, no egress fees) and point the model base URL there.
- ONNX Runtime and the optional FFmpeg core come from jsDelivr.
- The demo clip (6 MB) and the English word list (1.7 MB, cached for a year) are served by Pages itself.

Measured with a 1,500-sentence subtitle file: switching modes takes 100–250 ms and no main-thread task exceeded 80 ms while typing or playing word rain.

## Embedded subtitle support and honest limits

The installed **Mediabunny** version reads the movie through a lazy `BlobSource` to inspect media/audio tracks and codecs. Its [reading guide](https://mediabunny.dev/guide/reading-media-files) explicitly says subtitle reading is not currently supported. Therefore, this project supplements Mediabunny with small, bounded container readers rather than calling a nonexistent subtitle API:

| Container                  | Text subtitle formats                                                                                 |
| -------------------------- | ----------------------------------------------------------------------------------------------------- |
| MKV                        | `S_TEXT/UTF8` (SRT), `S_TEXT/ASS`, `S_TEXT/SSA`, `S_TEXT/WEBVTT`, WebM WebVTT subtitle/caption blocks |
| Standard, unfragmented MP4 | `tx3g`/QuickTime timed text, `wvtt` (WebVTT), raw SRT/ASS/SSA sample entries                          |

The MKV parser skips media blocks and reads only text blocks, with bounded 256 KiB windows (up to 8 MiB for one exceptionally large field). The MP4 parser follows subtitle sample tables; 64-bit chunk offsets and simple edit-list offsets are supported. Movie bytes are never read into one giant array. Fingerprinting separately reads just the first and last 1 MiB plus file size, then computes SHA-256.

ASS/SSA styles and HTML-like tags are removed; subtitle content is rendered as React text, never executable HTML. Image subtitles (PGS/VobSub), encrypted/compressed subtitle tracks, laced subtitle blocks, fragmented MP4 subtitle streams, and complex MP4 edit lists are unsupported; upload an external SRT/VTT for these. MKV cues without a block/default duration use a 4-second fallback. WebVTT positioning/styling is intentionally ignored. Extraction is cancellable and limited to 200,000 text cues.

**Container/codec support is still browser-dependent.** A browser may reject MKV, HEVC video, AC3/DTS audio, or another codec even if subtitles can be extracted. Audio inspection uses native playback capability checks and displays an Uzbek warning; actual player errors also display a clear Uzbek message. For local AC3, E-AC3 and DTS files, the app can load FFmpeg WASM and transcode short audio windows. Video playback still depends on browser support. Remote sources with unsupported codecs must be saved locally first. For broad compatibility, convert a copy locally to **MP4, H.264 video and AAC audio**. Burned-in subtitles cannot be hidden by a web app.

## Local storage and privacy

IndexedDB stores subtitles, text edits, offset, current cue, draft/checked answer, attempts with device classification, and mistaken-word counts. Sessions are keyed by `size:SHA256(first 1 MiB || last 1 MiB)`; renaming a video keeps the same session. Choose the same file again to resume (browsers do not let websites silently reopen local files).

Drafts save after a short 300 ms typing pause and on blur; other changes save immediately. Wait for the saved indicator before closing. Storage errors are visible and practice remains usable. Storage is scoped to this browser and origin; moving from localhost to a deployed domain starts a separate local history. Private browsing, cleared website data, browser eviction, or a full disk can remove/prevent saves. This edge fingerprint intentionally does not hash the middle of a multi-GB movie, so files with identical size and edges share a session.

The app sends no video, audio, text or transcripts to an inference server. HTTPS media links are read from their origin. Model files and decoder assets come from Hugging Face and jsDelivr. Speech synthesis uses the browser’s available voices. All interface copy is in `src/i18n/uz.ts`.

## Tests and test media

No personal movies were supplied. `test-media/` contains generated, copyright-free **12-second color + tone fixtures**, not a real dictation lesson. Keep your own test movies and subtitles there. The entire folder and common movie extensions are ignored by Git.

To generate the seven fixtures on Windows, macOS, or Linux, install Node.js and add an FFmpeg build with libx264 to your PATH. Run these commands from the repository folder.

```sh
npm run test:fixtures
npm test
npm run test:e2e
npm run build
npm run test:production
```

Unit/integration tests cover SRT/VTT sanitization, LCS/normalization, bounded reads from a simulated 2 GB source, cancellation, fingerprints, IndexedDB restore, and actual generated MKV SRT/ASS/AC3 and MP4 timed-text extraction. Browser tests run desktop and Pixel-sized layouts using installed Microsoft Edge, covering local file selection, clip end timing, hotkeys, checking, edits, sync, resume, embedded English preference, phone stat separation, overflow and absence of external requests. For another browser, change `channel` in `playwright.config.ts` (or install Playwright Chromium).

Production checks serve the files in `dist/` with the rules in `_headers`. For the optional AC3 playback test, save the ESM `ffmpeg-core.js` and `ffmpeg-core.wasm` files from [jsDelivr @ffmpeg/core 0.12.9](https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.9/dist/esm/) to a directory, then set `KINOTINGLA_FFMPEG_FIXTURES` to that directory before running `npm run test:production`.

Real 1–2 GB movies and a physical Android/iOS keyboard still merit a device check; simulated browser tests cannot prove every container/OS combination. Generated videos, screenshots, browser traces and build output stay ignored.

## Automatic transcription and evaluation

The app defaults to the English Base model when WebGPU is available and Tiny with WASM otherwise. You can choose Tiny, Base, or Small from the subtitle settings. Downloads are cached where the browser permits. Clearing site data can cause a new download. Each inference reads up to roughly 30 seconds of mono audio and saves its results in IndexedDB. The scheduler aims for about five minutes ahead of the active cue. It stops scheduling new work while hidden and lets an active window finish so it can be saved. Use the cue list to prioritize a different time.

Confidence comes from model token probabilities where the runtime exposes usable logits. Scores are estimates. Silence, repeated output, common hallucinations and short replies are filtered heuristically. Words without confidence data are not assigned a fabricated probability. The model is English-only and may still transcribe non-English audio inaccurately.

For developer evaluation, install Node.js 24 plus native `ffmpeg` and `ffprobe` on PATH. Add `test-media/eval/clip.wav` and a matching `test-media/eval/clip.srt`. Each media file needs a reference with the same base name. The evaluator uses bounded native FFmpeg decoding and the same Transformers.js model and sentence filter on the CPU.

```powershell
npm run eval:whisper
npm run eval:whisper -- tiny
```

The first command runs all three models. Use model names as arguments to select a subset. It prints word error rate (substitutions, insertions and deletions divided by reference word count) per file, aggregate WER per model, and wall-clock seconds per audio minute including model initialization. Keep evaluation clips and subtitles in the Git-ignored directory.

The English spelling dictionary is the public-domain [ENABLE word list](https://github.com/dolph/dictionary/blob/master/enable1.txt). It is loaded from this site after a media selection.
