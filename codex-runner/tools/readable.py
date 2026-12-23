#!/usr/bin/env python3
"""readable: a stored copy as headings, paragraphs, list items and table rows, for the website's reading view.
Usage: readable page.html > page.json      {"title": "...", "blocks": [{"k": "h2" | "h3" | "p" | "li" | "tr", "t": "text"}, ...]}
Reads what html2text reads (web pages, .mhtml, Safari .webarchive, .docx, .txt, JATS .xml), and takes the same part of a
page (the <article> or <main> when there is one), so a reviewer sees the text the analysis read. Text only: no markup."""
import json, os, re, sys
from html.parser import HTMLParser

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from html2text import BLOCK, DROP, VOID, docx_text, saved_page  # noqa: E402

HEAD = {"h1": "h2", "h2": "h2", "h3": "h3", "h4": "h3", "h5": "h3", "h6": "h3"}
# JATS (Europe PMC full text): what is not reading matter, and the elements that start a new block
JATS_DROP = {"journal-meta", "article-id", "article-categories", "article-version", "pub-date", "volume", "issue", "fpage", "lpage", "elocation-id",
             "history", "permissions", "counts", "custom-meta-group", "self-uri", "xref-group", "graphic", "media", "object-id", "tex-math",
             "author-notes", "funding-group", "pub-history", "issue-id", "contrib-id", "related-article", "processing-meta"}
JATS_BLOCK = {"p": "p", "article-title": "h2", "title": "h3", "list-item": "li", "tr": "tr", "contrib-group": "p", "aff": "p", "ref": "li",
              "caption": "p", "abstract": None, "sec": None, "fig": None, "table-wrap": None, "disp-quote": "p", "kwd-group": "p", "fn": "p",
              "ack": None, "app": None}
JATS_SPACED = {"surname", "given-names", "name", "contrib", "td", "th", "kwd", "label", "person-group", "source", "year", "article-title", "mixed-citation"}


class Reader(HTMLParser):
    def __init__(self, xml=False):
        super().__init__(convert_charrefs=True)
        self.xml, self.stack, self.drop, self.title = xml, [], 0, ""
        self.kind, self.buf, self.out = "p", [], []       # out: (kind, text, the regions it lies in)

    def flush(self, kind="p"):
        t = re.sub(r"\s+", " ", "".join(self.buf)).strip(" |")
        if t:
            self.out.append((self.kind, t, {r for r in ("article", "main", "body") if r in self.stack}))
        self.buf, self.kind = [], kind

    def handle_starttag(self, tag, attrs):
        if self.xml:
            return self.xml_start(tag)
        if tag in VOID:
            if tag == "br" and not self.drop:
                self.flush(self.kind)
            return
        if not self.drop and tag in BLOCK and not ({"td", "th", "li"} & set(self.stack[-3:]) and tag in ("p", "div")):
            self.flush(HEAD.get(tag) or ("li" if tag == "li" else "tr" if tag == "tr" else "p"))
        if tag in ("td", "th"):
            self.buf.append(" | ")
        self.stack.append(tag)
        self.drop += tag in DROP

    def handle_endtag(self, tag):
        if tag in VOID or tag not in self.stack:
            return
        if not self.drop and (tag in JATS_BLOCK if self.xml else tag in BLOCK) and not ({"td", "th", "li"} & set(self.stack[-4:-1]) and tag in ("p", "div")):
            self.flush()
        while self.stack:
            t = self.stack.pop()
            self.drop -= t in (JATS_DROP if self.xml else DROP)
            if t == tag:
                break
        if self.xml and not self.drop and tag in JATS_SPACED:
            self.buf.append(" | " if tag in ("td", "th") else ", " if tag in ("contrib", "kwd") else " ")

    def xml_start(self, tag):
        inside_ref = "ref" in self.stack
        if not self.drop and tag in JATS_BLOCK and not inside_ref and not (tag == "p" and {"list-item", "td", "th", "caption"} & set(self.stack[-2:])):
            self.flush(JATS_BLOCK[tag] or "p")
        self.stack.append(tag)
        self.drop += tag in JATS_DROP

    def handle_startendtag(self, tag, attrs):
        if not self.xml:
            self.handle_starttag(tag, attrs)

    def handle_data(self, data):
        if "title" in self.stack and not self.xml:
            if "svg" not in self.stack:
                self.title += data
            return
        if self.xml and not self.title and self.stack[-1:] == ["article-title"] and "ref" not in self.stack and data.strip():
            self.title = data.strip()
        if not self.drop:
            self.buf.append(data)


def main():
    path = sys.argv[1]
    low = path.lower()
    title = ""
    if low.endswith((".docx", ".txt")):
        text = docx_text(path) if low.endswith(".docx") else open(path, encoding="utf-8", errors="replace").read()
        blocks = [{"k": "p", "t": re.sub(r"\s+", " ", x).strip()} for x in re.split(r"\n\s*\n|\n", text) if x.strip()]
    else:
        raw, enc = saved_page(path)
        m = re.search(rb'charset=["\']?([\w-]+)', raw[:4000], re.I)
        try:
            doc = raw.decode(enc or (m.group(1).decode() if m else "utf-8"), errors="replace")
        except LookupError:
            doc = raw.decode("utf-8", errors="replace")
        r = Reader(xml=low.endswith(".xml") or doc.lstrip().startswith("<?xml") and "<html" not in doc[:2000].lower())
        r.feed(doc)
        r.close()
        r.flush()
        title = re.sub(r"\s+", " ", r.title).strip()
        chosen = r.out
        if not r.xml:   # the same choice as html2text: the first region with some text
            for region in ("article", "main", "body"):
                part = [x for x in r.out if region in x[2]]
                if sum(len(x[1]) for x in part) >= 200:
                    chosen = part
                    break
        blocks = [{"k": k, "t": t} for k, t, _ in chosen]
    json.dump({"title": title, "blocks": blocks[:8000]}, sys.stdout, ensure_ascii=False)


if __name__ == "__main__":
    main()
