#!/usr/bin/env python3
"""Static LAN server for the offline driving game."""
import argparse
import socket
import gzip
import io
import re
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial, lru_cache

@lru_cache(maxsize=12)
def compressed(path, modified):
    return gzip.compress(path.read_bytes(), compresslevel=1, mtime=0)


class Files(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      ".js":"text/javascript", ".mjs":"text/javascript", ".glb":"model/gltf-binary"}
    def send_head(self):
        path = Path(self.translate_path(self.path))
        if path.suffix in (".glb", ".json", ".js", ".mjs", ".css", ".html") and path.is_file():
            accept = self.headers.get("Accept-Encoding", "")
            if re.search(r"(?:^|,)\s*gzip\s*(?:,|$)", accept, re.I):
                stat = path.stat()
                data = compressed(path, stat.st_mtime_ns)
                self.send_response(200)
                self.send_header("Content-Type", self.guess_type(str(path)))
                self.send_header("Content-Encoding", "gzip")
                self.send_header("Content-Length", str(len(data)))
                self.send_header("Vary", "Accept-Encoding")
                self.send_header("Last-Modified", self.date_time_string(stat.st_mtime))
                self.end_headers()
                return io.BytesIO(data)
        return super().send_head()

    def copyfile(self, source, outputfile):
        try:
            super().copyfile(source, outputfile)
        except (ConnectionResetError, BrokenPipeError):
            pass

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("port", type=int, nargs="?", default=8798)
    parser.add_argument("--host", default="0.0.0.0")
    args = parser.parse_args()
    handler = partial(Files, directory=str(Path(__file__).resolve().parent))
    with ThreadingHTTPServer((args.host, args.port), handler) as server:
        print(f"台2甲往金山 3 km · 陽明山跑山   http://127.0.0.1:{server.server_port}/")
        try:
            for ip in set(socket.gethostbyname_ex(socket.gethostname())[2]):
                if args.host == "0.0.0.0" and not ip.startswith("127."):
                    print(f"同一個 Wi-Fi 的手機   http://{ip}:{server.server_port}/")
        except OSError:
            pass
        print("按 Ctrl+C 關閉", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass

if __name__ == "__main__":
    main()
