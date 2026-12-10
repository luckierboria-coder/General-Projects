"""Synthetic regressions for the public Octane protocol 2 format."""
import json
from pathlib import Path
import sys
import tempfile
import threading
from types import SimpleNamespace
import unittest
from unittest.mock import patch
import xml.etree.ElementTree as ET

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from export_shares import mobile_share_data, add_share_conversation, validate_share_html, fetch_rendered
from ui_server import AppHandler

ID = "01234567-89ab-cdef-0123-456789abcdef"
PATH = "/share/" + ID
URL = "https://chatgpt.com" + PATH

def fixture():
    msgs = [
        {"id": "u1", "role": "user", "content": "First message", "maskedUploads": ["example.txt"]},
        {"id": "a1", "role": "assistant", "content": "**Answer**",
         "source": {"messageId": "a1", "publicShareId": ID, "status": "complete", "markdown": ""}},
        {"id": "u2", "role": "user", "content": "Last message"},
    ]
    d = {"canonicalPath": PATH, "conversationSourceProtocol": "2",
         "auth": {"example": "must not be backed up"},
         "conversation": {"title": "Synthetic", "messages": msgs, "sharedSource": {"id": ID},
         "sharedContent": {"canonicalPath": PATH, "lastMessageId": "u2"}, "userMessageCount": 2}}
    tr = {"streaming": False, "rows": [{"key": m["id"], "frame": {"id": m["id"], "role": m["role"]}} for m in msgs]}
    return d, tr

def page(d, tr, settled="complete"):
    return ('<html data-conversation-state-settled="' + settled + '"><head><title>Synthetic</title></head>'
            '<body><ol data-conversation-transcript><li data-message-role="user"><div data-transcript-spacer></div></li></ol>'
            '<script type="application/json" id="__WEB_MOBILE_DATA__">' + json.dumps(d) +
            '</script><script id="octane-conversation-transcript" type="application/json">' +
            json.dumps(tr) + '</script></body></html>')

class TestOctane(unittest.TestCase):
    def test_virtualized_page_exports_all_messages(self):
        root = ET.Element("archive")
        counts, raw = add_share_conversation(root, URL, page(*fixture()))
        self.assertEqual(counts, (3, 1, 3, 3))
        self.assertEqual([x.findtext("text") for x in root.findall("conversation/message")],
                         ["First message", "**Answer**", "Last message"])
        self.assertEqual(raw["kind"], "chatgpt_octane_web_mobile")
        self.assertNotIn("auth", raw)

    def test_reject_incomplete_and_mismatch(self):
        d, tr = fixture()
        with self.assertRaises(RuntimeError):
            mobile_share_data(page(d, tr, "pending"), ID)
        with self.assertRaises(RuntimeError):
            mobile_share_data(page(d, tr), "11234567-89ab-cdef-0123-456789abcdef")
        tr["rows"].pop()
        with self.assertRaises(RuntimeError):
            mobile_share_data(page(d, tr), ID)
        d, tr = fixture()
        d["conversation"]["messages"][1]["source"]["status"] = "pending"
        with self.assertRaises(RuntimeError):
            mobile_share_data(page(d, tr), ID)

    def test_http_first_accepts_mobile(self):
        html = page(*fixture())
        class Response:
            url = URL
            headers = {"Content-Type": "text/html"}
            def __enter__(self): return self
            def __exit__(self, *args): pass
            def read(self, n): return html.encode()
        opener = SimpleNamespace(open=lambda *args, **kwargs: Response())
        with patch("export_shares.build_opener", return_value=opener), \
             patch("export_shares.find_browser", side_effect=AssertionError("browser must not start")):
            self.assertEqual(fetch_rendered(URL, None, None, 30, 1000), html)

    def test_ui_export_html_json(self):
        with tempfile.TemporaryDirectory() as folder:
            handler = object.__new__(AppHandler)
            handler.server = SimpleNamespace(archive_dir=Path(folder), lock=threading.Lock(), sessions={}, proxy=None, browser=None)
            replies = []
            handler.send_json = lambda status, value: replies.append((status, value))
            with patch("ui_server.fetch_rendered", return_value=page(*fixture())):
                handler.load_chat({"url": URL})
            result = replies[-1][1]
            self.assertFalse(result["partial"])
            self.assertEqual(result["message_count"], 3)
            handler.export_chat({"id": result["id"], "project": "test"})
            self.assertIn("<strong>Answer</strong>", Path(replies[-1][1]["saved_path"]).read_text("utf-8"))
            backup = json.loads(Path(replies[-1][1]["backup_path"]).read_text("utf-8"))
            self.assertEqual(backup["source_data"]["kind"], "chatgpt_octane_web_mobile")

if __name__ == "__main__":
    unittest.main()
