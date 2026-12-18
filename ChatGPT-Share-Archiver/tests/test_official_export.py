import io
import json
import tempfile
import unittest
import zipfile

from official_export import import_export_zip


def sample_export():
    return [{
        "id": "conversation-001",
        "title": "Official export test",
        "mapping": {
            "root": {"id": "root", "parent": None, "children": ["u1"], "message": None},
            "u1": {"id": "u1", "parent": "root", "children": ["a1"], "message": {
                "id": "msg-u1", "author": {"role": "user"},
                "content": {"content_type": "text", "parts": ["Hello from export"]},
                "create_time": 1000
            }},
            "a1": {"id": "a1", "parent": "u1", "children": [], "message": {
                "id": "msg-a1", "author": {"role": "assistant"},
                "content": {"content_type": "text", "parts": ["Hello back"]},
                "create_time": 1001
            }}
        }
    }]


def make_zip(payload):
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("account/conversations.json", json.dumps(payload))
    buffer.seek(0)
    return buffer


class OfficialExportTests(unittest.TestCase):
    def test_import_official_zip_preserves_conversation_and_message_order(self):
        root, source = import_export_zip(make_zip(sample_export()))
        conversations = root.findall("conversation")
        self.assertEqual(len(conversations), 1)
        conv = conversations[0]
        self.assertEqual(conv.get("source"), "chatgpt_official_data_export")
        self.assertEqual(conv.get("message_count"), "2")
        messages = conv.findall("message")
        self.assertEqual([m.get("role") for m in messages], ["user", "assistant"])
        self.assertEqual([m.findtext("text") for m in messages],
                         ["Hello from export", "Hello back"])
        self.assertEqual(source["kind"], "chatgpt_official_data_export")
        self.assertEqual(len(source["sha256"]), 64)

    def test_rejects_invalid_zip(self):
        with self.assertRaisesRegex(ValueError, "不是有效的 ChatGPT 官方 ZIP"):
            import_export_zip(io.BytesIO(b"not a zip"))

    def test_rejects_missing_or_ambiguous_conversations_json(self):
        buffer = io.BytesIO()
        with zipfile.ZipFile(buffer, "w") as archive:
            archive.writestr("readme.txt", "no data")
        buffer.seek(0)
        with self.assertRaisesRegex(ValueError, "conversations.json"):
            import_export_zip(buffer)

    def test_keeps_multimodal_placeholder(self):
        payload = sample_export()
        payload[0]["mapping"]["u1"]["message"]["content"] = {
            "content_type": "multimodal", "parts": [{"asset_pointer": "file-service://opaque"}]
        }
        root, _ = import_export_zip(make_zip(payload))
        user = root.find("conversation/message")
        self.assertIn("非文本内容", user.findtext("text"))
        self.assertEqual(user.find("nontext_part").get("type"), "multimodal")


if __name__ == "__main__":
    unittest.main()
