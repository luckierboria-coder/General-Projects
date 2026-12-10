"""JSON v3: content-addressed image resources and offline integrity checks."""
import base64
import hashlib
import json
import re
from html.parser import HTMLParser

FORMAT_VERSION=3
MAX_BACKUP_BYTES=128*1024*1024
MAX_ASSET_BYTES=2*1024*1024
MAX_ASSET_TOTAL=12*1024*1024
DATA_IMAGE=re.compile(r"data:(image/(?:png|jpeg|gif|webp));base64,([A-Za-z0-9+/=]+)\Z")
DIGEST=re.compile(r"[0-9a-f]{64}\Z")

def sha(data):
    return hashlib.sha256(data).hexdigest()

def canonical_hash(value):
    return sha(json.dumps(value,ensure_ascii=True,sort_keys=True,separators=(",",":"),allow_nan=False).encode("ascii"))

def element_record(node):
    out={"tag":node.tag,"attributes":dict(node.attrib)}
    if node.text is not None: out["text"]=node.text
    if list(node): out["children"]=[element_record(x) for x in node]
    return out

def image_mime(data):
    if data.startswith(b"\x89PNG\r\n\x1a\n"): return "image/png"
    if data.startswith(b"\xff\xd8\xff"): return "image/jpeg"
    if data.startswith((b"GIF87a",b"GIF89a")): return "image/gif"
    if data.startswith(b"RIFF") and data[8:12]==b"WEBP": return "image/webp"
    return None

def decode(mime,encoded):
    if not isinstance(encoded,str) or len(encoded)>((MAX_ASSET_BYTES+2)//3)*4:
        raise ValueError("图片 Base64 长度无效")
    try: data=base64.b64decode(encoded,validate=True)
    except ValueError as exc: raise ValueError("图片 Base64 校验失败") from exc
    if not data or len(data)>MAX_ASSET_BYTES or image_mime(data)!=mime:
        raise ValueError("图片 MIME 或大小校验失败")
    return data

def resource_store(cache=None):
    objects,refs,total={}, {},0
    for url,uri in sorted((cache or {}).items()):
        if not isinstance(url,str) or len(url)>8192 or not isinstance(uri,str):
            raise ValueError("图片引用格式无效")
        m=DATA_IMAGE.fullmatch(uri)
        if not m: raise ValueError("图片资源格式无效")
        mime,encoded=m.groups()
        data=decode(mime,encoded)
        digest=sha(data)
        if digest not in objects:
            total+=len(data)
            if total>MAX_ASSET_TOTAL: raise ValueError("图片总量超出限制")
            objects[digest]={"mime_type":mime,"byte_length":len(data),"base64":base64.b64encode(data).decode("ascii")}
        refs[url]=digest
    if len(refs)>100000: raise ValueError("图片引用数量超出限制")
    return {"algorithm":"sha256","objects":objects,"references":refs}

def restore_resources(store):
    if not isinstance(store,dict) or store.get("algorithm")!="sha256":
        raise ValueError("资源库格式无效")
    objects,refs=store.get("objects"),store.get("references")
    if not isinstance(objects,dict) or not isinstance(refs,dict) or len(refs)>100000 or len(objects)>100000:
        raise ValueError("资源库结构无效")
    decoded,total={},0
    for digest,item in objects.items():
        if not isinstance(digest,str) or not DIGEST.fullmatch(digest) or not isinstance(item,dict):
            raise ValueError("资源 SHA-256 标识无效")
        mime,encoded=item.get("mime_type"),item.get("base64")
        data=decode(mime,encoded)
        if type(item.get("byte_length")) is not int or item["byte_length"]!=len(data) or sha(data)!=digest:
            raise ValueError("资源 SHA-256 或长度校验失败")
        total+=len(data)
        if total>MAX_ASSET_TOTAL: raise ValueError("图片总量超出限制")
        decoded[digest]="data:"+mime+";base64,"+base64.b64encode(data).decode("ascii")
    cache,used={},set()
    for url,digest in refs.items():
        if not isinstance(url,str) or len(url)>8192 or not isinstance(digest,str) or digest not in decoded:
            raise ValueError("图片引用指向不存在的资源")
        cache[url]=decoded[digest]
        used.add(digest)
    if used!=set(objects): raise ValueError("资源库存在未引用对象")
    return cache

def message_rows(root):
    return [(str(ci),c.get("share_id") or "",m.get("index") or "",m.get("id") or "",m.get("role") or "",m.findtext("text") or "")
            for ci,c in enumerate(root.findall("conversation"),1) for m in c.findall("message")]

def manifest_for(root,raw,resources):
    return {"algorithm":"sha256","archive_sha256":canonical_hash(element_record(root)),
            "source_sha256":canonical_hash(raw),"resources_sha256":canonical_hash(resources),
            "messages":[{"conversation":c,"share_id":sid,"index":i,"id":mid,"role":role,
                         "characters":len(text),"text_sha256":sha(text.encode("utf-8",errors="surrogatepass"))}
                        for c,sid,i,mid,role,text in message_rows(root)]}

def check_manifest(payload,root):
    if payload.get("manifest")!=manifest_for(root,payload.get("source_data"),payload.get("resources")):
        raise ValueError("归档 SHA-256 清单校验失败")

def source_audit(root,raw):
    by_share={}
    for item in raw if isinstance(raw,list) else [raw]:
        if not isinstance(item,dict) or item.get("kind")!="chatgpt_octane_web_mobile": continue
        conv=item.get("conversation")
        if not isinstance(conv,dict): continue
        shared=conv.get("sharedSource")
        sid=shared.get("id") if isinstance(shared,dict) else None
        msgs=conv.get("messages")
        if not isinstance(sid,str) or not isinstance(msgs,list): continue
        if not all(isinstance(m,dict) and all(isinstance(m.get(k),str) for k in ("id","role","content")) for m in msgs): continue
        rows=[]
        for m in msgs:
            source=m.get("source")
            text=(source.get("markdown") if isinstance(source,dict) else None) or m["content"]
            rows.append((m["id"],m["role"],text))
        by_share.setdefault(sid,[]).append(rows)
    verified,unavailable,mismatched=0,0,0
    for c in root.findall("conversation"):
        src=by_share.get(c.get("share_id"),[])
        rows=[(m.get("id"),m.get("role"),m.findtext("text") or "") for m in c.findall("message")]
        if not src: unavailable+=1
        elif rows in src: verified+=1
        else: mismatched+=1
    return {"verified_conversations":verified,"unverifiable_conversations":unavailable,"mismatched_conversations":mismatched}

class RawAudit(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.rows=[]; self.current=None; self.collect=False; self.chunks=[]; self.images=[]; self.external=0
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if tag=="article" and a.get("data-archive-message")=="1":
            self.current=tuple(a.get("data-"+k,"") for k in ("conversation","share-id","index","message-id","role"))
        if tag=="pre" and a.get("data-archive-raw")=="1" and self.current is not None:
            self.collect=True; self.chunks=[]
        if tag=="img":
            src=a.get("src") or ""
            if src.startswith("data:image/"): self.images.append(src)
            elif src: self.external+=1
    def handle_data(self,data):
        if self.collect: self.chunks.append(data)
    def handle_endtag(self,tag):
        if tag=="pre" and self.collect:
            self.rows.append((*self.current,"".join(self.chunks))); self.collect=False
        if tag=="article": self.current=None

def verify_html(page,root,resources):
    p=RawAudit(); p.feed(page); p.close()
    if p.rows!=message_rows(root): raise ValueError("HTML 正文、ID、角色或顺序校验失败")
    expected=set(restore_resources(resources).values())
    if not set(p.images).issubset(expected): raise ValueError("HTML 存在未登记图片")
    return {"messages_verified":len(p.rows),"embedded_image_elements":len(p.images),
            "unique_rendered_images":len(set(p.images)),"external_image_elements":p.external,
            "unrendered_resource_objects":len(expected-set(p.images))}

def integrity_report(root,raw,resources,urls=(),diagnostics=None,html_check=None):
    rows=message_rows(root)
    convs=root.findall("conversation")
    problems=[]; missing_ids=0
    for c in convs:
        msgs=c.findall("message")
        ids=[m.get("id") for m in msgs if m.get("id")]
        missing_ids+=len(msgs)-len(ids)
        if len(ids)!=len(set(ids)): problems.append("duplicate_message_id")
        if c.get("message_count") not in (None,str(len(msgs))): problems.append("message_count")
        if any(m.get("index")!=str(i) or m.get("role") not in ("user","assistant") for i,m in enumerate(msgs,1)):
            problems.append("message_order_or_role")
    source=source_audit(root,raw)
    if source["mismatched_conversations"]: problems.append("source_message_mismatch")
    if problems: raise ValueError("归档消息完整性校验失败："+", ".join(sorted(set(problems))))
    refs,objs=resources["references"],resources["objects"]
    urls=set(urls); missing=sorted(urls-set(refs))
    partial=sum(c.get("status")=="partial_rendered_dom" for c in convs)
    attachments=sum(int(c.get("unembedded_attachment_count") or 0) for c in convs)
    failures=len(root.findall("failure"))
    return {"status":"limited" if missing or missing_ids or partial or attachments or source["unverifiable_conversations"] or failures else "verified",
            "message_count":len(rows),"character_count":sum(len(x[-1]) for x in rows),
            "user_messages":sum(x[4]=="user" for x in rows),"assistant_messages":sum(x[4]=="assistant" for x in rows),
            "missing_message_ids":missing_ids,"source_comparison":source,"partial_conversations":partial,
            "failed_conversations":failures,"unavailable_attachment_markers":attachments,
            "images":{"referenced_urls":len(urls),"embedded_urls":len(urls & set(refs)),
                      "unique_binary_objects":len(objs),"deduplicated_references":len(refs)-len(objs),
                      "total_bytes":sum(x["byte_length"] for x in objs.values()),"missing_urls":missing,
                      "diagnostics":{url:list((diagnostics or {}).get(url,[])) for url in missing}},
            "html":html_check,"hash_note":"SHA-256 detects corruption; it is not an authenticity signature."}
