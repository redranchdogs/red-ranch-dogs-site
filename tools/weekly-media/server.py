"""Serve one private review on loopback. Never expose directories or arbitrary paths."""

import json
import mimetypes
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import copyfileobj
from urllib.parse import quote

from group import MOVIES, PHOTOS, require


def source_url(path):
    return "source/" + quote(path)


def serve(run, batch, issues, state):
    files = {"/": run / "contact.html"}
    sources = {issue["source"] for issue in issues}
    for litter in batch["litters"]:
        for pup in litter["puppies"]:
            if "marker" in pup:
                sources.add(pup["marker"])
            sources.update(clip["source"] for clip in pup["videos"])
    for path in sources:
        if path in batch["inputs"] and Path(path).suffix.lower() in PHOTOS | MOVIES:
            files["/" + source_url(path)] = Path(batch["root"]) / path
    for path in (run / "review").glob("*.jpg"):
        files["/review/" + path.name] = path

    class ReviewHandler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass  # Keep private filenames out of logs.

        def headers_for(self, mime, length):
            self.send_response(200)
            self.send_header("Content-Type", mime)
            self.send_header("Content-Length", str(length))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("X-Frame-Options", "DENY")
            self.send_header("Cross-Origin-Resource-Policy", "same-origin")
            self.send_header("Referrer-Policy", "no-referrer")
            self.end_headers()

        def send_state(self, data):
            body = json.dumps(data).encode()
            self.headers_for("application/json", len(body))
            self.wfile.write(body)

        def do_GET(self):
            if self.headers.get("Host") != host:
                return self.send_error(403)
            if self.path == "/state":
                try:
                    return self.send_state(state())
                except (ValueError, KeyError, TypeError, OSError):
                    return self.send_error(409)
            path = files.get(self.path)
            if not path or not path.is_file() or path.resolve() != path:
                return self.send_error(404)
            mime = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
            with path.open("rb") as stream:
                self.headers_for(mime, path.stat().st_size)
                copyfileobj(stream, self.wfile)

        def do_POST(self):
            if (
                self.path != "/state"
                or self.headers.get("Host") != host
                or self.headers.get("Origin") != "http://" + host
                or self.headers.get("Content-Type") != "application/json"
            ):
                return self.send_error(403)
            try:
                size = int(self.headers["Content-Length"])
                require(0 < size <= 1024 * 1024, "Invalid request")
                data = json.loads(self.rfile.read(size))
                require(isinstance(data, dict), "Invalid request")
                self.send_state(state(data))
            except (ValueError, KeyError, TypeError, OSError, AttributeError):
                self.send_error(409)

    with ThreadingHTTPServer(("127.0.0.1", 0), ReviewHandler) as server:
        host = f"127.0.0.1:{server.server_port}"
        print(f"http://{host}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
