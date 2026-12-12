"""Regression for mobile bootstrap shells and local saved public HTML."""
import html
from pathlib import Path
import subprocess
import sys
import threading
from types import SimpleNamespace
import unittest
from unittest.mock import patch
import xml.etree.ElementTree as ET
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from export_shares import mobile_page_diagnostics, fetch_rendered, add_share_conversation
from ui_server import AppHandler
from test_octane_share import URL,ID,fixture,page
SHELL='<html><script id="__WEB_MOBILE_DATA__" type="application/json">{"conversation":null}</script></html>'
class TestShell(unittest.TestCase):
    def test_empty_shell_diagnostic(self):
        result=mobile_page_diagnostics(SHELL)
        self.assertIn("conversation=缺失或空",result)
        self.assertIn("transcript 脚本缺失",result)
    def test_extended_retry_accepts_only_valid_page(self):
        shell=subprocess.CompletedProcess([],0,SHELL.encode(),b"")
        full=subprocess.CompletedProcess([],0,page(*fixture()).encode(),b"")
        with patch("export_shares._fetch_public_share_html",return_value=None),patch("export_shares.find_browser",return_value="chrome"),patch("export_shares.subprocess.run",side_effect=[shell,shell,full]) as run:
            self.assertEqual(fetch_rendered(URL,None,None,60,12000),page(*fixture()))
            self.assertIn("--virtual-time-budget=30000",run.call_args_list[2].args[0])
    def test_shell_never_accepted(self):
        shell=subprocess.CompletedProcess([],0,SHELL.encode(),b"")
        with patch("export_shares._fetch_public_share_html",return_value=None),patch("export_shares.find_browser",return_value="chrome"),patch("export_shares.subprocess.run",return_value=shell) as run:
            with self.assertRaisesRegex(RuntimeError,"conversation=缺失或空"):
                fetch_rendered(URL,None,None,60,12000,allow_partial=True)
            self.assertEqual(run.call_count,3)
    def test_local_view_source_and_identity(self):
        saved='<html><title>view-source:</title><table><tr><td class="line-content">'+html.escape(page(*fixture()))+'</td></tr></table></html>'
        root=ET.Element("archive")
        counts,raw=add_share_conversation(root,URL,saved)
        self.assertEqual(counts[0],3)
        with self.assertRaises(RuntimeError):
            add_share_conversation(ET.Element("archive"),URL.replace(ID,"11234567-89ab-cdef-0123-456789abcdef"),saved)
    def test_local_import_no_network(self):
        handler=object.__new__(AppHandler)
        handler.server=SimpleNamespace(sessions={},lock=threading.Lock(),proxy=None)
        replies=[]
        handler.send_json=lambda status,value:replies.append((status,value))
        with patch("ui_server.fetch_rendered",side_effect=AssertionError("network")):
            handler.import_html(page(*fixture()),URL)
        self.assertEqual(replies[-1][1]["message_count"],3)
        with self.assertRaises(ValueError): handler.import_html(SHELL,URL)
if __name__=="__main__": unittest.main()
