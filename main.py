import json
import os
import sys
from pathlib import Path

import requests
import webview

GOPRO_BASE = "http://10.5.5.9"


class GoProAPI:
    def ping(self):
        try:
            r = requests.get(f"{GOPRO_BASE}/gp/gpControl/status", timeout=4)
            return {"connected": r.status_code == 200}
        except Exception:
            return {"connected": False}

    def list_media(self):
        r = requests.get(f"{GOPRO_BASE}/gp/gpMediaList", timeout=10)
        r.raise_for_status()
        data = r.json()
        files = []
        for dir_entry in data.get("media", []):
            for file_entry in dir_entry.get("fs", []):
                name = file_entry["n"]
                files.append({
                    "folder": dir_entry["d"],
                    "name": name,
                    "size": int(file_entry.get("s", 0)),
                    "type": "video" if name.lower().endswith(".mp4") else "photo",
                })
        return files

    def choose_folder(self):
        result = webview.windows[0].create_file_dialog(
            webview.FOLDER_DIALOG,
            allow_multiple=False,
        )
        if result:
            return result[0]
        return None

    def download_files(self, files, dest_folder):
        total = len(files)
        completed = 0

        for file in files:
            url = f"{GOPRO_BASE}/videos/DCIM/{file['folder']}/{file['name']}"
            dest_path = os.path.join(dest_folder, file["name"])

            with requests.get(url, stream=True, timeout=120) as r:
                r.raise_for_status()
                total_bytes = int(r.headers.get("content-length", 0))
                received = 0

                with open(dest_path, "wb") as f:
                    for chunk in r.iter_content(chunk_size=65536):
                        f.write(chunk)
                        received += len(chunk)
                        file_pct = received / total_bytes if total_bytes else 0
                        overall = (completed + file_pct) / total
                        _emit_progress(file["name"], file_pct, overall)

            completed += 1
            _emit_progress(file["name"], 1.0, completed / total)

        return {"success": True, "count": completed}


def _emit_progress(file_name, file_pct, overall):
    data = json.dumps({"file": file_name, "fileProgress": file_pct, "overall": overall})
    webview.windows[0].evaluate_js(
        f"window.__goProProgress && window.__goProProgress({data})"
    )


def main():
    api = GoProAPI()
    dev_mode = "--dev" in sys.argv or os.environ.get("GOPROFI_DEV") == "1"

    if dev_mode:
        url = "http://localhost:5173"
    else:
        dist = Path(__file__).parent / "dist"
        url = (dist / "index.html").as_uri()

    webview.create_window(
        "GoProFi",
        url,
        js_api=api,
        width=960,
        height=720,
        min_size=(800, 600),
        background_color="#0d0d0d",
    )
    webview.start(debug=dev_mode)


if __name__ == "__main__":
    main()
