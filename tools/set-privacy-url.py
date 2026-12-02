"""把 Pages 上的隐私政策地址写进商店文档"""
import io
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = "https://mitsuki0618.github.io/youtube-av-sync/privacy.html"


def patch(name, fn):
    p = os.path.join(ROOT, name)
    s = io.open(p, encoding="utf-8").read()
    s2 = fn(s)
    if s2 == s:
        print(name, "-> 无变化")
    else:
        io.open(p, "w", encoding="utf-8").write(s2)
        print(name, "-> 已更新")


def listing(s):
    old = "| 隐私政策 | `store/PRIVACY.md`（需放到一个可访问的网址） | — |"
    new = "| 隐私政策 | " + URL + " （源文件 `store/PRIVACY.md` / `site/privacy.html`） | — |"
    if old in s:
        return s.replace(old, new)
    return s.replace("`store/PRIVACY.md`（需放到一个可访问的网址）", URL)


def publish(s):
    anchor = "把最终 URL 填进「隐私政策网址」。"
    if anchor not in s:
        return s
    extra = (
        anchor
        + "\n\n**本项目已经配好**：仓库里的 `site/privacy.html` 由 GitHub Pages 托管。"
        + "确认 Settings → Pages → Source = **GitHub Actions** 已开启即可，\n隐私政策网址就是 "
        + URL
    )
    return s.replace(anchor, extra, 1)


def readme(s):
    if "隐私政策" in s:
        return s
    return s


patch("store/LISTING.md", listing)
patch("store/PUBLISH.md", publish)
print("URL:", URL)
