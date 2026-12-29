#!/usr/bin/env python3
"""子集化字型 → assets/fonts/*.woff（需要 fontTools：pip install fonttools）

只保留網頁實際用到的字元，讓字型檔案小到可以放進專案與離線單檔版。
新增語錄後若出現系統字型替代的字，重新執行本程式即可：

    python3 tools/build_fonts.py --mono-regular <JetBrainsMono-Regular.ttf> \
        --mono-bold <JetBrainsMono-Bold.ttf> --tc <NotoSansTC[wght].ttf>

字型皆為 SIL Open Font License 1.1（見 assets/fonts/LICENSE.txt）。
"""
import argparse, json, pathlib
from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "fonts"

ASCII = "".join(chr(c) for c in range(0x20, 0x7F))
EXTRA = "■□▋█░▒▓─│┌┐└┘├┤…←→↑↓×²³·•°±≤≥≠÷√π∞「」『』《》〈〉、。，．：；！？（）【】～—　％＋－＝／＼＃＄＆＊＠"


def used_text():
    s = set(ASCII + EXTRA)
    for p in [ROOT / "index.html", *ROOT.glob("js/*.js"), *ROOT.glob("data/*.json")]:
        s.update(p.read_text(encoding="utf-8"))
    # 時鐘的星期、數字等
    s.update("日一二三四五六週年月0123456789")
    return "".join(sorted(c for c in s if ord(c) >= 0x20))


def make(src, dst, text, family):
    opts = subset.Options()
    opts.flavor = "woff"
    opts.layout_features = ["*"]
    opts.name_IDs = ["*"]
    opts.notdef_outline = True
    font = TTFont(src)
    sub = subset.Subsetter(options=opts)
    sub.populate(text=text)
    sub.subset(font)
    font.flavor = "woff"
    font.save(dst)
    print(f"{family}: {dst.name} {dst.stat().st_size/1024:.1f} KB")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--mono-regular", required=True)
    ap.add_argument("--mono-bold", required=True)
    ap.add_argument("--tc", required=True)
    a = ap.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    text = used_text()
    make(a.mono_regular, OUT / "gsat-mono-regular.woff", ASCII + EXTRA, "mono")
    make(a.mono_bold, OUT / "gsat-mono-bold.woff", ASCII + EXTRA, "mono-bold")
    make(a.tc, OUT / "gsat-tc.woff", text, "tc")


if __name__ == "__main__":
    main()
