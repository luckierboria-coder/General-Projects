"""Open historical JSON backups without fetching the original share."""
import json
import xml.etree.ElementTree as ET
from export_shares import validated_url
from archive_integrity import MAX_BACKUP_BYTES, FORMAT_VERSION, check_manifest, restore_resources, source_audit

def read_backup(payload, include_resources=False):
    if not isinstance(payload,dict) or payload.get("format")!="chatgpt-share-archiver" or payload.get("version") not in (2,FORMAT_VERSION):
        raise ValueError("不是受支持的 ChatGPT Share Archiver v2/v3 JSON 备份")
    count = [0]
    def read(node, depth=0):
        count[0]+=1
        if count[0]>200000 or depth>40 or not isinstance(node,dict):
            raise ValueError("备份节点数量或深度超出限制")
        tag=node.get("tag")
        attrs=node.get("attributes",{})
        text=node.get("text")
        children=node.get("children",[])
        if not isinstance(tag,str) or not tag or len(tag)>100 or not isinstance(attrs,dict) or any(not isinstance(k,str) or not isinstance(v,str) for k,v in attrs.items()) or (text is not None and not isinstance(text,str)) or not isinstance(children,list):
            raise ValueError("备份节点格式无效")
        result=ET.Element(tag,attrs)
        result.text=text
        for child in children:
            result.append(read(child,depth+1))
        return result
    root=read(payload.get("archive"))
    cache={}
    if payload["version"]==FORMAT_VERSION:
        cache=restore_resources(payload.get("resources"))
        check_manifest(payload,root)
    convs=root.findall("conversation")
    if root.tag!="chatgpt_share_archive" or not convs:
        raise ValueError("备份不包含聊天记录")
    for conv in convs:
        url,sid=validated_url(conv.get("source_url",""))
        if conv.get("share_id") and conv.get("share_id")!=sid:
            raise ValueError("备份分享 ID 不一致")
        conv.set("share_id",sid)
        conv.set("source_url",url)
        msgs=conv.findall("message")
        if not msgs or len(msgs)>100000:
            raise ValueError("备份消息数量无效")
        if conv.get("message_count") and int(conv.get("message_count"))!=len(msgs):
            raise ValueError("备份消息数量与实际不符")
        ids=set()
        for i,msg in enumerate(msgs,1):
            if msg.get("index")!=str(i) or msg.get("role") not in ("user","assistant"):
                raise ValueError("备份消息顺序或角色无效")
            mid=msg.get("id")
            if mid and mid in ids:
                raise ValueError("备份包含重复消息 ID")
            if mid: ids.add(mid)
        conv.set("message_count",str(len(msgs)))
    raw=payload.get("source_data")
    if source_audit(root,raw)["mismatched_conversations"]:
        raise ValueError("归档正文与保存的源会话不一致")
    return (root,raw,cache) if include_resources else (root,raw)
