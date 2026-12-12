#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""本地仿真页服务器 + 自测结果收集器
用法：python tools/serve.py [端口]
  手动测试： http://127.0.0.1:8123/wjx-voice/mock/survey.html
  自动自测： http://127.0.0.1:8123/wjx-voice/tests/dom-test.html  （结果写入 tests/dom-result.txt）
"""
import http.server
import os
import socketserver
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
EXT = os.path.dirname(HERE)              # .../wjx-voice
ROOT = os.path.dirname(EXT)              # 工作区根目录（保证 URL 里有 /wjx-voice/ 前缀）
RESULT = os.path.join(EXT, 'tests', 'dom-result.txt')
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8123


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def do_POST(self):
        length = int(self.headers.get('Content-Length') or 0)
        body = self.rfile.read(length).decode('utf-8', 'replace')
        with open(RESULT, 'w', encoding='utf-8') as f:
            f.write(body)
        self.send_response(204)
        self.end_headers()

    def log_message(self, fmt, *args):
        pass


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True


if __name__ == '__main__':
    print('serving %s at http://127.0.0.1:%d/wjx-voice/' % (ROOT, PORT))
    with Server(('127.0.0.1', PORT), Handler) as httpd:
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass
