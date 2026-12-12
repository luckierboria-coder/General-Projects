#!/usr/bin/env python3
"""Local browser UI for reading public ChatGPT shares and exporting HTML."""

import argparse
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from http.client import IncompleteRead
import json
from pathlib import Path
import re
import secrets
import sys
import threading
from urllib.parse import parse_qs, quote, urlparse
import xml.etree.ElementTree as ET

from export_shares import (add_share_conversation, add_payload_conversation, add_dom_conversation, ShareParser, add_codex_conversation, fetch_codex_snapshot,
                           fetch_rendered, is_codex_share, validated_url, embedded_share_data)
from html_export import build_html, backup_json, render_markdown, offline_markdown, export_bundle
from rich_archive import rich_index, render_rich, integrity_stats, static_message
from archive_import import read_backup, MAX_BACKUP_BYTES


def xml_archive():
    return ET.Element("chatgpt_share_archive", {
        "schema_version": "1",
        "retrieved_at_utc": datetime.now(timezone.utc).isoformat(),
        "scope": "public_share_user_visible_messages",
    })


def filename_part(value, limit):
    value = re.sub(r'[<>:"/\\|?*\x00-\x1f]', '_', str(value or ''))
    value = re.sub(r'\s+', ' ', value).strip(' .')[:limit].rstrip(' .')
    if not value:
        raise ValueError('项目名或聊天记录名不能为空。')
    if re.fullmatch(r'(?i)(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\..*)?', value):
        value = '_' + value
    return value


class AppServer(ThreadingHTTPServer):
    def __init__(self, address, archive_dir, browser, proxy):
        super().__init__(address, AppHandler)
        self.archive_dir = archive_dir
        self.browser = browser
        self.proxy = proxy
        self.csrf = secrets.token_urlsafe(32)
        self.sessions = {}
        self.lock = threading.Lock()
        asset_root = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parents[1]))
        self.page = (asset_root / "assets" / "chat-ui.html").read_text(encoding="utf-8")


class AppHandler(BaseHTTPRequestHandler):
    server: AppServer

    def log_message(self, format, *args):
        return

    def send_bytes(self, status, body, content_type, headers=None):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Security-Policy", "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'")
        for key, value in (headers or {}).items():
            self.send_header(key, value)
        self.end_headers()
        self.wfile.write(body)

    def send_json(self, status, data):
        self.send_bytes(status, json.dumps(data, ensure_ascii=False).encode("utf-8"), "application/json; charset=utf-8")

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/":
            body = self.server.page.replace("__LOCAL_CSRF_TOKEN__", self.server.csrf).encode("utf-8")
            self.send_bytes(200, body, "text/html; charset=utf-8")
        elif parsed.path == "/health":
            app_root = Path(sys.executable).resolve().parent if getattr(sys, "frozen", False) else Path(__file__).resolve().parents[1]
            self.send_json(200, {"app": "chatgpt-share-ui", "app_root": str(app_root), "ok": True})
        elif parsed.path == "/api/download":
            key = parse_qs(parsed.query).get("id", [""])[0]
            fmt = parse_qs(parsed.query).get("format", ["html"])[0]
            if fmt not in ("html", "json"):
                self.send_json(400, {"error": "不支持的下载格式。"})
                return
            with self.server.lock:
                record = self.server.sessions.get(key)
                file = record.get("file" if fmt == "html" else "backup") if record else None
            if file is None:
                self.send_json(404, {"error": "没有可下载的文件。"})
                return
            mime = "text/html; charset=utf-8" if fmt == "html" else "application/json; charset=utf-8"
            self.send_bytes(200, file.read_bytes(), mime, {
                "Content-Disposition": "attachment; filename*=UTF-8''" + quote(file.name)
            })
        else:
            self.send_json(404, {"error": "页面不存在。"})

    def do_POST(self):
        if self.headers.get("X-Local-Token") != self.server.csrf:
            self.send_json(403, {"error": "页面会话已失效，请刷新后重试。"})
            return
        try:
            size = int(self.headers.get("Content-Length", "0"))
            limit = MAX_BACKUP_BYTES if self.path in ("/api/import","/api/import-html") else 8192
            if size < 1 or size > limit:
                raise ValueError("请求长度无效")
            body = self.rfile.read(size)
            if len(body) != size:
                raise IncompleteRead(body, size-len(body))
            if self.path == "/api/import-html":
                self.import_html(body.decode("utf-8-sig"), self.headers.get("X-Share-Url",""))
                return
            data = json.loads(body)
            if not isinstance(data, dict):
                raise ValueError("请求格式无效")
            if self.path == "/api/load":
                self.load_chat(data)
            elif self.path == "/api/import":
                self.import_chat(data)
            elif self.path == "/api/export":
                self.export_chat(data)
            else:
                self.send_json(404, {"error": "接口不存在。"})
        except (ValueError, json.JSONDecodeError) as exc:
            self.send_json(400, {"error": str(exc)})
        except IncompleteRead:
            self.send_json(502, {"error": "HTTP 响应传输中断：未接收完整数据，请重试。"})
        except Exception as exc:
            self.send_json(502, {"error": f"读取失败：{exc}"})

    def load_chat(self, data):
        url, share_id = validated_url(str(data.get("url", "")).strip())
        root = xml_archive()
        if is_codex_share(url):
            payload = fetch_codex_snapshot(url, self.server.proxy, 100)
            count, missing, nodes, rendered = add_codex_conversation(root, url, payload)
            raw_source = {"kind": "codex_snapshot", "payload": payload}
        else:
            html = fetch_rendered(url, self.server.browser, self.server.proxy, 100, 12000, allow_partial=True)
            try:
                (count, missing, nodes, rendered), raw_source = add_share_conversation(root, url, html)
            except RuntimeError:
                count, missing = add_dom_conversation(root, url, share_id, html)
                nodes, rendered = 0, count
                parser = ShareParser()
                parser.feed(html)
                raw_source = {"kind": "chatgpt_rendered_dom_partial", "complete": False,
                              "messages": [m for m in parser.messages if m["text"] or m["images"]]}
        self.present_chat(root, raw_source, imported=False)

    def import_html(self, html, supplied_url=""):
        root=xml_archive()
        url=validated_url(supplied_url)[0] if supplied_url.strip() else None
        try:
            _, raw_source=add_share_conversation(root,url,html)
        except RuntimeError as exc:
            raise ValueError("本地 HTML 未包含可验证的完整公开会话："+str(exc)) from exc
        self.present_chat(root,raw_source,imported=True)

    def import_chat(self, data):
        root, raw_source, cached = read_backup(data, include_resources=True)
        if len(root.findall("conversation")) != 1:
            raise ValueError("界面仅支持单会话 JSON；多会话备份请使用命令行")
        self.present_chat(root, raw_source, imported=True, cached=cached)

    def present_chat(self, root, raw_source, imported=False, cached=None):
        cached=cached or {}
        conv = root.find("conversation")
        url = conv.get("source_url")
        count = len(conv.findall("message"))
        missing = int(conv.get("unembedded_attachment_count") or 0)
        nodes = int(conv.get("payload_node_count") or 0)
        rendered = int(conv.get("rendered_message_count") or 0)
        key = secrets.token_urlsafe(24)
        messages = []
        rich = rich_index(raw_source)
        message_rich = rich.get(conv.get("share_id"), {})
        for message in conv.findall("message"):
            record = message_rich.get(message.get("id"))
            static = static_message(record,cached)
            body = offline_markdown(message.findtext("text") or "",cached)
            if static:
                body = '<div class="archive-static">'+static[0]+'</div><details><summary>完整正文</summary>'+body+'</details>'+render_rich(record,cached,static_used=static[1])
            else:
                body += render_rich(record,cached)
            messages.append({
                "index": int(message.get("index")),
                "role": message.get("role"),
                "channel": message.get("channel"),
                "created_at_utc": message.get("created_at_utc"),
                "text": message.findtext("text") or "",
                "html": body,
                "attachments": [attachment.get("name") or attachment.get("mime_type") or "文件" for attachment in message.findall("./attachments/attachment")],
                "nontext_count": len(message.findall("nontext_part")),
            })
        with self.server.lock:
            self.server.sessions[key] = {"root": root, "raw_source": raw_source,
                                         "file": None, "backup": None, "exports": {}, "imported": imported, "cached":cached, "reports":{}}
            if len(self.server.sessions) > 10:
                oldest = next(iter(self.server.sessions))
                if oldest != key:
                    self.server.sessions.pop(oldest, None)
        self.send_json(200, {
            "id": key, "title": conv.get("title"), "source_url": url,
            "message_count": count, "unembedded_attachment_count": missing,
            "payload_node_count": nodes, "rendered_message_count": rendered,
            "source_type": "codex" if is_codex_share(url) else "chatgpt",
            "partial": conv.get("status") == "partial_rendered_dom",
            "messages": messages, "project_name": conv.get("project_name"), "imported": imported,
            "rich_stats": integrity_stats(rich,cached), "cached_images":len(cached),
        })

    def export_chat(self, data):
        key = str(data.get("id", ""))
        project = filename_part(data.get("project"), 60)
        with self.server.lock:
            record = self.server.sessions.get(key)
        if not record:
            self.send_json(404, {"error": "聊天已从内存中清除，请重新加载分享链接。"})
            return
        embed = data.get("embed_images", not record.get("imported", False)) is True
        export_key = (project, embed)
        if export_key not in record["exports"]:
            root = record["root"]
            conversation = root.find("conversation")
            title = filename_part(conversation.get("title") or "未命名聊天记录", 100)
            conversation.set("project_name", str(data.get("project", "")).strip())
            stem = f"{project}-{title}"
            self.server.archive_dir.mkdir(parents=True, exist_ok=True)
            page, data_json, report, cache=export_bundle(root,record.get("raw_source"),
                record.get("cached"),embed,getattr(self.server,"proxy",None))
            html=page.encode("utf-8")
            backup=data_json.encode("utf-8")
            for number in range(1, 10000):
                suffix = "" if number == 1 else f"-{number}"
                html_file = self.server.archive_dir / f"{stem}{suffix}.html"
                json_file = self.server.archive_dir / f"{stem}{suffix}.json"
                if html_file.exists() or json_file.exists():
                    continue
                try:
                    with html_file.open("xb") as stream:
                        stream.write(html)
                    try:
                        with json_file.open("xb") as stream:
                            stream.write(backup)
                    except Exception:
                        html_file.unlink(missing_ok=True)
                        raise
                    break
                except FileExistsError:
                    continue
            else:
                raise RuntimeError("同名文件过多，请更换项目名称。")
            with self.server.lock:
                record["file"] = html_file
                record["backup"] = json_file
                record["exports"][export_key] = (html_file, json_file)
                record["cached"]=cache
                record.setdefault("reports",{})[export_key]=report
        else:
            with self.server.lock:
                record["file"], record["backup"] = record["exports"][export_key]
        self.send_json(200, {
            "saved_path": str(record["file"]),
            "backup_path": str(record["backup"]),
            "download_url": f"/api/download?id={key}&format=html",
            "backup_download_url": f"/api/download?id={key}&format=json",
            "integrity_report":record.get("reports",{}).get(export_key),
        })


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8791)
    parser.add_argument("--proxy", default=None)
    parser.add_argument("--browser", default=None)
    app_root = Path(sys.executable).resolve().parent if getattr(sys, "frozen", False) else Path(__file__).resolve().parents[1]
    parser.add_argument("--archive-dir", type=Path, default=app_root / "chat_archives")
    args = parser.parse_args()
    server = AppServer((args.host, args.port), args.archive_dir.resolve(), args.browser, args.proxy)
    print(f"ChatGPT share UI: http://{args.host}:{args.port}/", flush=True)
    server.serve_forever(poll_interval=0.5)


if __name__ == "__main__":
    main()