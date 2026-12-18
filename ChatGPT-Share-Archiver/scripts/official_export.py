"""Import ChatGPT's official data export ZIP without extracting files to disk.

The importer reads conversations.json in-memory, enforces size/path limits, and
converts user/assistant messages into the existing lossless archive model.
"""
from datetime import datetime, timezone
import hashlib
import json
from pathlib import PurePosixPath
import uuid
import zipfile
import xml.etree.ElementTree as ET

MAX_ZIP_BYTES = 512 * 1024 * 1024
MAX_CONVERSATIONS_BYTES = 256 * 1024 * 1024
MAX_MESSAGES_PER_CHAT = 100000
MAX_CONVERSATIONS = 10000


def _text_parts(content):
    if not isinstance(content, dict):
        return ""
    parts = content.get("parts")
    if not isinstance(parts, list):
        parts = [content.get("text")] if isinstance(content.get("text"), str) else []
    output = []
    for part in parts:
        if isinstance(part, str):
            output.append(part)
        elif isinstance(part, dict):
            # Preserve readable transcription/text only; file and image payloads
            # remain represented in the raw source metadata.
            text = part.get("text") or part.get("transcription") or part.get("caption")
            if isinstance(text, str):
                output.append(text)
    return "\n".join(x for x in output if x.strip())


def _message_order(mapping):
    """Return deterministic tree order, retaining branches without duplication."""
    children = {}
    roots = []
    for key, node in mapping.items():
        if not isinstance(node, dict):
            continue
        parent = node.get("parent")
        if parent and parent in mapping:
            children.setdefault(parent, []).append(key)
        else:
            roots.append(key)
    def sort_key(key):
        node = mapping.get(key) or {}
        msg = node.get("message") or {}
        stamp = msg.get("create_time")
        return (stamp if isinstance(stamp, (int, float)) else float("inf"), str(key))
    for values in children.values():
        values.sort(key=sort_key)
    roots.sort(key=sort_key)
    result, visited = [], set()
    def visit(key):
        if key in visited or len(visited) >= MAX_MESSAGES_PER_CHAT:
            return
        visited.add(key)
        result.append(key)
        for child in children.get(key, []):
            visit(child)
    for key in roots:
        visit(key)
    # Include orphaned nodes deterministically; reportable source remains intact.
    for key in sorted(mapping, key=sort_key):
        visit(key)
    return result


def _conversation_element(item, archive_index):
    if not isinstance(item, dict):
        raise ValueError("官方导出中的会话条目格式无效")
    mapping = item.get("mapping")
    if not isinstance(mapping, dict):
        raise ValueError("官方导出会话缺少 mapping 消息树")
    if len(mapping) > MAX_MESSAGES_PER_CHAT:
        raise ValueError("单个会话消息节点超过安全上限")
    title = item.get("title") if isinstance(item.get("title"), str) else "ChatGPT 导出会话"
    original_id = str(item.get("id") or item.get("conversation_id") or archive_index)
    stable = uuid.uuid5(uuid.NAMESPACE_URL, "chatgpt-official-export:" + original_id)
    share_id = str(stable)
    source_url = "https://chatgpt.com/share/" + share_id
    conv = ET.Element("conversation", {
        "share_id": share_id,
        "source_url": source_url,
        "title": title[:500],
        "source": "chatgpt_official_data_export",
        "original_conversation_id": original_id[:200],
        "message_count": "0",
    })
    count = 0
    for node_id in _message_order(mapping):
        node = mapping.get(node_id)
        if not isinstance(node, dict):
            continue
        msg = node.get("message")
        if not isinstance(msg, dict):
            continue
        author = msg.get("author") or {}
        role = author.get("role") if isinstance(author, dict) else None
        if role not in ("user", "assistant"):
            continue
        text = _text_parts(msg.get("content"))
        # Keep empty multimodal messages as explicit placeholders rather than dropping turns.
        content = msg.get("content") if isinstance(msg.get("content"), dict) else {}
        has_nontext = bool(content.get("parts")) and not text
        if not text and not has_nontext:
            continue
        count += 1
        if count > MAX_MESSAGES_PER_CHAT:
            raise ValueError("会话消息数量超过安全上限")
        attrs = {"index": str(count), "role": role, "id": str(msg.get("id") or node_id)[:300]}
        channel = msg.get("metadata", {}).get("message_type") if isinstance(msg.get("metadata"), dict) else None
        if isinstance(channel, str) and channel:
            attrs["channel"] = channel[:100]
        stamp = msg.get("create_time")
        if isinstance(stamp, (int, float)):
            attrs["created_at_utc"] = datetime.fromtimestamp(stamp, timezone.utc).isoformat()
        message = ET.SubElement(conv, "message", attrs)
        ET.SubElement(message, "text", {"format": "markdown"}).text = text or "〔此消息包含非文本内容；原始信息保留在 JSON 源数据中〕"
        if has_nontext:
            ET.SubElement(message, "nontext_part", {"type": "multimodal", "source": "official_export"})
    conv.set("message_count", str(count))
    if count == 0:
        return None
    return conv


def import_export_zip(path_or_file):
    """Return (archive_root, raw_source); never extract ZIP members to disk."""
    try:
        archive = zipfile.ZipFile(path_or_file)
    except (zipfile.BadZipFile, OSError) as exc:
        raise ValueError("不是有效的 ChatGPT 官方 ZIP 导出文件") from exc
    with archive:
        infos = archive.infolist()
        total = sum(x.file_size for x in infos)
        if total > MAX_ZIP_BYTES or len(infos) > 50000:
            raise ValueError("ZIP 导出文件超过安全大小或文件数量限制")
        candidates = [x for x in infos if PurePosixPath(x.filename).name == "conversations.json"
                      and not x.is_dir() and not x.filename.startswith("/") and ".." not in PurePosixPath(x.filename).parts]
        if len(candidates) != 1:
            raise ValueError("ZIP 中必须且只能包含一个 conversations.json")
        info = candidates[0]
        if info.file_size > MAX_CONVERSATIONS_BYTES:
            raise ValueError("conversations.json 超过 256 MiB 安全上限")
        raw = archive.read(info)
    try:
        conversations = json.loads(raw.decode("utf-8-sig"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ValueError("conversations.json 编码或 JSON 格式无效") from exc
    if not isinstance(conversations, list) or len(conversations) > MAX_CONVERSATIONS:
        raise ValueError("官方导出会话列表格式无效或数量超过上限")
    root = ET.Element("chatgpt_share_archive", {
        "schema_version": "1",
        "retrieved_at_utc": datetime.now(timezone.utc).isoformat(),
        "scope": "chatgpt_official_data_export",
    })
    raw_conversations = []
    for index, item in enumerate(conversations, 1):
        conv = _conversation_element(item, index)
        if conv is not None:
            root.append(conv)
            raw_conversations.append(item)
    if not raw_conversations:
        raise ValueError("官方导出中没有可归档的用户/助手消息")
    source = {"kind": "chatgpt_official_data_export", "source_file": "conversations.json",
              "sha256": hashlib.sha256(raw).hexdigest(), "conversations": raw_conversations}
    return root, source
