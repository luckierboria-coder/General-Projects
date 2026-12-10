"""Static placement, historical backup import and image fallback."""
import json
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace
import threading
import unittest
from unittest.mock import patch
import xml.etree.ElementTree as ET
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from static_presentation import render_static
from archive_import import read_backup
from html_export import backup_json, build_html
from rich_archive import rich_index, embed_public_images, static_message
from ui_server import AppHandler

SID="01234567-89ab-cdef-0123-456789abcdef"
URL="https://chatgpt.com/share/"+SID
IMG="https://images.openai.com/static-rsc-4/example"
THUMB="https://images.openai.com/static-rsc-4/thumb"
ORIGINAL="https://images.steamusercontent.com/ugc/example.png"

def fixture():
    root=ET.Element("chatgpt_share_archive")
    conv=ET.SubElement(root,"conversation",{"share_id":SID,"source_url":URL,"title":"Test","message_count":"1"})
    m=ET.SubElement(conv,"message",{"id":"m","index":"1","role":"assistant"})
    ET.SubElement(m,"text").text="Before\n\nAfter"
    p={"code":'return __dil.jsx(__dil.Fragment,null,__dil.jsx("text",null,__dilConstants["0"]),__dilSafe(()=>(__dil.jsx(Link,{"__resolutionId":__dilConstants["1"]})),null),__dil.jsx("radio",{},__dilConstants["2"]),__dil.jsx(AsyncImage,{"__resolutionId":__dilConstants["3"]}),__dil.jsx("text",null,__dilConstants["4"]));',
       "constants":{"0":"Before","1":"l","2":"Option","3":"i","4":"After"},
       "appData":{"opGenui":{"componentResults":{
           "l":{"status":"resolved","state":{"url":"https://example.org","title":"Link"}},
           "i":{"status":"resolved","state":{"images":[{"content_url":IMG,"thumbnail_url":THUMB,"original_content_url":ORIGINAL,"title":"Image"}]}}
       }}}}
    raw={"kind":"chatgpt_octane_web_mobile","conversation":{"sharedSource":{"id":SID},"messages":[{"id":"m","role":"assistant","source":{"dil":p}}]}}
    return root,raw

class TestV205(unittest.TestCase):
    def test_in_place_and_full_original(self):
        root,raw=fixture()
        html=build_html(root,raw)
        section=html.split('class="body archive-static"')[1].split("查看完整 Markdown")[0]
        self.assertLess(section.index("Before"),section.index("https://example.org"))
        self.assertLess(section.index("https://example.org"),section.index("Option"))
        self.assertLess(section.index("Option"),section.index("图片未离线嵌入"))
        self.assertLess(section.index("图片未离线嵌入"),section.index("After"))
        self.assertIn("查看原始 Markdown",html)
    def test_unknown_expression_falls_back(self):
        self.assertIsNone(render_static({"code":'return __dil.jsx(__dil.Fragment,null,dangerous());',"constants":{}},lambda *x:""))
    def test_image_fallback_and_diagnostics(self):
        _,raw=fixture()
        def download(url,proxy,notes):
            if url==ORIGINAL: return "image/png",b"test"
            notes.append("HTTP 403")
            return None
        diagnostics={}
        with patch("rich_archive._download_image",side_effect=download) as fetch:
            cache=embed_public_images(rich_index(raw),diagnostics=diagnostics)
        self.assertEqual([x.args[0] for x in fetch.call_args_list],[IMG,THUMB,ORIGINAL])
        self.assertIn(IMG,cache)
        self.assertEqual(len(diagnostics[IMG]),3)
    def test_import_preserves_text_and_source_without_fetch(self):
        root,raw=fixture()
        payload=json.loads(backup_json(root,raw))
        recovered,saved=read_backup(payload)
        self.assertEqual(recovered.findtext("conversation/message/text"),"Before\n\nAfter")
        self.assertEqual(saved,raw)
        with tempfile.TemporaryDirectory() as folder:
            handler=object.__new__(AppHandler)
            handler.server=SimpleNamespace(archive_dir=Path(folder),lock=threading.Lock(),sessions={},proxy=None)
            replies=[]
            handler.send_json=lambda status,data:replies.append((status,data))
            with patch("ui_server.fetch_rendered",side_effect=AssertionError("must not fetch")),patch("html_export.embed_public_images",side_effect=AssertionError("must not download images")):
                handler.import_chat(payload)
                self.assertEqual(replies[-1][1]["message_count"],1)
                handler.export_chat({"id":replies[-1][1]["id"],"project":"test"})
            self.assertIn("https://example.org",Path(replies[-1][1]["saved_path"]).read_text("utf-8"))
    def test_invalid_backup(self):
        with self.assertRaises(ValueError): read_backup({"format":"wrong"})
        root,raw=fixture()
        root.find("conversation/message").set("index","2")
        with self.assertRaises(ValueError): read_backup(json.loads(backup_json(root,raw)))
if __name__=="__main__":
    unittest.main()
