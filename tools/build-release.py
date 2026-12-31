"""打包 Chrome 应用商店上传包：包含运行必需文件和许可文本，manifest.json 位于压缩包根部。

输出：dist/youtube-av-sync-<version>.zip
"""
import hashlib
import json
import os
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "dist")

# 按目录和文件名列出运行文件与许可文本，排除开发工具和其他文档。
INCLUDE_DIRS = ["src", "icons", "_locales"]
INCLUDE_FILES = ["manifest.json", "background.js", "popup.html", "LICENSE"]
EXCLUDE_EXT = {".md", ".zip", ".ps1", ".py", ".mjs"}

FIXED_TIME = (2020, 1, 1, 0, 0, 0)


def collect():
    files = []
    for name in INCLUDE_FILES:
        p = os.path.join(ROOT, name)
        if not os.path.isfile(p):
            raise SystemExit(f"缺少必需文件：{name}")
        files.append(name)
    for d in INCLUDE_DIRS:
        base = os.path.join(ROOT, d)
        if not os.path.isdir(base):
            raise SystemExit(f"缺少目录：{d}")
        for dirpath, _dirnames, filenames in os.walk(base):
            for fn in sorted(filenames):
                if os.path.splitext(fn)[1].lower() in EXCLUDE_EXT:
                    continue
                rel = os.path.relpath(os.path.join(dirpath, fn), ROOT).replace(os.sep, "/")
                files.append(rel)
    return sorted(set(files), key=lambda s: (s.count("/"), s))


def validate_manifest():
    with open(os.path.join(ROOT, "manifest.json"), encoding="utf-8") as f:
        m = json.load(f)
    problems = []
    name, desc = m.get("name", ""), m.get("description", "")
    if len(name) > 45:
        problems.append(f"name 超过 45 字符：{len(name)}")
    if len(desc) > 132:
        problems.append(f"description 超过 132 字符：{len(desc)}")
    if m.get("manifest_version") != 3:
        problems.append("manifest_version 不是 3")
    version = m.get("version", "")
    parts = version.split(".")
    if not (1 <= len(parts) <= 4) or not all(p.isdigit() and 0 <= int(p) <= 65535 for p in parts):
        problems.append(f"version 不合法：{version}")
    if problems:
        raise SystemExit("清单校验失败：\n  - " + "\n  - ".join(problems))
    return m


def main():
    m = validate_manifest()
    version = m["version"]
    os.makedirs(DIST, exist_ok=True)
    out = os.path.join(DIST, f"youtube-av-sync-{version}.zip")

    files = collect()
    total = 0
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for rel in files:
            full = os.path.join(ROOT, rel)
            info = zipfile.ZipInfo(rel, date_time=FIXED_TIME)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            with open(full, "rb") as f:
                data = f.read()
            z.writestr(info, data)
            total += len(data)

    raw = open(out, "rb").read()
    digest = hashlib.sha256(raw).hexdigest()
    print(f"版本      : {version}  ({m['name']})")
    print(f"文件数    : {len(files)}   原始 {total/1024:.1f} KB")
    print(f"压缩包    : {out}")
    print(f"大小      : {len(raw)/1024:.1f} KB")
    print(f"SHA-256   : {digest}")
    print("内容清单  :")
    for rel in files:
        print(f"   {rel}")


if __name__ == "__main__":
    main()
