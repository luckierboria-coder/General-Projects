"""Regression for HTTP IncompleteRead and short content length."""
from http.client import IncompleteRead
from pathlib import Path
import json
import subprocess
import sys
import tempfile
import threading
from types import SimpleNamespace
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from export_shares import fetch_rendered, fetch_codex_snapshot, read_bounded_response
from rich_archive import _download_image, embed_public_images, rich_index
from html_export import build_html
from ui_server import AppHandler
from test_share_fetch import URL, embedded_fixture, MockResponse
from test_v205 import fixture, IMG, THUMB, ORIGINAL

class BrokenResponse(MockResponse):
    def read(self, amount):
        raise IncompleteRead(b"x"*393343)

class ImageResponse:
    def __init__(self, body, declared=None):
        self.body = body
        self.headers = {"Content-Length":str(declared)} if declared is not None else {}
    def geturl(self): return IMG
    def __enter__(self): return self
    def __exit__(self,*args): return None
    def read(self, amount):
        part,self.body=self.body[:amount],self.body[amount:]
        return part

class TestIncompleteRead(unittest.TestCase):
    def test_direct_retry_succeeds(self):
        html=embedded_fixture()
        opener=SimpleNamespace(open=unittest.mock.Mock(side_effect=[BrokenResponse(""),MockResponse(html)]))
        with patch("export_shares.build_opener",return_value=opener),patch("export_shares.find_browser",side_effect=AssertionError("must not open browser")):
            self.assertEqual(fetch_rendered(URL,None,None,30,1000),html)
        self.assertEqual(opener.open.call_count,2)

    def test_direct_exhausted_uses_browser(self):
        html=embedded_fixture()
        opener=SimpleNamespace(open=unittest.mock.Mock(side_effect=lambda *a,**k: BrokenResponse("")))
        result=subprocess.CompletedProcess([],0,html.encode(),b"")
        with patch("export_shares.build_opener",return_value=opener),patch("export_shares.find_browser",return_value="chrome"),patch("export_shares.subprocess.run",return_value=result):
            self.assertEqual(fetch_rendered(URL,None,None,30,1000),html)
        self.assertEqual(opener.open.call_count,3)

    def test_short_content_length_rejected(self):
        response=MockResponse("abc")
        response.headers["Content-Length"]="8"
        with self.assertRaises(IncompleteRead):
            read_bounded_response(response,100)

    def test_codex_retry_succeeds(self):
        url="https://chatgpt.com/s/cx_"+("a"*32)
        body={"version":1,"turns":[]}
        opener=SimpleNamespace(open=unittest.mock.Mock(side_effect=[BrokenResponse("",url),MockResponse(json.dumps(body),url)]))
        with patch("export_shares.build_opener",return_value=opener):
            self.assertEqual(fetch_codex_snapshot(url),body)
        self.assertEqual(opener.open.call_count,2)

    def test_image_incomplete_read_and_short_length(self):
        notes=[]
        bad=ImageResponse(b"")
        bad.read=lambda n: (_ for _ in ()).throw(IncompleteRead(b"x"*393343))
        with patch("rich_archive.build_opener",return_value=SimpleNamespace(open=lambda *a,**k:bad)):
            self.assertIsNone(_download_image(IMG,diagnostics=notes))
        self.assertTrue(notes[0].startswith("IncompleteRead"))
        notes=[]
        with patch("rich_archive.build_opener",return_value=SimpleNamespace(open=lambda *a,**k:ImageResponse(b"\x89PNG\r\n\x1a\n",100))):
            self.assertIsNone(_download_image(IMG,diagnostics=notes))
        self.assertTrue(notes[0].startswith("IncompleteRead"))

    def test_worker_isolation_and_fallback(self):
        _,raw=fixture()
        diagnostics={}
        def download(url,proxy,notes):
            if url==IMG: raise IncompleteRead(b"partial")
            if url==THUMB: return "image/png",b"test"
            raise AssertionError("unexpected")
        with patch("rich_archive._download_image",side_effect=download) as mock:
            cache=embed_public_images(rich_index(raw),diagnostics=diagnostics)
        self.assertEqual([x.args[0] for x in mock.call_args_list],[IMG,IMG,THUMB])
        self.assertIn(IMG,cache)
        self.assertTrue(any("IncompleteRead" in x for x in diagnostics[IMG]))

    def test_all_images_fail_archive_still_saved(self):
        root,raw=fixture()
        with tempfile.TemporaryDirectory() as folder:
            handler=object.__new__(AppHandler)
            handler.server=SimpleNamespace(archive_dir=Path(folder),lock=threading.Lock(),sessions={"k":{"root":root,"raw_source":raw,"exports":{},"imported":False}},proxy=None)
            replies=[]
            handler.send_json=lambda status,data:replies.append((status,data))
            with patch("rich_archive._download_image",side_effect=IncompleteRead(b"partial")):
                handler.export_chat({"id":"k","project":"test","embed_images":True})
            self.assertEqual(replies[-1][0],200)
            html=Path(replies[-1][1]["saved_path"]).read_text("utf-8")
            backup=json.loads(Path(replies[-1][1]["backup_path"]).read_text("utf-8"))
            self.assertIn("Before",html)
            self.assertIn("IncompleteRead",html)
            self.assertEqual(backup["source_data"],raw)

if __name__=="__main__":
    unittest.main()
