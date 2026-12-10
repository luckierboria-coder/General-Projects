"""Static public presentation recovery. Treat all page fields as untrusted data.

No evaluation of page code, no arbitrary URL requests, no authentication.
Rich material supplements (never replaces) the complete original message text.
"""
import base64
from concurrent.futures import ThreadPoolExecutor
from html import escape
import json
import re
import time
from urllib.parse import urlsplit
from urllib.request import Request, ProxyHandler, HTTPRedirectHandler, build_opener

MAX_IMAGES = 24
MAX_IMAGE_BYTES = 2 * 1024 * 1024
MAX_TOTAL_BYTES = 12 * 1024 * 1024

def safe_web_url(value):
    if not isinstance(value, str) or not value or len(value) > 8192:
        return None
    if any(ord(c) <= 32 or ord(c) == 127 for c in value):
        return None
    try:
        p = urlsplit(value)
        if p.scheme in ("https", "http") and p.hostname and not p.username and not p.password:
            return value
    except ValueError:
        pass
    return None

def image_url_allowed(value):
    if not safe_web_url(value):
        return False
    try:
        p = urlsplit(value)
        return (p.scheme == "https" and p.hostname == "images.openai.com"
                and p.port in (None, 443) and p.path.startswith("/static-rsc-"))
    except ValueError:
        return False

def obj(value):
    return value if isinstance(value, dict) else {}

def arr(value):
    return value if isinstance(value, list) else []

def txt(value, default=""):
    return value if isinstance(value, str) and value else default

# The only accepted dynamic checklist form is a literal array of name/required
# records. Do not evaluate expressions, callbacks, or arbitrary source code.
_CHECKLIST = re.compile(r'\bconst\s+items\s*=\s*__dilSafe\(\(\)=>\(\s*\[(.{1,16000}?)\]\s*\)', re.S)
_ITEM = re.compile(r'\s*\{\s*name\s*:\s*("(?:\\.|[^"\\])*")\s*,\s*required\s*:\s*(true|false)\s*\}\s*')
def literal_checklist(code):
    match = _CHECKLIST.search(code)
    if not match:
        return []
    body = match.group(1)
    pos, items = 0, []
    while pos < len(body):
        m = _ITEM.match(body, pos)
        if not m:
            return []
        try:
            name = json.loads(m.group(1))
        except ValueError:
            return []
        items.append((name, m.group(2) == "true"))
        pos = m.end()
        if pos == len(body):
            return items
        if body[pos] != ",":
            return []
        pos += 1
    return items

def message_rich(msg, frame=None):
    source = obj(msg.get("source"))
    presentation = obj(source.get("dil"))
    results = obj(obj(obj(presentation.get("appData")).get("opGenui")).get("componentResults"))
    result = {"links": [], "citations": [], "images": [], "reasoning": "",
              "controls": False, "checklist": [], "unresolved": 0, "structured": bool(presentation)}
    seen = {key: set() for key in ("links", "citations", "images")}
    def link(record, kind):
        url = safe_web_url(record.get("url"))
        label = txt(record.get("title"), url or "")
        identity = (url, label)
        if url and identity not in seen[kind]:
            seen[kind].add(identity)
            result[kind].append({"url": url, "title": label,
                                 "source": txt(record.get("source_label"))})
    for component in results.values():
        component = obj(component)
        state = obj(component.get("state"))
        if component.get("status") != "resolved":
            result["unresolved"] += 1
            continue
        if "images" in state:
            for image in arr(state["images"]):
                image = obj(image)
                urls = list(dict.fromkeys(u for u in
                           (safe_web_url(image.get(k)) for k in ("content_url", "thumbnail_url", "original_content_url")) if u))
                if not urls:
                    result["unresolved"] += 1
                    continue
                identity = urls[0]
                if identity not in seen["images"]:
                    seen["images"].add(identity)
                    result["images"].append({"urls": urls,
                        "url": safe_web_url(image.get("url")),
                        "title": txt(image.get("title"), "图片")})
        elif "items" in state:
            for record in arr(state["items"]):
                link(obj(record), "citations")
        elif "url" in state:
            link(state, "links")
        # Other resolved component types are intentionally kept in JSON.
    result["reasoning"] = txt(msg.get("reasoningSummary"))
    if not result["reasoning"]:
        result["reasoning"] = txt(obj(obj(frame).get("sourceReasoning")).get("text"))
    code = txt(presentation.get("code"))
    result["controls"] = bool(re.search(r'__dil\.jsx\("(?:radio-group|radio|checkbox|button|__chatgptClientDefinedWidget)"', code))
    result["checklist"] = literal_checklist(code)
    return result

def rich_index(raw_source):
    """Index by share and message ID; support GUI single and CLI multiple sources."""
    result = {}
    for raw in raw_source if isinstance(raw_source, list) else [raw_source]:
        raw = obj(raw)
        if raw.get("kind") != "chatgpt_octane_web_mobile":
            continue
        conversation = obj(raw.get("conversation"))
        sid = obj(conversation.get("sharedSource")).get("id")
        if not isinstance(sid, str):
            continue
        frames = {row.get("key"): obj(row.get("frame")) for row in
                  (obj(x) for x in arr(obj(raw.get("transcript")).get("rows")))
                  if isinstance(row.get("key"), str)}
        result[sid] = {m["id"]: message_rich(m, frames.get(m["id"]))
                       for m in (obj(x) for x in arr(conversation.get("messages")))
                       if isinstance(m.get("id"), str)}
    return result

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

def _image_mime(data):
    if data.startswith(b"\x89PNG\r\n\x1a\n"): return "image/png"
    if data.startswith(b"\xff\xd8\xff"): return "image/jpeg"
    if data.startswith((b"GIF87a", b"GIF89a")): return "image/gif"
    if data.startswith(b"RIFF") and data[8:12] == b"WEBP": return "image/webp"
    return None

def _download_image(url, proxy=None):
    if not image_url_allowed(url):
        return None
    try:
        proxies = {"https": proxy, "http": proxy} if proxy else None
        opener = build_opener(ProxyHandler(proxies), NoRedirect())
        req = Request(url, headers={"Accept": "image/png,image/jpeg,image/webp,image/gif"})
        deadline = time.monotonic() + 5
        with opener.open(req, timeout=4) as response:
            if response.geturl() != url or not image_url_allowed(response.geturl()):
                return None
            declared = response.headers.get("Content-Length")
            if declared and int(declared) > MAX_IMAGE_BYTES:
                return None
            data = bytearray()
            while time.monotonic() < deadline:
                chunk = response.read(min(65536, MAX_IMAGE_BYTES + 1 - len(data)))
                if not chunk:
                    break
                data.extend(chunk)
                if len(data) > MAX_IMAGE_BYTES:
                    return None
            else:
                return None
        mime = _image_mime(data)
        if mime:
            return mime, bytes(data)
    except (OSError, ValueError, TypeError):
        pass
    return None

def embed_public_images(index, proxy=None):
    """Bounded, opt-in-by-export retrieval from the public image CDN only."""
    targets = {}
    for messages in index.values():
        for rich in messages.values():
            for image in rich["images"]:
                candidates = [u for u in image["urls"] if image_url_allowed(u)]
                if candidates and image["urls"][0] not in targets and len(targets) < MAX_IMAGES:
                    targets[image["urls"][0]] = candidates[:2]
    def fetch(entry):
        key, urls = entry
        for url in urls:
            data = _download_image(url, proxy)
            if data:
                return key, data
        return key, None
    cache, total = {}, 0
    with ThreadPoolExecutor(max_workers=4) as pool:
        for key, response in pool.map(fetch, targets.items()):
            if response:
                mime, data = response
                if total + len(data) <= MAX_TOTAL_BYTES:
                    total += len(data)
                    cache[key] = "data:" + mime + ";base64," + base64.b64encode(data).decode("ascii")
    return cache

def _link(url, label):
    url = safe_web_url(url)
    if not url:
        return escape(txt(label))
    return '<a href="' + escape(url, quote=True) + '" target="_blank" rel="noopener noreferrer">' + escape(txt(label, url)) + '</a>'

def render_rich(rich, cache=None):
    if not rich:
        return ""
    cache = cache or {}
    out = []
    if rich["reasoning"]:
        out.append('<details class="raw public-summary"><summary>公开思考摘要</summary><pre>' +
                   escape(rich["reasoning"]) + '</pre></details>')
    for key, title in (("links", "原始链接"), ("citations", "网页来源与引用")):
        if rich[key]:
            out.append('<section class="extra"><strong>' + title + '</strong><ul>')
            for link in rich[key]:
                out.append('<li>' + _link(link["url"], link["title"]) +
                           (' · ' + escape(link["source"]) if link["source"] else '') + '</li>')
            out.append('</ul></section>')
    if rich["images"]:
        out.append('<section class="extra rich-images"><strong>原始图片与资源引用</strong>')
        for image in rich["images"]:
            out.append('<figure>')
            embedded = cache.get(image["urls"][0])
            if embedded and re.fullmatch(r'data:image/(?:png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+', embedded):
                out.append('<img src="' + embedded + '" alt="' + escape(image["title"], quote=True) + '">')
            else:
                out.append('<p>图片未离线嵌入：' + escape(image["title"]) + '</p>')
            out.append('<figcaption>' + _link(image["url"] or image["urls"][0], image["title"]) +
                       ' · ' + _link(image["urls"][0], "原图") + '</figcaption></figure>')
        out.append('</section>')
    if rich["controls"] or rich["checklist"]:
        out.append('<section class="extra"><strong>交互组件（静态归档）</strong><p>原有选项及按钮文字尽可能保留在正文。归档不执行按钮、表单或回调，也不推断未保存的选择状态。</p>')
        if rich["checklist"]:
            out.append('<ul>')
            for name, required in rich["checklist"]:
                out.append('<li>☐ ' + escape(name) + ('（必需）' if required else '（可选）') + '</li>')
            out.append('</ul>')
        out.append('</section>')
    if rich["unresolved"]:
        out.append('<p class="warning">有 ' + str(rich["unresolved"]) + ' 项展示数据未解析；原始结构保留在 JSON 中。</p>')
    return "\n".join(out)

def integrity_stats(index, cache=None):
    cache = cache or {}
    rows = [rich for messages in index.values() for rich in messages.values()]
    images = [im for row in rows for im in row["images"]]
    return {"structured": sum(row["structured"] for row in rows),
            "links": sum(len(row["links"]) for row in rows),
            "citations": sum(len(row["citations"]) for row in rows),
            "images": len(images),
            "embedded": sum(im["urls"][0] in cache for im in images),
            "summaries": sum(bool(row["reasoning"]) for row in rows),
            "controls": sum(row["controls"] for row in rows),
            "unresolved": sum(row["unresolved"] for row in rows)}
