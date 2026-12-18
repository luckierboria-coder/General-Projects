#!/usr/bin/env python3
"""Convert an official ChatGPT data-export ZIP into offline HTML + JSON archives."""
import argparse
from pathlib import Path
import sys

from official_export import import_export_zip
from html_export import export_bundle


def main(argv=None):
    parser = argparse.ArgumentParser(description="Import an official ChatGPT data export ZIP")
    parser.add_argument("zip_file", help="ChatGPT official data export ZIP")
    parser.add_argument("--output", default="chat_archives", help="Output directory (default: chat_archives)")
    args = parser.parse_args(argv)
    source_path = Path(args.zip_file).expanduser().resolve()
    if not source_path.is_file():
        parser.error("ZIP 文件不存在")
    out = Path(args.output).expanduser().resolve()
    out.mkdir(parents=True, exist_ok=True)
    root, raw = import_export_zip(source_path)
    results = []
    for index, conv in enumerate(root.findall("conversation"), 1):
        single = type(root)(root.tag, root.attrib)
        single.append(conv)
        html, backup, report, _ = export_bundle(single, raw, embed_images=False, html=True)
        title = "".join("_" if c in '<>:"/\\|?*' else c for c in (conv.get("title") or "ChatGPT conversation"))
        title = title.strip(" .")[:100] or f"conversation-{index}"
        stem = f"{index:04d}-{title}"
        html_path, json_path = out / (stem + ".html"), out / (stem + ".json")
        html_path.write_text(html, encoding="utf-8")
        json_path.write_text(backup, encoding="utf-8")
        results.append((html_path, json_path, int(conv.get("message_count", "0"))))
    print(f"已导入 {len(results)} 条会话：")
    for html_path, json_path, count in results:
        print(f"- {html_path.name}: {count} 条消息")
        print(f"  JSON: {json_path.name}")
    print(f"输出目录：{out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
