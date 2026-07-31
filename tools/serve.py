"""Tiny static file server for local play: python3 tools/serve.py [port]"""
import functools, http.server, os, socketserver, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8123

class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *a):
        pass

socketserver.TCPServer.allow_reuse_address = True
# 0.0.0.0 so a phone on the same Wi-Fi can reach the game (WeChat testing)
with socketserver.TCPServer(("0.0.0.0", PORT),
                            functools.partial(Handler, directory=ROOT)) as httpd:
    print(f"mini farm -> http://localhost:{PORT}/  (phones: use this Mac's LAN IP)")
    httpd.serve_forever()
