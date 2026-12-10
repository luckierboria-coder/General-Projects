"""v2.1.0 resource persistence, integrity and offline export regressions."""
import base64
import copy
import hashlib
import json
from pathlib import Path
import sys
import tempfile
import threading
from types import SimpleNamespace
import unittest
from unittest.mock import patch
import xml.etree.ElementTree as ET
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from archive_integrity import resource_store,restore_resources,verify_html
from archive_import import read_backup
from html_export import export_bundle,backup_json
from static_presentation import render_static
from ui_server import AppHandler
from test_v205 import fixture,IMG,ORIGINAL
PNG=base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0ioAAAAASUVORK5CYII=")
URI="data:image/png;base64,"+base64.b64encode(PNG).decode("ascii")

def complete_fixture():
    root,raw=fixture()
    raw["conversation"]["messages"][0]["content"]="Before\n\nAfter"
    return root,raw

class TestV210(unittest.TestCase):
    def test_dedup_and_hash_validation(self):
        store=resource_store({IMG:URI,ORIGINAL:URI})
        digest=hashlib.sha256(PNG).hexdigest()
        self.assertEqual(set(store["objects"]),{digest})
        self.assertEqual(store["references"],{IMG:digest,ORIGINAL:digest})
        self.assertEqual(restore_resources(store),{IMG:URI,ORIGINAL:URI})
        damaged=copy.deepcopy(store)
        damaged["objects"][digest]["byte_length"]+=1
        with self.assertRaisesRegex(ValueError,"SHA-256"): restore_resources(damaged)

    def test_bundle_offline_roundtrip(self):
        root,raw=complete_fixture()
        with patch("html_export.embed_public_images",return_value={IMG:URI}) as get:
            page,backup,report,cache=export_bundle(root,raw,embed_images=True)
        self.assertEqual(get.call_count,1)
        payload=json.loads(backup)
        self.assertEqual(payload["version"],3)
        self.assertEqual(report["source_comparison"]["verified_conversations"],1)
        self.assertEqual(report["html"]["messages_verified"],1)
        self.assertEqual(report["images"]["embedded_urls"],1)
        self.assertIn(URI,page)
        self.assertIn("归档完整性报告",page)
        restored,source,saved_cache=read_backup(payload,include_resources=True)
        with patch("html_export.embed_public_images",side_effect=AssertionError("no networking")):
            page2,backup2,report2,_=export_bundle(restored,source,saved_cache)
        self.assertIn(URI,page2)
        self.assertEqual(json.loads(backup2)["resources"],payload["resources"])
        self.assertEqual(report2["html"]["external_image_elements"],0)

    def test_tamper_text_source_id_and_resource(self):
        root,raw=complete_fixture()
        _,text,_,_=export_bundle(root,raw,{IMG:URI})
        payload=json.loads(text)
        for field in ("text","id","source","resource"):
            d=copy.deepcopy(payload)
            msg=d["archive"]["children"][0]["children"][0]
            if field=="text": msg["children"][0]["text"]="changed"
            elif field=="id": msg["attributes"]["id"]="changed"
            elif field=="source": d["source_data"]["conversation"]["messages"][0]["content"]="changed"
            else: d["resources"]["references"][IMG]="0"*64
            with self.subTest(field=field),self.assertRaises(ValueError): read_backup(d)

    def test_legacy_v2_and_no_overwrite(self):
        root,raw=complete_fixture()
        old=json.loads(backup_json(root,raw))
        old["version"]=2
        for key in ("manifest","resources","integrity_report"): old.pop(key)
        restored,source,cache=read_backup(old,include_resources=True)
        self.assertEqual(cache,{})
        with tempfile.TemporaryDirectory() as folder:
            path=Path(folder)/"original.json"
            original=json.dumps(old).encode()
            path.write_bytes(original)
            handler=object.__new__(AppHandler)
            handler.server=SimpleNamespace(archive_dir=Path(folder),lock=threading.Lock(),sessions={},proxy=None)
            replies=[]
            handler.send_json=lambda status,data:replies.append((status,data))
            handler.import_chat(old)
            with patch("html_export.embed_public_images",side_effect=AssertionError("no network")):
                handler.export_chat({"id":replies[-1][1]["id"],"project":"legacy"})
            self.assertEqual(path.read_bytes(),original)
            self.assertEqual(json.loads(Path(replies[-1][1]["backup_path"]).read_text("utf-8"))["version"],3)
            self.assertEqual(replies[-1][1]["integrity_report"]["images"]["embedded_urls"],0)

    def test_html_corruption_rejected(self):
        root,raw=complete_fixture()
        page,backup,_,_=export_bundle(root,raw,{IMG:URI})
        with self.assertRaises(ValueError):
            verify_html(page.replace('data-message-id="m"','data-message-id="bad"'),root,json.loads(backup)["resources"])
        with self.assertRaises(ValueError):
            verify_html(page.replace("Before\n\nAfter</pre>","changed</pre>"),root,json.loads(backup)["resources"])

    def test_markdown_image_offline_and_missing(self):
        root=ET.Element("chatgpt_share_archive")
        conv=ET.SubElement(root,"conversation",{"share_id":"s"})
        m=ET.SubElement(conv,"message",{"index":"1","role":"user","id":"id"})
        ET.SubElement(m,"text").text="![Image]("+IMG+")"
        page,_,report,_=export_bundle(root,None,{IMG:URI})
        self.assertIn(URI,page)
        self.assertEqual(report["images"]["embedded_urls"],1)
        page,_,report,_=export_bundle(root,None)
        self.assertNotIn('<img src="https:',page)
        self.assertEqual(report["images"]["missing_urls"],[IMG])

    def test_source_mismatch_is_rejected(self):
        root,raw=complete_fixture()
        raw["conversation"]["messages"][0]["content"]="different"
        with self.assertRaisesRegex(ValueError,"source_message_mismatch"):
            export_bundle(root,raw)

    def test_static_control_options_and_state(self):
        code='return __dil.jsx(__dil.Fragment,null,__dil.jsx("select",{"options":__dilConstants["0"],"value":"b"}),__dil.jsx("checkbox",{"checked":true,"label":"Done"}));'
        page=render_static({"code":code,"constants":{"0":[{"label":"Alpha","value":"a"},{"label":"Beta","value":"b"}]}},lambda *x:None)
        self.assertIn("● Beta",page[0])
        self.assertIn("☑ Done",page[0])

if __name__=="__main__": unittest.main()
