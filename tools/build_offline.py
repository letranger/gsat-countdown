#!/usr/bin/env python3
"""產生：
  1. dist/gsat-offline.html：單一 HTML 離線版
  2. data/data.js：config.json + quotes.json 的快照，讓直接雙擊 index.html 也能運作

把 CSS、JavaScript、字型（base64）、config.json、quotes.json 全部內嵌，
可直接雙擊開啟，不受瀏覽器對 file:// 讀取 JSON 的限制。
只使用 Python 標準函式庫：

    python3 tools/build_offline.py

修改 data/*.json 或程式後，請重新執行本程式以更新離線版。
"""
import base64, json, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"


def read(rel):
    return (ROOT / rel).read_text(encoding="utf-8")


def inline_fonts(css):
    def repl(m):
        rel = m.group(1)
        path = (ROOT / "css" / rel).resolve()
        if not path.exists():
            print(f"  ! 找不到字型 {rel}，離線版將使用系統字型", file=sys.stderr)
            return m.group(0)
        data = base64.b64encode(path.read_bytes()).decode("ascii")
        return f'url("data:font/woff;base64,{data}")'
    return re.sub(r'url\("(\.\./assets/fonts/[^"]+\.woff)"\)', repl, css)


def safe_script(text):
    # 避免內容中的 </script> 提前結束 script 標籤
    return text.replace("</script", "<\\/script")


def main():
    html = read("index.html")
    config = json.loads(read("data/config.json"))
    quotes = json.loads(read("data/quotes.json"))

    css = inline_fonts(read("css/style.css"))
    html, n = re.subn(r'<link rel="stylesheet" href="css/style.css">',
                      lambda _m: f"<style>\n{css}\n</style>", html)
    assert n == 1, "找不到 style.css 連結"

    embedded = json.dumps({"config": config, "quotes": quotes}, ensure_ascii=False)

    snap = ROOT / "data" / "data.js"
    snap.write_text(
        "/* 自動產生，請勿手動編輯。來源：data/config.json、data/quotes.json\n"
        " * 修改 JSON 後請執行 python3 tools/build_offline.py 更新本檔。\n"
        " * 用途：直接雙擊 index.html（file://）時瀏覽器無法讀取 JSON，改用此快照。 */\n"
        f"window.GSAT_DATA_SNAPSHOT = {safe_script(embedded)};\n", encoding="utf-8")
    print(f"已產生 {snap.relative_to(ROOT)}")

    html, n = re.subn(r'<script src="data/data.js"></script>\n?', "", html)
    assert n == 1, "找不到 data/data.js 的 script 標籤"
    first = True

    def script_repl(m):
        nonlocal first
        src = m.group(1)
        out = ""
        if first:
            out += f"<script>window.GSAT_EMBEDDED = {safe_script(embedded)};</script>\n"
            first = False
        out += f"<script>/* {src} */\n{safe_script(read(src))}\n</script>"
        return out

    html, n = re.subn(r'<script src="(js/[^"]+\.js)"></script>', script_repl, html)
    assert n == 4, f"預期 4 個 script，實際 {n}"

    DIST.mkdir(exist_ok=True)
    out = DIST / "gsat-offline.html"
    out.write_text(html, encoding="utf-8")
    print(f"已產生 {out.relative_to(ROOT)}（{out.stat().st_size/1024:.0f} KB，語錄 {len(quotes['quotes'])} 則，目標 {config['targetDate']}）")


if __name__ == "__main__":
    main()
