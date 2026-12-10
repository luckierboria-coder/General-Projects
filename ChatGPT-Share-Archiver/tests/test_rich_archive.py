"""Public rich metadata regression tests. Synthetic records only."""
from pathlib import Path
import sys
import unittest
from unittest.mock import patch
import xml.etree.ElementTree as ET

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from rich_archive import rich_index, integrity_stats, embed_public_images, render_rich, image_url_allowed, literal_checklist
from html_export import build_html, render_markdown

SID = "01234567-89ab-cdef-0123-456789abcdef"
IMG = "https://images.openai.com/static-rsc-4/example.png"

def fixture():
    return {"kind": "chatgpt_octane_web_mobile", "conversation": {
        "sharedSource": {"id": SID}, "messages": [
            {"id": "m", "role": "assistant", "content": "Original", "reasoningSummary": "公开摘要 <script>",
             "source": {"dil": {"code": 'const items = __dilSafe(()=> short); __dil.jsx("button",{})',
                 "appData": {"opGenui": {"componentResults": {
                     "l": {"status": "resolved", "state": {"url": "https://example.com/", "title": "Link <b>"}},
                     "bad": {"status": "resolved", "state": {"url": "javascript:alert(1)", "title": "Bad"}},
                     "c": {"status": "resolved", "state": {"items": [{"url": "https://example.org/", "title": "Source"}]}},
                     "i": {"status": "resolved", "state": {"images": [{"content_url": IMG, "title": "Photo"}]}},
                     "pending": {"status": "pending"}
                 }}}}}}
        ]}, "transcript": {"rows": []}}

class RichTests(unittest.TestCase):
    def test_recovery_and_stats(self):
        index = rich_index(fixture())
        stats = integrity_stats(index)
        self.assertEqual((stats["links"], stats["citations"], stats["images"], stats["summaries"]), (1, 1, 1, 1))
        self.assertEqual(stats["unresolved"], 1)
        self.assertEqual(stats["controls"], 1)
        page = render_rich(index[SID]["m"])
        self.assertIn("Link &lt;b&gt;", page)
        self.assertIn("https://example.org/", page)
        self.assertIn("公开摘要 &lt;script&gt;", page)
        self.assertIn("图片未离线嵌入", page)
        self.assertNotIn("javascript:", page)
        self.assertNotIn("<script>", page)

    def test_bounded_image_embedding(self):
        index = rich_index(fixture())
        with patch("rich_archive._download_image", return_value=("image/png", b"example")) as fetch:
            cache = embed_public_images(index)
        self.assertEqual(fetch.call_count, 1)
        self.assertEqual(fetch.call_args.args[:2], (IMG, None))
        self.assertIn("data:image/png;base64,", render_rich(index[SID]["m"], cache))
        self.assertEqual(integrity_stats(index, cache)["embedded"], 1)
        for url in ["http://images.openai.com/static-rsc-4/a", "https://images.openai.com.evil.test/static-rsc-4/a",
                    "https://localhost/a", "https://images.openai.com:444/static-rsc-4/a", "https://images.openai.com/api"]:
            self.assertFalse(image_url_allowed(url))

    def test_static_checklist_only_literal(self):
        code = 'const items = __dilSafe(()=>([{name:"One",required:true},{name:"Two",required:false}]),undefined)'
        self.assertEqual(literal_checklist(code), [("One", True), ("Two", False)])
        self.assertEqual(literal_checklist(code.replace('"One"', 'dangerous()')), [])

    def test_html_keeps_original_and_rich(self):
        root = ET.Element("archive")
        conv = ET.SubElement(root, "conversation", {"share_id": SID})
        msg = ET.SubElement(conv, "message", {"id": "m", "role": "assistant", "index": "1"})
        ET.SubElement(msg, "text").text = "Original"
        html = build_html(root, fixture())
        self.assertIn("Original", html)
        self.assertIn("归档统计", html)
        self.assertIn("https://example.com/", html)
        self.assertIn("公开思考摘要", html)

    def test_math_plain_parentheses_and_inline_code(self):
        text = r"**Save Maps \(Continued\)** and \(x^2+y^2\) and " + chr(96) + r"\(x^2\)" + chr(96)
        html = render_markdown(text)
        self.assertIn("<strong>Save Maps (Continued)</strong>", html)
        self.assertEqual(html.count("<math "), 1)
        self.assertIn(r"<code>\(x^2\)</code>", html)

if __name__ == "__main__":
    unittest.main()
