"""Validate imported post/comment identities and parent closure offline."""
import json

from .core import require


def content_counts(blob):
    require(not blob.startswith(b"\xef\xbb\xbf"), "内容文件须使用无BOM的UTF-8，以兼容平台JSONL读取器")
    rows = []
    for line_number, line in enumerate(blob.decode("utf-8-sig").splitlines(), 1):
        if not line.strip():
            continue
        row = json.loads(line)
        require(isinstance(row, dict), f"第{line_number}行须为JSON对象")
        require(isinstance(row.get("kind", "post"), str) and row.get("kind", "post") in {"post", "comment"}, f"第{line_number}行kind无效")
        for key in ("post_id", "author_id", "text"):
            require(isinstance(row.get(key), str) and row[key].strip(), f"第{line_number}行缺少有效{key}")
        rows.append(row)
    posts, comments = {}, {}
    for row in rows:
        if row.get("kind") != "comment":
            pid = row["post_id"]
            require(pid not in posts, f"帖子ID重复：{pid}")
            posts[pid] = row
    require(posts, "内容池至少需要一条帖子")
    for row in rows:
        if row.get("kind") != "comment":
            continue
        cid = row.get("comment_id")
        require(isinstance(cid, str) and cid.strip(), "评论缺少有效comment_id")
        require(cid not in comments and cid not in posts, f"评论ID重复或与帖子冲突：{cid}")
        require(row["post_id"] in posts, f"评论所属帖子不存在：{cid}")
        parent = row.get("parent_id")
        if parent is not None:
            require(isinstance(parent, str) and parent in comments, f"父评论须存在且排在回复之前：{cid}")
            require(comments[parent]["post_id"] == row["post_id"], f"父子评论不属于同一帖子：{cid}")
        comments[cid] = row
    return dict(content=len(rows), posts=len(posts), comments=len(comments))
