"""Offline HTML export and JSON backup for publicly shared ChatGPT chats."""
from datetime import datetime, timezone
from html import escape
from html.parser import HTMLParser
import json
import re
from urllib.parse import urlparse

import bleach
import markdown
from latex2mathml.converter import convert as mathml_convert
from rich_archive import rich_index, render_rich, embed_public_images, integrity_stats, static_message, safe_web_url
from archive_integrity import (FORMAT_VERSION, element_record, resource_store, manifest_for,
                               integrity_report, verify_html)

TAGS = ["p","br","hr","h1","h2","h3","h4","h5","h6","strong","b","em","i","del","s",
        "blockquote","pre","code","ol","ul","li","table","thead","tbody","tr","th","td",
        "a","img","sup","sub"]
ATTRS = {"a":["href","title"],"img":["src","alt","title"],"code":["class"],"td":["align"],"th":["align"]}
MATH = re.compile(r"(?<!\\)\$\$(.+?)\$\$|\\\[(.+?)\\\]|\\\((.+?)\\\)|(?<!\\)\$([^\s$\n](?:[^$\n]*?[^\s$\n])?)\$", re.DOTALL)


def _math_markup(raw, block):
    try:
        xml = mathml_convert(raw, display="block" if block else "inline")
        tag = "div" if block else "span"
        return "<"+tag+' class="math-formula">'+xml+"</"+tag+">"
    except Exception:
        return "<code>"+escape(raw)+"</code>"


def _protect_math(text):
    placeholders, output, fenced = {}, [], None
    for line in (text or "").splitlines(keepends=True):
        marker = re.match(r"^\s{0,3}([\x60~]{3,})", line)
        if marker:
            char = marker.group(1)[0]
            if fenced is None: fenced = char
            elif fenced == char: fenced = None
        if fenced or marker:
            output.append(line)
            continue
        def substitute(match):
            raw = next(x for x in match.groups() if x is not None)
            block = match.group(1) is not None or match.group(2) is not None
            # Escaped parentheses are also ordinary Markdown punctuation.
            # Require mathematical syntax or a single symbolic variable.
            if match.group(3) is not None and not re.search(r"[\\^_{}=+*/<>]|[α-ωΑ-Ω]", raw) and not re.fullmatch(r"[A-Za-z]", raw.strip()):
                return match.group(0)
            token = "ARCHIVEMATHPLACEHOLDER"+str(len(placeholders)).zfill(6)+"END"
            placeholders[token] = _math_markup(raw, block)
            return token
        # Do not interpret inline-code text as mathematics.
        code = re.compile(r"(`+)(.*?)\1")
        offset = 0
        pieces = []
        for span in code.finditer(line):
            pieces.extend((MATH.sub(substitute, line[offset:span.start()]), span.group(0)))
            offset = span.end()
        pieces.append(MATH.sub(substitute, line[offset:]))
        output.append("".join(pieces))
    return "".join(output),placeholders


def render_markdown(source):
    raw, math = _protect_math(source or "")
    parsed = markdown.markdown(escape(raw, quote=False),
        extensions=["fenced_code","tables","sane_lists","nl2br"],output_format="html5")
    clean = bleach.clean(parsed, tags=TAGS, attributes=ATTRS,
        protocols=["http","https","mailto"],strip=True)
    clean = re.sub(r"<a (?=[^>]*href=)",'<a rel="noopener noreferrer" target="_blank" ',clean)
    for token,markup in math.items(): clean = clean.replace(token,markup)
    return clean or "<p>〔无文字内容〕</p>"


def safe_url(value):
    try:
        parsed = urlparse((value or "").strip())
        if parsed.scheme in ("http","https") and parsed.hostname and not parsed.username and not parsed.password:
            return value.strip()
    except ValueError:
        pass
    return None


class ImageRefs(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.urls=set()
    def handle_starttag(self,tag,attrs):
        if tag=="img":
            url=safe_web_url(dict(attrs).get("src"))
            if url: self.urls.add(url)

def collect_image_urls(root,rich):
    urls={im["urls"][0] for rows in rich.values() for row in rows.values() for im in row["images"]}
    for msg in root.findall("conversation/message"):
        p=ImageRefs(); p.feed(render_markdown(msg.findtext("text") or ""))
        urls.update(p.urls)
        urls.update(url for x in msg.findall("./attachments/image") if (url:=safe_web_url(x.get("src"))))
    return urls

def offline_markdown(source,cache):
    body=render_markdown(source)
    def replace(match):
        class Attr(HTMLParser):
            attrs={}
            def handle_starttag(self,tag,attrs): self.attrs=dict(attrs)
        p=Attr(); p.feed(match.group(0))
        url=safe_web_url(p.attrs.get("src"))
        alt=escape(p.attrs.get("alt") or "图片",quote=True)
        if url and url in cache:
            return '<img src="'+cache[url]+'" alt="'+alt+'">'
        if url:
            return '<a href="'+escape(url,quote=True)+'" rel="noopener noreferrer">'+alt+'（未离线嵌入）</a>'
        return '<span>'+alt+'（图片不可恢复）</span>'
    return re.sub(r'<img\b[^>]*>',replace,body,flags=re.I)

def prepare_resources(root,raw_source,cached=None,embed_images=False,proxy=None):
    rich=rich_index(raw_source)
    urls=collect_image_urls(root,rich)
    cache={url:value for url,value in (cached or {}).items() if url in urls}
    resource_store(cache)
    diagnostics={}
    if embed_images:
        new=embed_public_images(rich,proxy,diagnostics,existing_cache=cache,additional_urls=urls)
        for url,value in new.items():
            try:
                candidate=dict(cache); candidate[url]=value
                resource_store(candidate)
                cache[url]=value
            except ValueError:
                diagnostics.setdefault(url,[]).append("资源格式或总大小校验失败")
    return cache,diagnostics,urls

def backup_json(root,raw_source=None,resource_cache=None,report=None):
    resources=resource_store(resource_cache)
    if report is None:
        report=integrity_report(root,raw_source,resources,collect_image_urls(root,rich_index(raw_source)))
    output={"format":"chatgpt-share-archiver","version":FORMAT_VERSION,
            "exported_at_utc":datetime.now(timezone.utc).isoformat(),
            "archive":element_record(root),"resources":resources,
            "manifest":manifest_for(root,raw_source,resources),"integrity_report":report}
    if raw_source is not None: output["source_data"]=raw_source
    return json.dumps(output,ensure_ascii=False,indent=2)

def export_bundle(root,raw_source=None,cached=None,embed_images=False,proxy=None,html=True):
    cache,diagnostics,urls=prepare_resources(root,raw_source,cached,embed_images,proxy)
    resources=resource_store(cache)
    report=integrity_report(root,raw_source,resources,urls,diagnostics)
    page=None
    if html:
        page=build_html(root,raw_source,resource_cache=cache,resource_diagnostics=diagnostics)
        report["html"]=verify_html(page,root,resources)
        block='<section class="extra"><details><summary>归档完整性报告（SHA-256）</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere">'+escape(json.dumps(report,ensure_ascii=False,indent=2))+'</pre></details></section>'
        page=page.replace("<!--ARCHIVE_INTEGRITY_REPORT-->",block,1)
    return page,backup_json(root,raw_source,cache,report),report,cache


STYLE = """
:root{color-scheme:light;--fg:#232724;--muted:#65726a;--line:#e3e9e5;--bg:#fff;--bubble:#f4f6f4;--link:#176d53}
*{box-sizing:border-box}body{margin:0;color:var(--fg);background:var(--bg);font:15px/1.75 system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif}
main{max-width:920px;margin:auto;padding:35px 22px 95px}
header{border-bottom:1px solid var(--line);padding-bottom:24px;margin-bottom:36px}
.title{font-size:clamp(23px,3vw,32px);line-height:1.3;margin:0 0 12px;overflow-wrap:anywhere}
.meta{font-size:13px;color:var(--muted);overflow-wrap:anywhere}.meta p{margin:4px 0}a{color:var(--link)}
.message{display:flex;align-items:flex-start;gap:13px;margin:0 0 29px;overflow-wrap:anywhere;break-inside:avoid}
.user{flex-direction:row-reverse}.avatar{flex:none;width:33px;height:33px;border-radius:50%;display:grid;place-items:center;font-size:12px;font-weight:700;background:#e4f0e9;color:#276e4e}
.user .avatar{background:#e5eaf2;color:#465a80}.message-content{min-width:0;width:100%;max-width:calc(100% - 46px)}
.user .message-content{width:auto;min-width:min(240px,75%);max-width:85%}
.role{font-size:12px;color:var(--muted);margin:0 0 8px}.user .role{text-align:right}
.body{font-size:15px;line-height:1.8;min-width:0}.user .body{padding:13px 17px;background:var(--bubble);border-radius:18px}
.body>:first-child{margin-top:0}.body>:last-child{margin-bottom:0}.body p{margin:.65em 0}
.body h1,.body h2,.body h3,.body h4{line-height:1.3;margin:1.35em 0 .5em}
.body h1{font-size:1.55em}.body h2{font-size:1.35em}.body h3{font-size:1.17em}
.body ol,.body ul{padding-left:1.6em}.body blockquote{margin:1em 0;padding:2px 14px;background:#f7f9f7;border-left:3px solid #a4b5a9}
.body pre,.raw pre{background:#f6f8f6;border:1px solid var(--line);border-radius:10px;padding:13px 15px;max-width:100%;overflow-x:auto;white-space:pre;tab-size:4;font:13px/1.6 Consolas,monospace}
.body code:not(pre code){background:#f0f3f0;border-radius:4px;padding:2px 5px;font:.93em Consolas,monospace}
.body pre code{font:inherit;background:none;padding:0}.body img{max-width:100%;height:auto;border-radius:8px}
.archive-static>.archive-text{display:block;margin:.65em 0}.archive-static li .archive-text{display:inline}.archive-static td .archive-text,.archive-static th .archive-text{display:inline}.archive-static div>.archive-text{display:block;margin:.3em 0}.archive-control{border:1px solid var(--line);border-radius:6px;padding:5px 9px;margin:4px 0}.archive-cite{font-size:12px;color:var(--muted)}.archive-badge{font-size:12px;border:1px solid var(--line);border-radius:5px;padding:1px 4px}.archive-image{margin:10px 0}.archive-image img{max-width:100%;max-height:480px}.archive-image small{display:block;color:var(--muted)}
.rich-images figure{margin:12px 0}.rich-images img{display:block;max-width:100%;max-height:480px;height:auto}.rich-images figcaption{overflow-wrap:anywhere}.extra a{overflow-wrap:anywhere}
.body table{max-width:100%;display:block;overflow-x:auto;border-collapse:collapse;margin:1em 0;font-size:14px}
.body th,.body td{border:1px solid var(--line);padding:8px 12px;text-align:left}.body th{background:#f5f7f5}
.math-formula{overflow-x:auto}.extra{border:1px solid var(--line);border-radius:8px;padding:8px 13px;background:#fbfcfb;margin-top:10px;color:var(--muted);font-size:13px}
.extra ul{padding-left:20px;margin:5px 0}.raw{border-top:1px dashed var(--line);padding-top:6px;margin-top:10px;font-size:13px;color:var(--muted)}
.raw summary{cursor:pointer}.raw pre{white-space:pre-wrap;overflow-wrap:anywhere}
.warning{background:#fff8e9;border:1px solid #e9dabc;border-radius:9px;padding:12px 15px;color:#81633c}
footer{border-top:1px solid var(--line);padding-top:14px;font-size:12px;color:var(--muted)}
@media print{main{max-width:none;padding:0}.raw{display:none}.message{break-inside:avoid}}
@media(prefers-color-scheme:dark){:root{color-scheme:dark;--fg:#e9efe9;--muted:#a6b8ab;--line:#36423a;--bg:#161c18;--bubble:#29362d;--link:#91d5b5}
.avatar{background:#2d4638}.user .avatar{background:#36465a;color:#e3eaff}
.body pre,.raw pre,.body code:not(pre code),.body th,.body blockquote,.extra{background:#222c25}.warning{background:#39301f;border-color:#605132;color:#e6c993}}
"""


def build_html(root, raw_source=None, embed_images=False, proxy=None, resource_cache=None, resource_diagnostics=None):
    rich = rich_index(raw_source)
    diagnostics = resource_diagnostics if resource_diagnostics is not None else {}
    if resource_cache is not None:
        cache = resource_cache
    elif embed_images:
        cache, diagnostics, _ = prepare_resources(root,raw_source,embed_images=True,proxy=proxy)
    else:
        cache = {}
    convs = root.findall("conversation")
    if not convs: raise ValueError("没有可导出的聊天记录")
    title = convs[0].get("title") or "未命名聊天记录"
    p = ['<!doctype html>','<html lang="zh-CN"><head><meta charset="utf-8">',
         '<meta name="viewport" content="width=device-width,initial-scale=1">',
         '<meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; style-src &#39;unsafe-inline&#39;; img-src data:; object-src &#39;none&#39;; base-uri &#39;none&#39;">',
         "<title>"+escape(title)+" — ChatGPT 归档</title>","<style>"+STYLE+"</style></head><body><main>"]
    p.append("<!--ARCHIVE_INTEGRITY_REPORT-->")
    for ci, conv in enumerate(convs,1):
        items = conv.findall("message")
        p.append('<header><h1 class="title">'+escape(conv.get("title") or "未命名聊天记录")+'</h1><div class="meta">')
        p.append('<p>项目：'+escape(conv.get("project_name") or "未分类")+
                 " · 消息数："+str(len(items))+" · 来源："+escape(conv.get("source") or "public_share")+"</p>")
        url = safe_url(conv.get("source_url"))
        if url: p.append('<p>分享地址：<a rel="noreferrer noopener" href="'+escape(url,quote=True)+'">'+escape(url)+"</a></p>")
        p.append("<p>保存时间（UTC）："+escape(root.get("retrieved_at_utc") or "")+"</p></div></header>")
        partial = conv.get("status") == "partial_rendered_dom"
        if partial:
            p.append('<p class="warning">部分归档：仅提取分享页面可见消息，无法确认记录完整性或恢复原始 Markdown、时间戳及未公开数据。</p>')
        message_rich = rich.get(conv.get("share_id"), {})
        if message_rich:
            stat = integrity_stats({conv.get("share_id"): message_rich}, cache)
            positioned = sum(static_message(message_rich.get(x.get("id"))) is not None for x in items)
            p.append('<p class="warning">原位静态还原 '+str(positioned)+' 条；其余采用完整 Markdown 及附属资料。图片未嵌入时保留链接。</p>')
            p.append('<p class="warning">归档统计：正文 '+str(len(items))+' 条；结构化消息 '+str(stat["structured"])+' 条；链接 '+str(stat["links"])+' 项；引用 '+str(stat["citations"])+' 项；图片 '+str(stat["images"])+' 项（离线嵌入 '+str(stat["embedded"])+'）；公开思考摘要 '+str(stat["summaries"])+' 条；静态交互消息 '+str(stat["controls"])+' 条。部分展示数据仅在 JSON 中保留。</p>')
        missing = conv.get("unembedded_attachment_count")
        if missing and missing!="0":
            p.append('<p class="warning">有 '+escape(missing)+" 项资源未包含可离线恢复的原文件；保留原始引用和相关元数据。</p>")
        for item in items:
            user = item.get("role")=="user"
            source = item.findtext("text") or ""
            attrs={"archive-message":"1","conversation":str(ci),"share-id":conv.get("share_id") or "",
                   "index":item.get("index") or "","message-id":item.get("id") or "","role":item.get("role") or ""}
            meta="".join(' data-'+k+'="'+escape(v,quote=True)+'"' for k,v in attrs.items())
            p.append('<article class="message '+("user" if user else "assistant")+'"'+meta+'><div class="avatar">'+("你" if user else "AI")+'</div><div class="message-content">')
            extra = (" · "+escape(item.get("channel"))) if item.get("channel") else ""
            when = (" · "+escape(item.get("created_at_utc"))) if item.get("created_at_utc") else ""
            p.append('<div class="role">'+("你" if user else "ChatGPT")+" · #"+escape(item.get("index") or "")+extra+when+"</div>")
            record = message_rich.get(item.get("id"))
            static = static_message(record, cache, diagnostics) if not partial else None
            # Keep the original full Markdown body, even when a static
            # presentation is available. It is the authoritative text fallback.
            body = '<div style="white-space:pre-wrap">'+escape(source)+'</div>' if partial else offline_markdown(source,cache)
            if static:
                p.append('<div class="body archive-static">'+static[0]+'</div>')
                p.append('<details class="raw"><summary>查看完整 Markdown 渲染正文</summary><div class="body">'+body+'</div></details>')
                p.append(render_rich(record, cache, diagnostics, static[1]))
            else:
                p.append('<div class="body">'+body+"</div>")
                p.append(render_rich(record, cache, diagnostics))
            # A historical sandbox file is an unavailable reference, not a live link.
            for match in re.finditer(r'\[([^\]\n]+)\]\((sandbox:/[^)\s]+)\)',source):
                p.append('<p class="warning">历史附件不可恢复：'+escape(match.group(1))+' — '+escape(match.group(2))+'</p>')
            attachments = item.findall("./attachments/attachment")
            images = item.findall("./attachments/image")
            nontext = item.findall("nontext_part")
            if attachments or images or nontext:
                p.append('<section class="extra"><strong>附件与非文本数据</strong><ul>')
                for x in attachments:
                    label = escape(x.get("name") or x.get("mime_type") or x.get("id") or "附件")
                    link = safe_url(x.get("url"))
                    if link: label = '<a href="'+escape(link,quote=True)+'" rel="noopener noreferrer">'+label+"</a>"
                    p.append("<li>附件："+label+"（原文件未必包含在公开分享中）</li>")
                for x in images:
                    label = escape(x.get("alt") or "图片")
                    link = safe_url(x.get("src"))
                    if link: label = '<a href="'+escape(link,quote=True)+'" rel="noopener noreferrer">'+label+"</a>"
                    embedded=cache.get(link) if link else None
                    if embedded:
                        p.append('<li>图片：'+label+'<br><img src="'+embedded+'" alt="附件图片" style="max-width:100%;height:auto"></li>')
                    else:
                        p.append("<li>图片："+label+"（未离线嵌入）</li>")
                for x in nontext:
                    p.append('<li>非文本部分 #'+escape(x.get("index") or "")+
                             '：<details class="raw"><summary>查看原始内容</summary><pre>'+escape(x.text or "")+"</pre></details></li>")
                p.append("</ul></section>")
            label = "查看提取的可见文本" if partial else "查看原始 Markdown"
            p.append('<details class="raw"><summary>'+label+'</summary><pre data-archive-raw="1">'+escape(source)+"</pre></details></div></article>")
    for x in root.findall("failure"):
        p.append('<p class="warning">读取失败：'+escape(x.get("source_url") or "")+"："+escape(x.get("reason") or "")+"</p>")
    p.append("<footer>ChatGPT Share Archiver · 独立 HTML 文件无需联网加载脚本。公开分享中未提供的原附件无法自动补全；详见同名 JSON 备份。</footer>")
    p.append("</main></body></html>")
    return "\n".join(p)
