"""Offline regressions for HTTP-first ChatGPT shares and Windows browser fallback."""
import json
from pathlib import Path
from types import SimpleNamespace
import subprocess
import sys
import unittest
from unittest.mock import patch
from email.message import Message
from urllib.error import HTTPError

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from export_shares import ShareHTTPError, _fetch_public_share_html, embedded_share_data, fetch_rendered

URL = "https://chatgpt.com/share/01234567-89ab-cdef-0123-456789abcdef"
SHARE_ID = URL.rsplit("/", 1)[-1]


def embedded_fixture():
    values = [
        {"_1": 2}, "loaderData", {"_3": 4},
        "routes/share.$shareId.($action)",
        {"_5": 6, "_7": 11},
        "serverResponse", {"_8": 9}, "sharedConversationId", "data",
        {"_10": 12}, "linear_conversation", SHARE_ID, [],
    ]
    payload = json.dumps(values)
    point = len(payload) // 2
    script = "window.__reactRouterContext.streamController.enqueue("
    return ("<!doctype html><html><script>" + script + json.dumps(payload[:point]) + ");"
            + script + json.dumps(payload[point:]) + ");</script></html>")


class MockResponse:
    def __init__(self, html, url=URL):
        self.url = url
        self.headers = {"Content-Type": "text/html; charset=utf-8"}
        self.html = html
    def __enter__(self): return self
    def __exit__(self, *args): return None
    def read(self, amount): return self.html.encode("utf-8")[:amount]


class TestShareFetch(unittest.TestCase):
    def test_split_react_stream_is_decoded(self):
        _, route, data, nodes = embedded_share_data(embedded_fixture())
        self.assertEqual(route["sharedConversationId"], 11)
        self.assertEqual(data["linear_conversation"], 12)
        self.assertEqual(nodes, [])

    def test_http_first_works_without_browser(self):
        html = embedded_fixture()
        opener = SimpleNamespace(open=lambda request, timeout: MockResponse(html))
        with patch("export_shares.build_opener", return_value=opener), \
             patch("export_shares.find_browser", side_effect=AssertionError("browser selected")), \
             patch("export_shares.subprocess.run", side_effect=AssertionError("browser launched")):
            self.assertEqual(fetch_rendered(URL, None, None, 30, 1000), html)

    def test_direct_http_rejects_wrong_share_id(self):
        wrong = MockResponse(embedded_fixture(), url=URL.replace(SHARE_ID, "0"*36))
        opener = SimpleNamespace(open=lambda request, timeout: wrong)
        with patch("export_shares.build_opener", return_value=opener):
            self.assertIsNone(_fetch_public_share_html(URL, None, 30))

    def test_empty_headless_stdout_retries_with_simple_mode(self):
        first = subprocess.CompletedProcess([], 0, b"", b"")
        second = subprocess.CompletedProcess([], 0, embedded_fixture().encode("utf-8"), b"")
        with patch("export_shares._fetch_public_share_html", return_value=None), \
             patch("export_shares.find_browser", return_value="fake-chrome.exe"), \
             patch("export_shares.subprocess.run", side_effect=[first, second]) as runner:
            html = fetch_rendered(URL, None, None, 30, 1000)
        self.assertEqual(embedded_fixture(), html)
        self.assertIn("--headless=new", runner.call_args_list[0].args[0])
        self.assertIn("--headless", runner.call_args_list[1].args[0])
        self.assertFalse(any(x.startswith("--virtual-time-budget") for x in runner.call_args_list[1].args[0]))

    def test_nonempty_partial_html_retries(self):
        first = subprocess.CompletedProcess([], 0, b"<html>loading</html>", b"")
        second = subprocess.CompletedProcess([], 0, embedded_fixture().encode("utf-8"), b"")
        with patch("export_shares._fetch_public_share_html", return_value=None), \
             patch("export_shares.find_browser", return_value="fake-chrome.exe"), \
             patch("export_shares.subprocess.run", side_effect=[first, second]) as runner:
            self.assertEqual(fetch_rendered(URL, None, None, 30, 1000), embedded_fixture())
            self.assertEqual(runner.call_count, 2)

    def test_nonempty_partial_html_does_not_report_complete(self):
        partial = subprocess.CompletedProcess([], 0, b"<html>loading</html>", b"")
        with patch("export_shares._fetch_public_share_html", return_value=None), \
             patch("export_shares.find_browser", return_value="fake-chrome.exe"), \
             patch("export_shares.subprocess.run", return_value=partial):
            with self.assertRaisesRegex(RuntimeError, "stream chunks=0"):
                fetch_rendered(URL, None, None, 30, 1000)

    def test_stream_without_share_route_is_rejected(self):
        values = [{"_1": 2}, "loaderData", {}]
        html = "<script>window.__reactRouterContext.streamController.enqueue(" + json.dumps(json.dumps(values)) + ");</script>"
        with self.assertRaisesRegex(RuntimeError, "complete conversation payload absent"):
            embedded_share_data(html)

    def test_stream_spacing_and_global_this(self):
        html = embedded_fixture().replace("window.__reactRouterContext.streamController.enqueue(", 
                                          "globalThis . __reactRouterContext . streamController . enqueue ( ")
        self.assertEqual(embedded_share_data(html)[3], [])

    def test_wrong_browser_share_id_is_rejected(self):
        wrong = embedded_fixture().replace(SHARE_ID, "11234567-89ab-cdef-0123-456789abcdef")
        first = subprocess.CompletedProcess([], 0, wrong.encode("utf-8"), b"")
        second = subprocess.CompletedProcess([], 0, embedded_fixture().encode("utf-8"), b"")
        with patch("export_shares._fetch_public_share_html", return_value=None), \
             patch("export_shares.find_browser", return_value="fake-chrome.exe"), \
             patch("export_shares.subprocess.run", side_effect=[first, second]):
            self.assertEqual(fetch_rendered(URL, None, None, 30, 1000), embedded_fixture())

    def test_stream_controller_alias_and_newline_records(self):
        html = embedded_fixture().replace("window.__reactRouterContext.streamController", "ctx.streamController")
        self.assertEqual(embedded_share_data(html)[3], [])
        values = [ {"_1": 2}, "loaderData", {"_3": 4}, "routes/share", {"_5": 6, "_7": 11},
                   "serverResponse", {"_8": 9}, "sharedConversationId", "data", {"_10": 12},
                   "linear_conversation", SHARE_ID, [] ]
        html = "<script>ctx.streamController.enqueue(" + json.dumps(json.dumps(values) + "\nP1:[]\n") + ");</script>"
        self.assertEqual(embedded_share_data(html)[3], [])

    def test_explicit_partial_fallback_requires_matching_page_and_visible_messages(self):
        html = '<html><head><link rel="canonical" href="' + URL + '"></head><body><div data-message-author-role="user">Hello</div></body></html>'
        output = subprocess.CompletedProcess([], 0, html.encode(), b"")
        with patch("export_shares._fetch_public_share_html", return_value=None), \
             patch("export_shares.find_browser", return_value="fake-chrome.exe"), \
             patch("export_shares.subprocess.run", return_value=output) as runner:
            self.assertEqual(fetch_rendered(URL, None, None, 30, 1000, allow_partial=True), html)
            self.assertEqual(runner.call_count, 2)
            with self.assertRaises(RuntimeError):
                fetch_rendered(URL, None, None, 30, 1000)
        wrong = html.replace(SHARE_ID, "11234567-89ab-cdef-0123-456789abcdef")
        output = subprocess.CompletedProcess([], 0, wrong.encode(), b"")
        with patch("export_shares._fetch_public_share_html", return_value=None), \
             patch("export_shares.find_browser", return_value="fake-chrome.exe"), \
             patch("export_shares.subprocess.run", return_value=output):
            with self.assertRaises(RuntimeError):
                fetch_rendered(URL, None, None, 30, 1000, allow_partial=True)

    def test_all_browser_attempts_empty_gives_clear_error(self):
        empty = subprocess.CompletedProcess([], 0, b"", b"")
        with patch("export_shares._fetch_public_share_html", return_value=None), \
             patch("export_shares.find_browser", return_value="fake-chrome.exe"), \
             patch("export_shares.subprocess.run", return_value=empty):
            with self.assertRaisesRegex(RuntimeError, "HTML 0 字节"):
                fetch_rendered(URL, None, None, 30, 1000)


    def test_persistent_http_503_is_reported_after_bounded_retries(self):
        headers = Message()
        headers["Content-Type"] = "text/html"
        error = HTTPError(URL, 503, "Service Unavailable", headers, None)
        opener = SimpleNamespace(open=lambda request, timeout: (_ for _ in ()).throw(error))
        with patch("export_shares.build_opener", return_value=opener), \\
             patch("export_shares.time.sleep") as sleeper:
            with self.assertRaises(ShareHTTPError) as caught:
                _fetch_public_share_html(URL, None, 30)
        self.assertEqual(caught.exception.status, 503)
        self.assertEqual(sleeper.call_count, 2)

    def test_transient_http_503_then_valid_response_recovers(self):
        headers = Message()
        headers["Content-Type"] = "text/html"
        error = HTTPError(URL, 503, "Service Unavailable", headers, None)
        good = MockResponse(embedded_fixture())
        opener = SimpleNamespace(open=unittest.mock.Mock(side_effect=[error, good]))
        with patch("export_shares.build_opener", return_value=opener), \\
             patch("export_shares.time.sleep"):
            self.assertEqual(_fetch_public_share_html(URL, None, 30), embedded_fixture())
        self.assertEqual(opener.open.call_count, 2)

    def test_persistent_http_503_gets_one_browser_cross_check_and_clear_error(self):
        error = ShareHTTPError(503, "Server=cloudflare")
        page = b"<html><body><h1>503</h1>Unable to load details</body></html>"
        output = subprocess.CompletedProcess([], 0, page, b"")
        with patch("export_shares._fetch_public_share_html", side_effect=error), \\
             patch("export_shares.find_browser", return_value="fake-chrome.exe"), \\
             patch("export_shares.subprocess.run", return_value=output) as runner:
            with self.assertRaisesRegex(RuntimeError, "服务端暂时不可用.*HTTP 503"):
                fetch_rendered(URL, None, None, 30, 1000)
        self.assertEqual(runner.call_count, 1)



if __name__ == "__main__":
    unittest.main()
