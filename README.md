# GoProFi

A macOS desktop app for transferring files from a **GoPro Hero 7** over WiFi — no cable, no SD card reader needed.

When your Mac is connected to the GoPro's WiFi hotspot, GoProFi talks directly to the camera's built-in HTTP server to browse and download your photos and videos.

![Dark UI with file browser and download progress](https://i.imgur.com/placeholder.png)

---

## Features

- **Connection status** — auto-detects the GoPro on launch and polls every 5 seconds
- **Media browser** — lists all files on the camera with name, size, and type (photo/video)
- **Select files** — checkboxes per file or select all at once
- **Folder picker** — native macOS dialog to choose where files land
- **Download with progress** — per-file and overall progress bars as files stream to disk
- **Clean dark UI** — minimal, no clutter

---

## Requirements

- macOS (arm64 / M-series recommended)
- [Python 3.11+](https://python.org)
- [uv](https://docs.astral.sh/uv/) — Python package manager
- [Node.js 18+](https://nodejs.org) + npm — to build the frontend
- GoPro Hero 7 (may work with other GoPro WiFi-enabled models)

---

## Setup

```bash
git clone https://github.com/blackline1337/goprofi.git
cd goprofi

# Install Python dependencies
uv sync

# Install JS dependencies and build the React UI
npm install
npm run build
```

---

## Running

```bash
uv run main.py
```

Then on your GoPro: **Connections → Connect Device → GoPro App** to enable the WiFi hotspot. Connect your Mac to that network, then hit **Refresh** in the app.

---

## Development

Run Vite's dev server and pywebview side by side for hot-reload:

```bash
# Terminal 1 — React dev server
npm run dev

# Terminal 2 — Python app pointing at dev server
uv run main.py --dev
```

---

## How it works

GoProFi uses the GoPro's undocumented (but stable) local HTTP API:

| Endpoint | Purpose |
|---|---|
| `GET http://10.5.5.9/gp/gpControl/status` | Check camera connection |
| `GET http://10.5.5.9/gp/gpMediaList` | List all media files |
| `GET http://10.5.5.9/videos/DCIM/{folder}/{file}` | Download a file |

The UI is React + Vite. The backend is Python with [pywebview](https://pywebview.flowrl.com/), which wraps the app in a native macOS WKWebView window. All GoPro HTTP requests are made from Python (no browser CORS restrictions). pywebview's `js_api` bridges Python functions directly to the JavaScript frontend.

---

## Project structure

```
goprofi/
├── main.py                  # Python entry point + GoPro API logic
├── pyproject.toml           # Python dependencies (uv)
├── package.json             # JS dependencies (Vite + React)
├── vite.renderer.config.js  # Vite config
├── src/
│   └── renderer/            # React UI
│       ├── App.jsx
│       ├── main.jsx
│       ├── index.css
│       └── index.html
└── dist/                    # Built UI (generated, not committed)
```

---

## License

[MIT](LICENSE) — free to use, modify, and share.
