"""Allow only this review's page, local actions and media on a random loopback port."""

import json
import mimetypes
import re
import subprocess
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import quote

from group import HEIF, MOVIES, PHOTOS, require


class LocalServer(ThreadingHTTPServer):
    # The system default queue of five can drop requests while the browser
    # opens a full weekly sheet and several local media connections at once.
    request_queue_size = 64


def source_url(path):
    return "source/" + quote(path)


def review_files(run, batch, issues):
    files = {}
    sources = {issue["source"] for issue in issues}
    for litter in batch["litters"]:
        for pup in litter["puppies"]:
            if "marker" in pup:
                sources.add(pup["marker"])
            if "thumbnail" in pup:
                name = pup["thumbnail"]
                files["/review/" + name] = run / "review" / name
            sources.update(clip["source"] for clip in pup["videos"])
            for name in [p["edit"] for p in pup["photos"]] + [
                v["frame"] for v in pup["videos"]
            ]:
                files["/review/" + name] = run / "review" / name
    for path in sources:
        if path in batch.get("references", {}):
            files["/" + source_url(path)] = run / "review" / batch["references"][path]
        elif (
            path in batch["inputs"]
            and Path(path).suffix.lower() in (PHOTOS - HEIF) | MOVIES
        ):
            files["/" + source_url(path)] = Path(batch["root"]) / path
    return files


def byte_range(value, size):
    """A single inclusive range lets Safari play and seek local clips."""
    match = re.fullmatch(r"bytes=(\d*)-(\d*)", value)
    require(match and any(match.groups()), "Invalid range")
    left, right = match.groups()
    if left:
        start = int(left)
        end = min(int(right), size - 1) if right else size - 1
    else:
        start, end = max(0, size - int(right)), size - 1
    require(0 <= start <= end < size, "Range outside file")
    return start, end


def serve(session, open_browser=False):
    invalid = (ValueError, KeyError, TypeError, OSError, AttributeError, OverflowError)

    class ReviewHandler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"
        timeout = 30

        def log_message(self, *args):
            pass  # Keep private filenames out of logs.

        def headers_for(self, mime, length, status=200, **extra):
            self.send_response(status)
            self.send_header("Content-Type", mime)
            self.send_header("Content-Length", str(length))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("X-Frame-Options", "DENY")
            self.send_header("Cross-Origin-Resource-Policy", "same-origin")
            self.send_header("Referrer-Policy", "no-referrer")
            for name, value in extra.items():
                self.send_header(name, value)
            self.end_headers()

        def send_state(self, data):
            body = json.dumps(data).encode()
            self.headers_for("application/json", len(body))
            self.wfile.write(body)

        def media(self, path):
            mime = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
            size = path.stat().st_size
            bounds = self.headers.get("Range")
            extra = {"Accept-Ranges": "bytes"}
            start, end = 0, size - 1
            if bounds:
                try:
                    start, end = byte_range(bounds, size)
                except ValueError:
                    return self.headers_for(
                        mime, 0, 416, **{"Content-Range": f"bytes */{size}"}
                    )
                extra["Content-Range"] = f"bytes {start}-{end}/{size}"
            remaining = end - start + 1
            with path.open("rb") as stream:
                self.headers_for(mime, remaining, 206 if bounds else 200, **extra)
                stream.seek(start)
                while remaining:
                    chunk = stream.read(min(remaining, 128 * 1024))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    remaining -= len(chunk)

        def do_GET(self):
            if self.headers.get("Host") != host:
                return self.send_error(403)
            try:
                if self.path in ("/", "/roster"):
                    body = (
                        session.page if self.path == "/" else session.request("/roster")
                    )
                    self.headers_for("text/html; charset=utf-8", len(body))
                    return self.wfile.write(body)
                if self.path == "/state":
                    return self.send_state(session.request(self.path))
                path = session.files.get(self.path)
                if not path or not path.is_file() or path.resolve() != path:
                    return self.send_error(404)
                self.media(path)
            except (BrokenPipeError, ConnectionResetError):
                pass  # The player cancelled a request when seeking or closing.
            except invalid:
                self.send_error(409)

        def do_POST(self):
            if (
                self.path
                not in ("/state", "/start", "/clips", "/approve", "/prepare", "/reveal")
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
                self.send_state(session.request(self.path, data))
            except invalid:
                self.send_error(409)

    with LocalServer(("127.0.0.1", 0), ReviewHandler) as server:
        host = f"127.0.0.1:{server.server_port}"
        url = f"http://{host}/"
        print(url, flush=True)
        if open_browser:
            print(
                "Keep this window open during review. Press Control-C to stop.",
                flush=True,
            )
            subprocess.run(["/usr/bin/open", url], check=False)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
