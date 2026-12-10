"""Read a restricted literal presentation tree as static HTML, never run code.
When a tree cannot be safely interpreted, the caller falls back to Markdown.
"""
import json
import re
from html import escape

class Unsupported(ValueError):
    pass

def split_args(text, start):
    # start points at the opening delimiter; honor nested calls/objects/arrays.
    if start >= len(text) or text[start] not in "([{":
        raise Unsupported("expected delimiter")
    pairs = {"(": ")", "[": "]", "{": "}"}
    stack = [pairs[text[start]]]
    result, begin, i = [], start + 1, start + 1
    quote = None
    while i < len(text):
        c = text[i]
        if quote:
            if c == "\\":
                i += 2
                continue
            if c == quote:
                quote = None
        elif c in "\"'"+chr(96):
            quote = c
        elif c in pairs:
            stack.append(pairs[c])
            if len(stack) > 160:
                raise Unsupported("nested expression")
        elif c in ")]}":
            if not stack or c != stack[-1]:
                raise Unsupported("unbalanced expression")
            stack.pop()
            if not stack:
                last = text[begin:i].strip()
                if last or result:
                    result.append(last)
                return result, i + 1
        elif c == "," and len(stack) == 1:
            result.append(text[begin:i].strip())
            begin = i + 1
        i += 1
    raise Unsupported("unterminated expression")

_CONST = re.compile(r'__dilConstants\["(\d+)"\]')
def literal(expr, constants):
    expr = expr.strip()
    match = _CONST.fullmatch(expr)
    if match:
        return constants.get(match.group(1))
    try:
        return json.loads(expr)
    except (ValueError, TypeError):
        return None

def props(expr, constants):
    result = {}
    if not expr.startswith("{"):
        return result
    args, end = split_args(expr, 0)
    if end != len(expr):
        return result
    for arg in args:
        k, sep, value = arg.partition(":")
        key = literal(k, constants)
        if sep and isinstance(key, str):
            result[key] = literal(value, constants)
    return result

def render_static(presentation, component_renderer, checklist=()):
    """Return HTML + rendered component IDs, or None for unknown expressions.
    All text is escaped. Only fixed HTML tags and validated component output
    can enter the result. No JavaScript parser, eval or execution environment.
    """
    code = presentation.get("code")
    constants = presentation.get("constants")
    if not isinstance(code, str) or not isinstance(constants, dict) or len(code) > 1000000:
        return None
    match = re.search(r'\breturn\s+(__dil\.jsx\(__dil\.Fragment,)', code)
    if not match:
        return None
    used = set()
    budget = [20000]
    def node(expr, depth=0):
        budget[0] -= 1
        if budget[0] < 0 or depth > 100:
            raise Unsupported("render limit")
        expr = expr.strip()
        if not expr or expr in ("null", "undefined", "false", "void 0"):
            return ""
        if expr.startswith("("):
            args, end = split_args(expr, 0)
            if end == len(expr) and len(args) == 1:
                return node(args[0], depth+1)
        if expr.startswith("__dilSafe("):
            args, end = split_args(expr, len("__dilSafe"))
            if end != len(expr) or not args:
                raise Unsupported("wrapper")
            fn = re.match(r'^\(\)\s*=>\s*(.*)$', args[0], re.S)
            if not fn:
                raise Unsupported("dynamic wrapper")
            return node(fn.group(1), depth+1)
        if expr.startswith("__dilAutoControls.render("):
            args, end = split_args(expr, len("__dilAutoControls.render"))
            if end != len(expr) or len(args) != 4 or literal(args[0], constants) != "checkbox" or not args[3].startswith("["):
                raise Unsupported("dynamic control")
            children, stop = split_args(args[3], 0)
            if stop != len(args[3]):
                raise Unsupported("control content")
            return '<div class="archive-control">☐ '+"".join(node(x,depth+1) for x in children)+"</div>"
        if expr.startswith("__dil.jsx("):
            args, end = split_args(expr, len("__dil.jsx"))
            if end != len(expr) or len(args) < 2:
                raise Unsupported("element")
            name = literal(args[0], constants)
            if args[0] == "__dil.Fragment":
                name = "fragment"
            p = props(args[1], constants)
            if name is None and re.fullmatch(r"[A-Z][A-Za-z0-9_]*",args[0]):
                name = args[0]
                rid = p.get("__resolutionId")
                rendered = component_renderer(name, rid, p)
                if rendered is not None:
                    if isinstance(rid, str):
                        used.add(rid)
                    return rendered
                raise Unsupported("component")
            if name == "__chatgptClientDefinedWidget":
                # Dynamic widgets cannot execute; preserve the known literal
                # checklist when present, otherwise fall back to Markdown.
                if checklist:
                    return '<section class="extra"><strong>静态清单</strong><ul>'+''.join(
                        '<li>☐ '+escape(label)+('（必需）' if required else '（可选）')+'</li>'
                        for label,required in checklist)+'</ul></section>'
                raise Unsupported("dynamic widget")
            children = "".join(node(x, depth+1) for x in args[2:])
            if name in ("icon","spacer"):
                return ""
            if name == "divider":
                return "<hr>"
            if name == "fragment":
                return children
            if name in ("checkbox","radio","button","radio-group"):
                if name=="checkbox":
                    mark="☑ " if p.get("checked") is True or ("checked" not in p and p.get("defaultChecked") is True) else "☐ "
                else: mark={"radio":"○ ","button":"按钮：","radio-group":""}[name]
                label=p.get("label")
                if not children and isinstance(label,str): children=escape(label)
                return '<div class="archive-control">'+mark+children+"</div>"
            if name in ("select","segmented-control"):
                options=p.get("options")
                if not isinstance(options,list): raise Unsupported("dynamic options")
                value=p.get("value",p.get("defaultValue"))
                parts=[]
                for opt in options:
                    if isinstance(opt,str): label,ov=opt,opt
                    elif isinstance(opt,dict) and isinstance(opt.get("label"),str):
                        label,ov=opt["label"],opt.get("value")
                    else: raise Unsupported("dynamic option")
                    parts.append('<li>'+("● " if value is not None and ov==value else "○ ")+escape(label)+'</li>')
                return '<div class="archive-control">'+children+'<ul>'+"".join(parts)+'</ul></div>'
            if name in ("input","textarea","date-picker","slider"):
                value=p.get("value",p.get("defaultValue"))
                label=p.get("placeholder",p.get("label",""))
                return '<div class="archive-control">'+children+escape(str(label or ""))+'：'+escape(str(value) if isinstance(value,(str,int,float)) else "未保存值")+'</div>'
            if name=="form":
                return '<section class="archive-control">'+children+'</section>'
            if name == "math":
                value = p.get("value")
                if isinstance(value,str):
                    return '<code>'+escape(value)+'</code>'
                raise Unsupported("dynamic math")
            if name == "list":
                tag = "ol" if p.get("marker")=="number" else "ul"
            elif name == "table-cell":
                tag = "th" if p.get("header") is True else "td"
            else:
                tag = {"text":"span","title":"h3","bold":"strong","italic":"em","code":"code",
                       "caption":"small","badge":"span","label":"span","underline":"u",
                       "strikethrough":"s","table":"table","table-row":"tr","list-item":"li",
                       "box":"div","card":"div","row":"div","col":"div","grid":"div",
                       "grid-item":"div","flow":"div","flow-item":"div","blockquote":"blockquote",
                       "pressable":"div","table-section":"tbody","carousel":"div","carousel-item":"div",
                       "popover":"div","popover-trigger":"div","popover-content":"div"}.get(name)
            if tag is None:
                raise Unsupported("unknown element")
            # Text nodes are inline by default; top-level block spacing is
            # assigned by CSS. Keep all literal text, including original escapes.
            cls = ' class="archive-text"' if name=="text" else ' class="archive-badge"' if name=="badge" else ''
            return "<"+tag+cls+">"+children+"</"+tag+">"
        value = literal(expr, constants)
        if isinstance(value,str):
            return escape(value)
        if type(value) in (int,float):
            return escape(str(value))
        if isinstance(value,list) and all(isinstance(x,str) for x in value):
            return escape("\n".join(value))
        raise Unsupported("nonliteral expression")
    try:
        start = match.start(1)
        _, end = split_args(code, start+len("__dil.jsx"))
        html = node(code[start:end])
        if not html.strip():
            return None
        return html, used
    except (Unsupported, RecursionError, TypeError, ValueError):
        return None
