# Tide

**Website: [yasout141516.github.io/tide](https://yasout141516.github.io/tide/)**

[![Tide in 30 seconds: watch the video](https://yasout141516.github.io/tide/media/pitch-poster.jpg)](https://yasout141516.github.io/tide/#top)

*Tide in 30 seconds, narrated by Puck, one of Tide's own voices. Click to watch on the website.*

A calm, offline PDF read-aloud app for course readings. Tide reads your PDFs aloud in a comforting
voice, highlights each sentence as it goes, skips the junk (page numbers, headers, footnotes,
references), remembers your place, and saves passages as audio for your phone.

- Free, and fully offline: the voice ([Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M)) runs on your laptop
- macOS (Apple chip) and Windows
- Themes: Sky & Sea (the default), Deep Sea, Pixel Quest, Kitty, and Match my Mac (Match my PC on Windows; follows your
  computer's light or dark setting)

> **Status:** v1.0.0 (pre-release). See the [PRD](docs/superpowers/specs/2026-11-16-tide-design.md) and the
> [screen mockups](docs/design/screens-sky-sea.html).

## Download

Get the latest installer from the [Releases page](../../releases):

- **Mac (Apple chip):** the `.dmg` file
- **Windows:** the `.exe` file

Tide is not signed with a paid developer certificate, so on a Mac you must use **Open Anyway** once
the first time you open it (System Settings, Privacy & Security). A hand-off guide with pictures is
coming with the release. To see the version and the licences of everything bundled, choose
Help, then About Tide (Windows), or Tide, then About Tide (Mac).

## For developers

### Prerequisites

Node 22, pnpm 10 or newer and git.

### Setup

```sh
git clone https://github.com/Yasout141516/tide.git
cd tide
pnpm install --frozen-lockfile
pnpm fetch-model   # downloads the voice model into resources/models/ (about 330 MB, verified)
pnpm dev           # starts Tide with hot reload
```

`NODE_EXTRA_CA_CERTS` is only needed behind a TLS-inspecting proxy (set it to your proxy's root
certificate file before `pnpm install --frozen-lockfile` and `pnpm fetch-model`). Never commit a certificate.

### Scripts

| Script                           | What it does                                                                                                         |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`                    | Starts the app with hot reload (electron-vite dev)                                                                   |
| `pnpm start`                      | Previews the last build (`out/`) without hot reload                                                                  |
| `pnpm build`                  | Typechecks, then builds the app into `out/`                                                                          |
| `pnpm build:unpack`           | Builds, then produces an unpacked app in `release/` (no installer)                                                   |
| `pnpm package`                | Builds, then produces the installers for the current OS in `release/` (never publishes; needs a git `origin` remote) |
| `pnpm test`                       | Unit tests (vitest)                                                                                                  |
| `pnpm e2e`                    | Same as `pnpm exec playwright test` (run `pnpm build` first)                                                            |
| `postinstall`                    | Runs by itself after `pnpm install --frozen-lockfile`: installs the Electron binary and rebuilds native dependencies for it                  |
| `pnpm lint`                   | ESLint                                                                                                               |
| `pnpm format`                 | Prettier, rewrites files                                                                                             |
| `pnpm typecheck:node`         | Typechecks the main, preload, shared and tts code (`tsc --noEmit`)                                                   |
| `pnpm typecheck:web`          | Typechecks the renderer code (`tsc --noEmit`)                                                                        |
| `pnpm typecheck`              | Runs `typecheck:node`, then `typecheck:web`                                                                          |
| `pnpm fetch-model`            | Downloads and verifies the Kokoro voice model (fp32 by default; `-- --dtype all` also fetches the q8 model)          |
| `pnpm spoken-text -- f.pdf`   | Prints what Tide would speak for a PDF, one sentence per line (`--everything` turns the filters off)                 |
| `pnpm voice-samples -- f.pdf` | Renders a short sample in every candidate voice into `local-fixtures/` (needs `--dtype all` model)                   |
| `pnpm icons`                  | Regenerates every app icon from `build/icon.svg`                                                                     |
| `pnpm voice-previews:render`  | Re-renders the bundled voice preview MP3s in `src/renderer/public/voice-previews/` (needs the model)                 |

### Tests

```sh
pnpm test                    # unit tests
pnpm build               # the dev e2e tests launch the build in out/, so build first
pnpm exec playwright test         # end-to-end tests against that build; they run serially
```

The packaged run tests the real installer build, with the offline guard that fails any network
access:

```sh
pnpm package
TIDE_PACKAGED=1 TIDE_OFFLINE_GUARD=1 pnpm exec playwright test
```

`local-fixtures/` is git-ignored. It holds real readings and voice samples that are copyrighted, and
must never be committed.

### Project layout

- `src/main/`: Electron main process (windows, menus, library storage, audio export, IPC)
- `src/preload/`: the bridge that exposes a small, typed API to the renderer
- `src/renderer/`: the React user interface (reader, library, settings, themes)
- `src/shared/`: code used by more than one process (PDF text extraction and cleanup, themes, voices, types)
- `src/tts/`: text-to-speech engine and worker (Kokoro), sentence queue and scheduler

## Release process

1. Bump the version in `package.json`.
2. Tag `vX.Y.Z` (the tag must equal `v` + the `package.json` version: electron-builder names the
   release after the version, and the attach step looks the draft up by tag) and push the tag. CI builds both installers into a draft GitHub release and attaches
   the FFmpeg source (`ffmpeg-6.1.1.tar.xz` and `FFMPEG-SOURCE.md`, checksum-verified).
3. Download both installers from the draft and smoke-test them.
4. Publish the draft by hand, only if every job in the Release run is green and the draft lists
   `ffmpeg-6.1.1.tar.xz` and `FFMPEG-SOURCE.md` beside the `.dmg` and `.exe`.

To rehearse without publishing anything, run the dry run from any branch:

```sh
gh workflow run release.yml --ref <branch>
```

A manual run never publishes: it builds both installers and uploads them, plus the FFmpeg source, as
workflow artifacts.

## License

GPL-3.0. See [LICENSE](LICENSE). The installers bundle third-party software (ffmpeg, the Kokoro voice
model, ONNX Runtime and more): see [NOTICE.md](NOTICE.md) for their licences and source links.
