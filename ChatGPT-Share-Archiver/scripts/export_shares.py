#!/usr/bin/env python3
"""Export public ChatGPT share histories to offline HTML (or legacy XML)."""

import argparse
from datetime import datetime, timezone
from html.parser import HTMLParser
from http.client import HTTPException, IncompleteRead
from pathlib import Path
import json
import re
import time
import shutil
import subprocess
import sys
import tempfile
from urllib.parse import urlparse
from urllib.error import HTTPError, URLError
from urllib.request import Request, ProxyHandler, build_opener
import xml.etree.ElementTree as ET

SHARE_PATH = re.compile(r"^/share/([0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12})/?$")
CODEX_PATH = re.compile(r"^/s/(cx_[0-9a-fA-F]{32})/?$")
MAX_SNAPSHOT_BYTES = 60 * 1024 * 1024
NETWORK_READ_ATTEMPTS = 3


def read_bounded_response(response, limit):
    """Discard truncated responses, including silent Content-Length mismatches."""
    raw = response.read(limit + 1)
    declared = response.headers.get("Content-Length")
    if declared and not response.headers.get("Transfer-Encoding"):
        try:
            expected = int(declared)
        except (TypeError, ValueError):
            expected = None
        if expected is not None and len(raw) <= limit and len(raw) < expected:
            raise IncompleteRead(raw, expected - len(raw))
    return raw
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"}
BLOCK = {"p", "br", "li", "pre", "blockquote", "h1", "h2", "h3", "h4", "h5", "h6", "tr"}
SKIP = {"svg", "button", "script", "style"}


def validated_url(value):
    """Return a canonical public share URL and ID; never accept arbitrary hosts."""
    parsed = urlparse(value.strip())
    if parsed.scheme != "https" or parsed.hostname not in {"chatgpt.com", "chat.openai.com"} or parsed.port not in (None, 443):
        raise ValueError("仅支持 https://chatgpt.com 的公开分享链接")
    if parsed.username or parsed.password:
        raise ValueError("分享链接不能包含用户名或密码")
    standard = SHARE_PATH.fullmatch(parsed.path)
    if standard:
        share_id = standard.group(1).lower()
        return f"https://chatgpt.com/share/{share_id}", share_id
    codex = CODEX_PATH.fullmatch(parsed.path)
    if codex:
        share_id = codex.group(1).lower()
        return f"https://chatgpt.com/s/{share_id}", share_id
    raise ValueError("链接格式不正确：支持 /share/<UUID> 或 /s/cx_<32位十六进制ID>")


def is_codex_share(url):
    return CODEX_PATH.fullmatch(urlparse(url).path) is not None


def fetch_codex_snapshot(url, proxy=None, timeout=90):
    """Read a public Codex snapshot using its JSON endpoint, not headless Chrome."""
    canonical, share_id = validated_url(url)
    if not is_codex_share(canonical):
        raise ValueError("不是 Codex 共享快照链接")
    api = f"https://chatgpt.com/backend-api/wham/shared_threads/{share_id}"
    proxies = {"https": proxy, "http": proxy} if proxy else None
    opener = build_opener(ProxyHandler(proxies))
    req = Request(api, headers={
        "Accept": "application/json",
        "User-Agent": "Mozilla/5.0 ChatGPT-Share-Archiver/1.1",
        "Referer": canonical,
    })
    try:
        for attempt in range(NETWORK_READ_ATTEMPTS):
            try:
                with opener.open(req, timeout=timeout) as response:
                    if not response.url.startswith("https://chatgpt.com/"):
                        raise RuntimeError("JSON 接口跳转到了非 ChatGPT 地址，已拒绝读取")
                    raw = read_bounded_response(response, MAX_SNAPSHOT_BYTES)
                break
            except HTTPError as exc:
                if exc.code == 408 or exc.code == 429 or 500 <= exc.code <= 599:
                    if attempt + 1 < NETWORK_READ_ATTEMPTS:
                        time.sleep(_retry_delay(getattr(exc, "headers", {}), attempt))
                        continue
                    summary = _http_error_summary(exc)
                    raise RuntimeError(f"Codex 快照接口持续 HTTP {exc.code}：{summary}") from None
                if exc.code in (401, 403):
                    raise RuntimeError(f"Codex 快照接口 HTTP {exc.code}：快照无公开访问权限、已失效或被网络验证拦截") from exc
                if exc.code == 404:
                    raise RuntimeError("Codex 快照 HTTP 404：分享已失效或链接 ID 不存在") from exc
                raise RuntimeError(f"Codex 快照接口 HTTP {exc.code}") from exc
            except (HTTPException, TimeoutError, ConnectionError):
                if attempt + 1 == NETWORK_READ_ATTEMPTS:
                    raise
    except (URLError, TimeoutError, OSError, HTTPException) as exc:
        raise RuntimeError(f"Codex 快照网络请求失败：{type(exc).__name__}；未接受不完整数据") from exc
    if len(raw) > MAX_SNAPSHOT_BYTES:
        raise RuntimeError("Codex 快照过大（超过 60 MB），已停止读取以保护内存")
    try:
        payload = json.loads(raw.decode("utf-8-sig"))
    except (UnicodeError, json.JSONDecodeError) as exc:
        raise RuntimeError("Codex 快照接口未返回有效 JSON；可能遇到登录页或反爬验证") from exc
    if not isinstance(payload, dict):
        raise RuntimeError("Codex 快照 JSON 根节点不是对象")
    return payload


def _snapshot_body(data):
    """Locate the v1 snapshot body without treating unrelated arrays as turns."""
    if not isinstance(data, dict):
        raise RuntimeError("Codex 快照 JSON 内容不是对象")
    version = data.get("version")
    if version not in (1, "1"):
        raise RuntimeError(f"不支持的 Codex 快照版本：{version!r}，目前仅支持 version=1")
    choices = [data]
    for key in ("snapshot", "thread", "data"):
        candidate = data.get(key)
        if isinstance(candidate, dict):
            choices.append(candidate)
            for nested in ("snapshot", "thread"):
                sub = candidate.get(nested)
                if isinstance(sub, dict):
                    choices.append(sub)
    for body in choices:
        if isinstance(body.get("turns"), list):
            turns = body["turns"]
            if not all(isinstance(turn, dict) and isinstance(turn.get("items"), list) for turn in turns):
                raise RuntimeError("Codex 快照 turns/items 结构不符合预期，拒绝导出不完整记录")
            return body, turns
    raise RuntimeError("Codex 快照缺少 turns/items；接口数据结构可能已更新")


def _snapshot_item_type(item):
    return str(item.get("type") or item.get("item_type") or item.get("kind") or "").replace("_", "").replace("-", "").lower()


def _message_text(item):
    """Extract only message-like content; full JSON is always kept separately."""
    def chunks(value, depth=0):
        if depth > 5 or value is None:
            return []
        if isinstance(value, str):
            return [value]
        if isinstance(value, list):
            result = []
            for part in value:
                result.extend(chunks(part, depth + 1))
            return result
        if isinstance(value, dict):
            # Avoid recursively interpreting filenames, ids, or opaque resource objects as prose.
            for key in ("text", "message", "content", "parts", "summary", "value"):
                candidate = value.get(key)
                if candidate is not None and not isinstance(candidate, (int, float, bool)):
                    return chunks(candidate, depth + 1)
        return []
    for key in ("text", "message", "content", "summary", "parts"):
        if key in item:
            result = [x for x in chunks(item[key]) if x.strip()]
            if result:
                return "\n".join(result)
    return ""


def _xml_safe(text):
    return "".join(ch for ch in text if ch in "\t\n\r" or 0x20 <= ord(ch) <= 0xD7FF or 0xE000 <= ord(ch) <= 0xFFFD or 0x10000 <= ord(ch) <= 0x10FFFF)


def add_codex_conversation(root, supplied_url, data):
    """Export visible Codex items and preserve the untouched snapshot in XML."""
    url, share_id = validated_url(supplied_url)
    if not is_codex_share(url):
        raise ValueError("不是 Codex 共享链接")
    body, turns = _snapshot_body(data)
    if not turns:
        raise RuntimeError("Codex 快照没有任何轮次")
    title = next((value for value in (
        body.get("title"), body.get("name"), data.get("title"), data.get("name"),
        (data.get("thread") or {}).get("title") if isinstance(data.get("thread"), dict) else None,
    ) if isinstance(value, str) and value.strip()), "Codex 共享记录")
    item = ET.SubElement(root, "conversation", {
        "share_id": share_id, "source_url": url, "title": _xml_safe(title),
        "source": "codex_shared_snapshot", "snapshot_version": "1",
        "snapshot_turn_count": str(len(turns)),
    })
    count = 0
    total_items = 0
    missing = 0
    for turn_index, turn in enumerate(turns, 1):
        for item_index, entry in enumerate(turn["items"], 1):
            total_items += 1
            # Some exported item entries wrap the actual item in an `item` key.
            payload = entry.get("item") if isinstance(entry.get("item"), dict) else entry
            kind = _snapshot_item_type(payload)
            role = ""
            channel = ""
            if kind in ("usermessage", "user", "inputmessage"):
                role = "user"
            elif kind in ("agentmessage", "assistantmessage", "assistant", "outputmessage"):
                role = "assistant"
            elif kind in ("agentreasoning", "reasoning", "reasoningsummary", "agentprogress", "progress", "planupdate"):
                role, channel = "assistant", "commentary"
            else:
                # Tools, diffs and unknown item kinds remain in original JSON.
                continue
            text = _message_text(payload)
            if not text:
                # Image-only messages still remain visible, with a placeholder.
                if kind in ("usermessage", "user", "inputmessage"):
                    text = "〔该轮消息包含非文本内容；详情见 XML 中的 codex_snapshot_json〕"
                else:
                    continue
            count += 1
            attrs = {"index": str(count), "role": role, "content_type": "text",
                     "turn_index": str(turn_index), "item_index": str(item_index),
                     "item_type": str(payload.get("type") or kind)}
            if payload.get("id") is not None:
                attrs["id"] = str(payload["id"])
            if channel:
                attrs["channel"] = channel
            when = payload.get("created_at") or payload.get("createdAt")
            if isinstance(when, (int, float)):
                when = iso_time(when)
            if isinstance(when, str):
                attrs["created_at_utc"] = when
            message_node = ET.SubElement(item, "message", attrs)
            ET.SubElement(message_node, "text", {"format": "markdown"}).text = _xml_safe(text)
    # Store exact snapshot values in JSON, not an attempted lossy reconstruction.
    # User-visible XML text excludes invalid XML control characters.
    ET.SubElement(item, "codex_snapshot_json", {"format": "json", "version": "1"}).text = _xml_safe(
        json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    item.set("message_count", str(count))
    item.set("snapshot_item_count", str(total_items))
    item.set("unembedded_attachment_count", str(missing))
    item.set("status", "snapshot_with_original_json")
    return count, missing, total_items, count


def find_browser(explicit):
    if explicit:
        path = Path(explicit)
        if not path.is_file():
            raise FileNotFoundError(f"browser not found: {path}")
        return str(path)
    candidates = [shutil.which(x) for x in ("chrome", "chromium", "msedge", "microsoft-edge")]
    if sys.platform == "win32":
        candidates += [
            r"C:\Program Files\Google\Chrome\Application\chrome.exe",
            r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
            r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        ]
    for candidate in candidates:
        if candidate and Path(candidate).is_file():
            return str(candidate)
    raise FileNotFoundError("Chrome/Chromium/Edge not found; pass --browser PATH")


class ShareHTTPError(RuntimeError):
    """A public-share HTTP failure, kept distinct from HTML/parser failures."""
    def __init__(self, status, summary):
        self.status = int(status)
        self.summary = summary
        super().__init__(f"公开分享页 HTTP {self.status}：{summary}")


def _http_error_summary(exc):
    """Return safe response metadata; never include cookies or response bodies."""
    headers = getattr(exc, "headers", {}) or {}
    allowed = (
        "Content-Type", "Server", "Date", "Retry-After", "CF-Ray",
        "X-Request-ID", "X-OpenAI-Request-ID", "Via",
    )
    metadata = []
    for name in allowed:
        value = headers.get(name) if hasattr(headers, "get") else None
        if value:
            value = re.sub(r"[\r\n\t]", " ", str(value))[:180]
            metadata.append(f"{name}={value}")
    try:
        body = exc.read(1024)
    except Exception:
        body = b""
    if body:
        import hashlib
        metadata.append(f"error_body_bytes_read={len(body)}")
        metadata.append(f"error_body_sha256_12={hashlib.sha256(body).hexdigest()[:12]}")
    return "; ".join(metadata) if metadata else "响应未提供可用诊断头"


def _retry_delay(headers, attempt):
    value = headers.get("Retry-After") if hasattr(headers, "get") else None
    try:
        return min(2.0, max(0.0, float(value)))
    except (TypeError, ValueError):
        return min(1.0, 0.25 * (2 ** attempt))


def _fetch_public_share_html(url, proxy, timeout):
    """Fetch and validate a public share; surface persistent HTTP 5xx distinctly."""
    canonical, share_id = validated_url(url)
    proxies = {"https": proxy, "http": proxy} if proxy else None
    opener = build_opener(ProxyHandler(proxies))
    request = Request(canonical, headers={
        "Accept": "text/html,application/xhtml+xml",
        "Accept-Language": "en-US,en;q=0.9",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36",
    })
    for attempt in range(NETWORK_READ_ATTEMPTS):
        try:
            with opener.open(request, timeout=min(timeout, 30)) as response:
                final = urlparse(response.url)
                if final.scheme != "https" or final.hostname != "chatgpt.com" or final.path.rstrip("/") != f"/share/{share_id}":
                    return None
                if "text/html" not in response.headers.get("Content-Type", "").lower():
                    return None
                html_bytes = read_bounded_response(response, MAX_SNAPSHOT_BYTES)
            break
        except HTTPError as exc:
            if exc.code == 408 or exc.code == 429 or 500 <= exc.code <= 599:
                if attempt + 1 < NETWORK_READ_ATTEMPTS:
                    time.sleep(_retry_delay(getattr(exc, "headers", {}), attempt))
                    continue
                raise ShareHTTPError(exc.code, _http_error_summary(exc)) from None
            # Non-transient HTTP responses may differ between urllib and a real browser.
            return None
        except (HTTPException, TimeoutError, ConnectionError):
            if attempt + 1 == NETWORK_READ_ATTEMPTS:
                return None
        except (URLError, OSError):
            return None
    if len(html_bytes) > MAX_SNAPSHOT_BYTES:
        return None
    html = html_bytes.decode("utf-8-sig", errors="replace")
    try:
        if validate_share_html(html, share_id):
            return html
    except (RuntimeError, KeyError, IndexError, TypeError, ValueError):
        pass
    return None


def _share_error_page_hint(html):
    """Identify common server-generated share error shells without parsing chat data."""
    sample = html[:250000].lower()
    if "failedentity" in sample and ("503" in sample or "service unavailable" in sample):
        return "页面包含 failedEntity/503 服务端错误标记"
    if "503" in sample and ("无法加载详细信息" in sample or "service unavailable" in sample):
        return "页面呈现 HTTP 503 错误页"
    if "无法加载详细信息" in sample:
        return "页面显示“无法加载详细信息”"
    if "service unavailable" in sample:
        return "页面包含 Service Unavailable"
    return ""


def fetch_rendered(url, browser, proxy, timeout, virtual_time, allow_partial=False):
    url, expected_id = validated_url(url)
    http_failure = None
    try:
        direct = _fetch_public_share_html(url, proxy, timeout)
        if direct is not None:
            return direct
    except ShareHTTPError as exc:
        http_failure = exc

    browser = find_browser(browser)
    diagnostics = []
    if http_failure:
        diagnostics.append(f"直接 HTTPS：{http_failure}")
    partial = None
    # When the direct endpoint repeatedly returns 429/5xx, use one browser
    # attempt as an independent check; do not launch multiple identical retries.
    attempts = [("--headless=new", virtual_time)] if http_failure else [
        ("--headless=new", virtual_time), ("--headless", None)
    ]
    mobile_shell = False
    for mode, settle in attempts:
        if settle == "extended":
            settle = max(30000, virtual_time)
            if not mobile_shell:
                continue
        # Chrome/Edge Crashpad can keep profile files locked after process
        # exit. Do not let cleanup of an ephemeral diagnostics file mask
        # the actual scrape result.
        with tempfile.TemporaryDirectory(prefix="chatgpt-share-", ignore_cleanup_errors=True) as profile:
            command = [
                browser, mode, "--disable-gpu", "--no-first-run",
                "--no-default-browser-check", "--disable-extensions",
                "--disable-sync", "--disable-component-update",
                f"--user-data-dir={profile}", "--dump-dom",
            ]
            if settle is not None:
                command.append(f"--virtual-time-budget={settle}")
            if proxy:
                command.append(f"--proxy-server={proxy}")
            command.append(url)
            flags = subprocess.CREATE_NO_WINDOW if sys.platform == "win32" else 0
            try:
                result = subprocess.run(
                    command, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                    timeout=timeout, creationflags=flags, check=False,
                )
            except subprocess.TimeoutExpired:
                diagnostics.append(f"{mode}: 超时 {timeout}s")
                continue
            if result.returncode == 0 and result.stdout.strip():
                html = result.stdout.decode("utf-8", errors="replace")
                error_hint = _share_error_page_hint(html)
                if error_hint:
                    diagnostics.append(f"{mode}: {error_hint}（HTML {len(result.stdout)} 字节）")
                    continue
                try:
                    if not validate_share_html(html, expected_id):
                        diagnostics.append(f"{mode}: HTML {len(result.stdout)} 字节，分享 ID 不匹配")
                        continue
                    return html
                except (RuntimeError, KeyError, IndexError, TypeError, ValueError):
                    if "__WEB_MOBILE_DATA__" in html and not mobile_shell:
                        mobile_shell = True
                        attempts.append(("--headless=new", "extended"))
                    diagnostics.append(
                        f"{mode}: HTML {len(result.stdout)} 字节，"
                        f"React Router stream chunks={sum(1 for _ in STREAM_CHUNK.finditer(html))}，"
                        f"新版页面诊断：{mobile_page_diagnostics(html)}"
                    )
                    # Only retain a partial DOM for an explicitly requested CLI
                    # fallback, and only when it identifies the requested share.
                    if allow_partial:
                        parser = ShareParser()
                        parser.feed(html)
                        visible = [m for m in parser.messages if m["text"] or m["images"]]
                        diagnostics.append(f"{mode}: 可见消息 {len(visible)} 条，页面身份标记={'存在' if parser.canonical else '缺失'}")
                        try:
                            if validated_url(parser.canonical)[1] == expected_id and visible:
                                if partial is None or len(visible) > partial[0]:
                                    partial = (len(visible), html)
                        except (ValueError, TypeError, AttributeError):
                            pass
                    continue
            diagnostics.append(f"{mode}: 退出码 {result.returncode}，HTML {len(result.stdout)} 字节")
    if partial is not None:
        return partial[1]
    if http_failure:
        raise RuntimeError(
            "分享服务端暂时不可用：公开 HTTPS 请求连续返回 HTTP "
            + str(http_failure.status) + "；已完成有限重试，并进行一次浏览器交叉检查。"
            + "这不是 HTML 解析器错误；请稍后重试，或确认同一链接在普通浏览器中的 HTTP 状态。"
            + "诊断：" + "；".join(diagnostics)
        )
    raise RuntimeError(
        "未能读取分享页：直接请求与 Chrome/Edge 均未获得完整对话数据。"
        "请确认分享链接可公开打开，并检查代理；若页面可打开，可能是网站数据格式变更。"
        "如果普通浏览器可正常查看，请保存公开分享页 HTML，再使用「打开分享页 HTML」导入。"
        "浏览器诊断：" + "；".join(diagnostics)
    )


class ShareParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.messages = []
        self.title = ""
        self.canonical = ""
        self.in_title = False
        self.current = None
        self.div_depth = 0
        self.skip_depth = 0

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "title":
            self.in_title = True
        if tag == "link" and attrs.get("rel") == "canonical":
            self.canonical = attrs.get("href", "")
        if tag == "meta" and attrs.get("property") == "og:url" and not self.canonical:
            self.canonical = attrs.get("content", "")
        if self.current is None:
            if tag == "div" and attrs.get("data-message-author-role") in {"user", "assistant"}:
                self.current = {
                    "role": attrs["data-message-author-role"],
                    "id": attrs.get("data-message-id", ""),
                    "model": attrs.get("data-message-model-slug", ""),
                    "parts": [], "links": [], "images": [],
                }
                self.div_depth = 1
            return
        if tag == "div":
            self.div_depth += 1
        if tag in SKIP:
            self.skip_depth += 1
        if self.skip_depth:
            return
        if tag in BLOCK:
            self.current["parts"].append("\n")
        if tag == "a" and attrs.get("href"):
            self.current["links"].append(attrs["href"])
        if tag == "img":
            self.current["images"].append({"src": attrs.get("src", ""), "alt": attrs.get("alt", "")})

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in VOID:
            self.handle_endtag(tag)

    def handle_endtag(self, tag):
        if tag == "title":
            self.in_title = False
        if self.current is None:
            return
        if tag in SKIP and self.skip_depth:
            self.skip_depth -= 1
        if tag == "div":
            self.div_depth -= 1
            if self.div_depth == 0:
                text = "".join(self.current.pop("parts"))
                text = re.sub(r"[ \t]+\n", "\n", text)
                text = re.sub(r"\n{3,}", "\n\n", text).strip()
                self.current["text"] = text
                self.messages.append(self.current)
                self.current = None

    def handle_data(self, data):
        if self.in_title:
            self.title += data
        if self.current is not None and not self.skip_depth:
            self.current["parts"].append(data)


def add_dom_conversation(root, url, share_id, html):
    parser = ShareParser()
    parser.feed(html)
    parser.messages = [m for m in parser.messages if m["text"] or m["images"]]
    if not parser.messages:
        raise RuntimeError("share page rendered no user/assistant messages")
    if not parser.canonical:
        raise RuntimeError("页面缺少可验证的分享地址，拒绝部分归档")
    if parser.canonical:
        canonical, canonical_id = validated_url(parser.canonical)
        if canonical_id != share_id:
            raise RuntimeError(f"canonical share ID mismatch: {canonical}")
    item = ET.SubElement(root, "conversation", {
        "share_id": share_id, "source_url": url,
        "title": parser.title.strip(), "message_count": str(len(parser.messages)),
        "source": "rendered_dom", "rendered_message_count": str(len(parser.messages)),
    })
    unembedded = 0
    for index, message in enumerate(parser.messages, 1):
        node = ET.SubElement(item, "message", {
            "index": str(index), "role": message["role"], "id": message["id"],
        })
        if message["model"]:
            node.set("model", message["model"])
        ET.SubElement(node, "text", {"format": "plain"}).text = message["text"]
        if message["links"]:
            refs = ET.SubElement(node, "links")
            for href in dict.fromkeys(message["links"]):
                ET.SubElement(refs, "link", {"href": href})
        markers = re.findall(r"Uploaded an? (?:file|image)", message["text"])
        if markers or message["images"]:
            attachments = ET.SubElement(node, "attachments")
            for marker in markers:
                ET.SubElement(attachments, "attachment", {"type": marker.split()[-1], "embedded": "false"})
                unembedded += 1
            for image in message["images"]:
                ET.SubElement(attachments, "image", {"src": image["src"], "alt": image["alt"], "embedded": "false"})
                unembedded += 1
    item.set("unembedded_attachment_count", str(unembedded))
    item.set("status", "partial_rendered_dom")
    return len(parser.messages), unembedded


STREAM_CHUNK = re.compile(
    r'\bstreamController\s*\.\s*enqueue\s*\(\s*("(?:\\.|[^"\\])*")\s*\)',
    re.DOTALL,
)


class RefView:
    """Read React Router's indexed JSON payload without expanding the whole graph."""

    def __init__(self, values):
        self.values = values

    def scalar(self, ref):
        if not isinstance(ref, int) or ref < 0:
            return None
        return self.values[ref]

    def obj(self, ref):
        raw = self.scalar(ref)
        if not isinstance(raw, dict):
            return {}
        return {self.values[int(k[1:])]: value for k, value in raw.items() if k.startswith("_")}

    def expand(self, ref, ancestors=None):
        if not isinstance(ref, int) or ref < 0:
            return None
        if ancestors is None:
            ancestors = set()
        if ref in ancestors:
            return {"circular_ref": ref}
        raw = self.values[ref]
        if isinstance(raw, (str, float, bool)) or raw is None:
            return raw
        if isinstance(raw, int):
            return raw
        ancestors = ancestors | {ref}
        if isinstance(raw, list):
            return [self.expand(item, ancestors) for item in raw]
        if isinstance(raw, dict):
            return {key: self.expand(value, ancestors) for key, value in self.obj(ref).items()}
        return str(raw)


def embedded_share_data(html):
    chunks = []
    for match in STREAM_CHUNK.finditer(html):
        try:
            chunks.append(json.loads(match.group(1)))
        except (ValueError, TypeError, json.JSONDecodeError):
            continue
    # Accept both one complete enqueue chunk and a payload split across
    # multiple chunks; don't mistake incomplete chunks for missing content.
    for chunk in (["".join(chunks)] if len(chunks) > 1 else []) + chunks:
        try:
            # Turbo-stream can carry additional newline-delimited records.
            # Decode only the initial graph, and never evaluate page JavaScript.
            values, end = json.JSONDecoder().raw_decode(chunk.lstrip())
            rest = chunk.lstrip()[end:]
            if rest.strip() and not rest.startswith(("\n", "\r\n")):
                continue
            if not isinstance(values, list):
                continue
            view = RefView(values)
            loader = view.obj(view.obj(0)["loaderData"])
            # Do not assume that the first share route contains the payload.
            # Layout routes may precede the actual conversation loader.
            for key, route_ref in loader.items():
                if not isinstance(key, str) or not key.startswith("routes/share"):
                    continue
                try:
                    route = view.obj(route_ref)
                    share_id = view.scalar(route["sharedConversationId"])
                    if not isinstance(share_id, str):
                        continue
                    server = view.obj(route["serverResponse"])
                    data = view.obj(server["data"])
                    nodes = view.scalar(data["linear_conversation"])
                    if isinstance(nodes, list):
                        return view, route, data, nodes
                except (KeyError, IndexError, ValueError, TypeError):
                    continue
        except (KeyError, IndexError, ValueError, TypeError):
            continue
    raise RuntimeError("complete conversation payload absent; page may be partial or the site format changed")



class MobileShareParser(HTMLParser):
    """Extract only the public transcript JSON, never execute page scripts."""
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.settled = None
        self.scripts = {}
        self.active = None
        self.parts = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "html":
            self.settled = attrs.get("data-conversation-state-settled")
        if tag == "script" and attrs.get("type") == "application/json":
            key = attrs.get("id")
            if key in ("__WEB_MOBILE_DATA__", "octane-conversation-transcript"):
                if key in self.scripts:
                    raise RuntimeError("duplicate mobile conversation JSON")
                self.active = key
                self.parts = []

    def handle_data(self, data):
        if self.active:
            self.parts.append(data)

    def handle_endtag(self, tag):
        if tag == "script" and self.active:
            self.scripts[self.active] = "".join(self.parts)
            self.active = None


def mobile_page_diagnostics(html):
    """Only report structural metadata, never dump page contents or auth data."""
    p = MobileShareParser()
    try:
        p.feed(html)
    except (RuntimeError, ValueError):
        return "JSON 标记重复或 HTML 解析失败"
    if "__WEB_MOBILE_DATA__" not in p.scripts:
        return "未找到实际 __WEB_MOBILE_DATA__ JSON 脚本"
    parts = ["settled="+str(p.settled if p.settled in ("complete","pending","loading","error") else "缺失/未知")]
    try:
        data = json.loads(p.scripts["__WEB_MOBILE_DATA__"])
    except (ValueError, TypeError):
        return "主 JSON 无法解析"
    if not isinstance(data, dict):
        return "主 JSON 根节点不是对象"
    conv = data.get("conversation")
    parts.append("协议="+("2" if str(data.get("conversationSourceProtocol"))=="2" else "缺失/其他"))
    parts.append("canonicalPath="+("存在" if isinstance(data.get("canonicalPath"),str) else "缺失"))
    if isinstance(conv,dict):
        msgs = conv.get("messages")
        parts.append("消息数组="+(str(len(msgs)) if isinstance(msgs,list) else "缺失"))
    else:
        parts.append("conversation=缺失或空")
    raw = p.scripts.get("octane-conversation-transcript")
    if raw is None:
        parts.append("transcript 脚本缺失")
    else:
        try:
            tr=json.loads(raw)
            if isinstance(tr,dict):
                parts.append("streaming="+("false" if tr.get("streaming") is False else "true/未知"))
                rows=tr.get("rows")
                parts.append("transcript rows="+(str(len(rows)) if isinstance(rows,list) else "缺失"))
            else:
                parts.append("transcript 根节点无效")
        except (ValueError,TypeError):
            parts.append("transcript JSON 无法解析")
    return "，".join(parts)

class ViewSourceParser(HTMLParser):
    """Recover Chrome/Edge view-source saved tables without executing scripts."""
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.active=False
        self.lines=[]
        self.chunks=[]
    def handle_starttag(self,tag,attrs):
        if tag=="td" and "line-content" in dict(attrs).get("class","").split():
            self.active=True
            self.chunks=[]
    def handle_data(self,data):
        if self.active: self.chunks.append(data)
    def handle_endtag(self,tag):
        if self.active and tag=="td":
            self.lines.append("".join(self.chunks))
            self.active=False

def normalize_saved_share_html(html):
    if "line-content" not in html or "view-source" not in html:
        return html
    parser=ViewSourceParser()
    parser.feed(html)
    candidate="\n".join(parser.lines)
    if candidate and ("__WEB_MOBILE_DATA__" in candidate or "streamController" in candidate):
        return candidate
    return html

def mobile_share_data(html, expected_id=None):
    """Return the validated Octane conversation and transcript, or None for legacy HTML."""
    if "__WEB_MOBILE_DATA__" not in html:
        return None
    parser = MobileShareParser()
    parser.feed(html)
    if "__WEB_MOBILE_DATA__" not in parser.scripts:
        return None
    try:
        data = json.loads(parser.scripts["__WEB_MOBILE_DATA__"])
        transcript = json.loads(parser.scripts["octane-conversation-transcript"])
        conv = data["conversation"]
        path = data["canonicalPath"]
        url, share_id = validated_url("https://chatgpt.com" + path)
        if is_codex_share(url) or (expected_id is not None and share_id != expected_id):
            raise ValueError("share ID mismatch")
        if parser.settled != "complete" or transcript.get("streaming") is not False:
            raise ValueError("mobile document not settled")
        if str(data["conversationSourceProtocol"]) != "2":
            raise ValueError("unsupported mobile conversation protocol")
        if conv["sharedSource"]["id"] != share_id or conv["sharedContent"]["canonicalPath"] != path:
            raise ValueError("share identity mismatch")
        msgs, rows = conv["messages"], transcript["rows"]
        if not isinstance(msgs, list) or not msgs or not isinstance(rows, list) or len(msgs) != len(rows):
            raise ValueError("missing transcript rows")
        if not isinstance(conv["title"], str):
            raise ValueError("invalid conversation title")
        ids = set()
        user_count = 0
        for msg, row in zip(msgs, rows):
            mid, role = msg["id"], msg["role"]
            if not isinstance(mid, str) or not mid or mid in ids or role not in ("user", "assistant"):
                raise ValueError("invalid or duplicate message")
            if row["key"] != mid or row["frame"]["id"] != mid or row["frame"]["role"] != role:
                raise ValueError("transcript order or identity mismatch")
            if not isinstance(msg["content"], str):
                raise ValueError("invalid message content")
            if role == "assistant":
                source = msg["source"]
                if source["status"] != "complete" or source["messageId"] != mid or source["publicShareId"] != share_id:
                    raise ValueError("assistant source not complete")
            else:
                user_count += 1
            ids.add(mid)
        if conv["userMessageCount"] != user_count or conv["sharedContent"]["lastMessageId"] != msgs[-1]["id"]:
            raise ValueError("conversation count or last message mismatch")
        return url, share_id, conv, transcript
    except (KeyError, IndexError, TypeError, ValueError, AttributeError) as exc:
        reason = str(exc) if isinstance(exc,ValueError) and str(exc) in {
            "share ID mismatch","mobile document not settled","unsupported mobile conversation protocol",
            "share identity mismatch","missing transcript rows","invalid conversation title",
            "invalid or duplicate message","transcript order or identity mismatch","invalid message content",
            "assistant source not complete","conversation count or last message mismatch"} else type(exc).__name__
        raise RuntimeError("新版分享页 JSON 未通过完整性检查："+reason+"；"+mobile_page_diagnostics(html)) from None


def add_mobile_conversation(root, parsed):
    url, share_id, conv, transcript = parsed
    msgs = conv["messages"]
    item = ET.SubElement(root, "conversation", {
        "share_id": share_id, "source_url": url, "title": conv["title"],
        "source": "octane_web_mobile", "status": "payload_text",
        "payload_node_count": str(len(msgs)), "rendered_message_count": str(len(transcript["rows"])),
        "message_count": str(len(msgs)),
    })
    missing = 0
    for index, msg in enumerate(msgs, 1):
        attrs = {"index": str(index), "id": msg["id"], "role": msg["role"]}
        out = ET.SubElement(item, "message", attrs)
        source = msg.get("source", {})
        text = source.get("markdown") or msg["content"]
        ET.SubElement(out, "text", {"format": "markdown"}).text = text
        uploads = msg.get("maskedUploads", [])
        if isinstance(uploads, list) and uploads:
            group = ET.SubElement(out, "attachments")
            for upload in uploads:
                ET.SubElement(group, "attachment", {"name": upload if isinstance(upload, str) else "未公开附件", "embedded": "false"})
                missing += 1
    item.set("unembedded_attachment_count", str(missing))
    return len(msgs), missing, len(msgs), len(transcript["rows"])


def validate_share_html(html, expected_id):
    mobile = mobile_share_data(html, expected_id)
    if mobile is not None:
        return True
    view, route, _, _ = embedded_share_data(html)
    return view.scalar(route["sharedConversationId"]) == expected_id


def add_share_conversation(root, supplied_url, html):
    html = normalize_saved_share_html(html)
    expected_id = validated_url(supplied_url)[1] if supplied_url else None
    mobile = mobile_share_data(html, expected_id)
    if mobile is not None:
        counts = add_mobile_conversation(root, mobile)
        # Do not archive unrelated auth/session/analytics state or executable page scripts.
        return counts, {"kind": "chatgpt_octane_web_mobile", "conversation": mobile[2], "transcript": mobile[3]}
    counts = add_payload_conversation(root, supplied_url, html)
    view, _, _, _ = embedded_share_data(html)
    return counts, {"kind": "chatgpt_react_router_indexed", "values": view.values}


def iso_time(value):
    if not isinstance(value, (int, float)) or not value:
        return None
    try:
        return datetime.fromtimestamp(value, timezone.utc).isoformat()
    except (OverflowError, OSError, ValueError):
        return None


def add_payload_conversation(root, supplied_url, html):
    view, route, data, nodes = embedded_share_data(html)
    share_id = view.scalar(route["sharedConversationId"])
    url, expected_id = validated_url(supplied_url) if supplied_url else (
        f"https://chatgpt.com/share/{share_id}", share_id
    )
    if share_id != expected_id:
        raise RuntimeError(f"share ID mismatch: page={share_id} requested={expected_id}")
    visible_parser = ShareParser()
    visible_parser.feed(html)
    item = ET.SubElement(root, "conversation", {
        "share_id": share_id, "source_url": url,
        "title": str(view.scalar(data["title"])),
        "payload_node_count": str(len(nodes)),
        "rendered_message_count": str(len(visible_parser.messages)),
        "source": "embedded_share_payload",
    })
    unembedded = 0
    for node_ref in nodes:
        node = view.obj(node_ref)
        message_ref = node.get("message", -1)
        if message_ref < 0:
            continue
        message = view.obj(message_ref)
        author = view.obj(message.get("author", -1))
        role = view.scalar(author.get("role", -1))
        channel = view.scalar(message.get("channel", -1))
        recipient = view.scalar(message.get("recipient", -1))
        content = view.obj(message.get("content", -1))
        content_type = view.scalar(content.get("content_type", -1))
        metadata = view.obj(message.get("metadata", -1))
        hidden = view.scalar(metadata.get("is_visually_hidden_from_conversation", -1))
        redacted = view.scalar(metadata.get("is_redacted", -1))
        if hidden or redacted or recipient not in (None, "all"):
            continue
        if role == "user":
            pass
        elif role == "assistant" and channel in (None, "final", "commentary"):
            pass
        else:
            continue
        if content_type not in ("text", "multimodal_text"):
            continue
        attrs = {
            "index": str(len(item.findall("message")) + 1),
            "role": role,
            "id": str(view.scalar(message.get("id", -1)) or ""),
            "content_type": content_type,
        }
        if channel:
            attrs["channel"] = channel
        created = iso_time(view.scalar(message.get("create_time", -1)))
        if created:
            attrs["created_at_utc"] = created
        out = ET.SubElement(item, "message", attrs)
        parts_ref = content.get("parts", -1)
        parts = view.scalar(parts_ref)
        text_parts = []
        if isinstance(parts, list):
            for part_index, part_ref in enumerate(parts, 1):
                part = view.expand(part_ref)
                if isinstance(part, str):
                    text_parts.append(part)
                elif part is not None:
                    ET.SubElement(out, "nontext_part", {
                        "index": str(part_index), "embedded": "false"
                    }).text = json.dumps(part, ensure_ascii=False, separators=(",", ":"))
                    unembedded += 1
        ET.SubElement(out, "text", {"format": "markdown"}).text = "\n".join(text_parts)
        attachments_ref = metadata.get("attachments", -1)
        attachments = view.scalar(attachments_ref)
        if isinstance(attachments, list) and attachments:
            group = ET.SubElement(out, "attachments")
            for attachment_ref in attachments:
                detail = view.obj(attachment_ref)
                fields = {
                    key: str(view.scalar(detail[key]))
                    for key in ("id", "name", "mime_type", "size")
                    if key in detail and view.scalar(detail[key]) is not None
                }
                fields["embedded"] = "false"
                ET.SubElement(group, "attachment", fields)
                unembedded += 1
    count = len(item.findall("message"))
    if not count:
        root.remove(item)
        raise RuntimeError("payload contained no user-visible messages")
    item.set("message_count", str(count))
    item.set("unembedded_attachment_count", str(unembedded))
    item.set("status", "payload_text_with_unembedded_attachments" if unembedded else "payload_text")
    return count, unembedded, len(nodes), len(visible_parser.messages)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("urls", nargs="*", help="Public ChatGPT share URLs")
    ap.add_argument("--html-file", action="append", type=Path, default=[], help="Saved share-page HTML for offline extraction; repeat for multiple pages")
    ap.add_argument("--json-file", action="append", type=Path, default=[], help="Saved Codex snapshot JSON; must contain source_url or specify --source-url")
    ap.add_argument("--source-url", help="Public Codex /s/cx_... URL matching --json-file")
    ap.add_argument("--output", type=Path, help="Destination HTML file; defaults to a timestamped local chat_archives file")
    ap.add_argument("--format", choices=("html", "xml", "json"), default="html", help="Output format, default html")
    ap.add_argument("--allow-dom-fallback", action="store_true", help="Export visibly rendered messages when the full payload is absent; marks the result partial")
    ap.add_argument("--browser", help="Chrome/Chromium/Edge executable")
    ap.add_argument("--proxy", help="Optional browser proxy URL")
    ap.add_argument("--embed-images", action="store_true", help="Enable public image retrieval for offline JSON re-export")
    ap.add_argument("--timeout", type=int, default=90, help="Seconds per page")
    ap.add_argument("--virtual-time", type=int, default=12000, help="Browser page settling time in ms")
    args = ap.parse_args()
    if not args.urls and not args.html_file and not args.json_file:
        ap.error("provide at least one share URL or --html-file")
    if args.output is None:
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
        local_dir = Path(__file__).resolve().parents[1] / "chat_archives"
        extension = "html" if args.format == "html" else args.format
        args.output = local_dir / f"chatgpt-share-{stamp}.{extension}"
    if args.output.exists():
        ap.error(f"output exists; choose a new path to preserve the earlier archive: {args.output}")
    browser = args.browser  # Browser is resolved only when HTTP-first retrieval needs a fallback.
    root = ET.Element("chatgpt_share_archive", {
        "schema_version": "1", "retrieved_at_utc": datetime.now(timezone.utc).isoformat(),
        "scope": "public_share_user_visible_messages",
    })
    failures = 0
    raw_sources = []
    cached_resources = {}
    sources = [(url, None, None) for url in args.urls] + [(None, file, None) for file in args.html_file] + [(None, None, file) for file in args.json_file]
    for supplied, file, json_file in sources:
        try:
            url = validated_url(supplied)[0] if supplied else None
            if json_file or (url and is_codex_share(url)):
                if json_file:
                    from archive_integrity import MAX_BACKUP_BYTES
                    if json_file.stat().st_size > MAX_BACKUP_BYTES:
                        raise ValueError("JSON 文件超过导入大小限制")
                payload = json.loads(json_file.read_text(encoding="utf-8-sig")) if json_file else fetch_codex_snapshot(url, args.proxy, args.timeout)
                if json_file and isinstance(payload, dict) and payload.get("format") == "chatgpt-share-archiver":
                    from archive_import import read_backup
                    recovered, saved, cached = read_backup(payload, include_resources=True)
                    from archive_integrity import resource_store
                    merged = dict(cached_resources)
                    for k,v in cached.items():
                        if k in merged and merged[k]!=v:
                            raise ValueError("同一图片引用内容不一致，请分别导出")
                        merged[k]=v
                    resource_store(merged)
                    cached_resources=merged
                    root.extend(list(recovered))
                    raw_sources.extend(saved if isinstance(saved,list) else [saved] if saved is not None else [])
                    print(f"OK {json_file}: historical archive imported", file=sys.stderr)
                    continue
                codex_url = url or args.source_url or payload.get("source_url") or payload.get("url")
                if not codex_url:
                    raise ValueError("--json-file 需要 --source-url 参数指定原始 /s/cx_... 链接")
                count, missing, nodes, rendered = add_codex_conversation(root, codex_url, payload)
                raw_sources.append({"url": codex_url, "kind": "codex_snapshot", "data": payload})
                print(f"OK {codex_url}: {count} visible messages, {nodes} snapshot items; original JSON preserved", file=sys.stderr)
                continue
            html = fetch_rendered(url, browser, args.proxy, args.timeout, args.virtual_time, allow_partial=args.allow_dom_fallback) if url else file.read_text(encoding="utf-8")
            try:
                (count, missing, nodes, rendered), source_data = add_share_conversation(root, url, html)
                raw_sources.append({"url": root.findall("conversation")[-1].get("source_url"), **source_data})
                print(f"OK {url or file}: {count} messages from {nodes} payload nodes (DOM displayed {rendered}); {missing} unembedded attachments", file=sys.stderr)
            except RuntimeError:
                if not args.allow_dom_fallback:
                    raise
                parser = ShareParser()
                parser.feed(html)
                if not parser.canonical:
                    raise RuntimeError("no share URL in saved HTML for DOM fallback")
                url, share_id = validated_url(parser.canonical)
                count, missing = add_dom_conversation(root, url, share_id, html)
                print(f"PARTIAL {url}: {count} rendered messages; {missing} unembedded attachment markers", file=sys.stderr)
        except Exception as exc:
            failures += 1
            source = supplied or str(file or json_file)
            ET.SubElement(root, "failure", {"source_url": source, "reason": str(exc)})
            print(f"FAIL {source}: {exc}", file=sys.stderr)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    if args.format == "xml":
        tree = ET.ElementTree(root)
        ET.indent(tree, space="  ")
        with args.output.open("xb") as out:
            tree.write(out, encoding="utf-8", xml_declaration=True)
    else:
        from html_export import export_bundle
        json_path = args.output if args.format == "json" else args.output.with_suffix(".json")
        if json_path.exists() and json_path != args.output:
            raise FileExistsError(f"JSON backup already exists; refusing to overwrite: {json_path}")
        page,data,report,_=export_bundle(root,raw_sources,cached_resources,
            embed_images=(args.embed_images or bool(args.urls or args.html_file)),proxy=args.proxy,
            html=args.format=="html" and bool(root.findall("conversation")))
        if page is not None:
            with args.output.open("x",encoding="utf-8",newline="") as out: out.write(page)
        try:
            with json_path.open("x",encoding="utf-8",newline="") as out: out.write(data)
        except Exception:
            if page is not None: args.output.unlink(missing_ok=True)
            raise
        if page is None and args.format=="html":
            print("No conversations parsed; wrote failure details to JSON",file=sys.stderr)
        print(f"JSON backup: {json_path}; integrity={report['status']}")
    print(f"Wrote {args.output} ({len(root.findall('conversation'))} conversations; {failures} failures)")
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())