#!/usr/bin/env python3
"""Stamp every local stylesheet and script link with the file's own content hash.

Why: GitHub Pages serves files with a long cache lifetime and no version in the
URL, so a browser that already has editor.css keeps it after a fix ships. A query
string that changes with the file makes each release a new URL for the browser,
and nobody has to remember to bump a number.

Run from the repo root after any change to a css or js file:

    python3 build/stamp-assets.py

It rewrites only the ?v= query on <link rel="stylesheet" href> and <script src>
pointing at local files, leaves remote URLs alone, and reports any link whose
target is missing.
"""
import hashlib, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LINK = re.compile(r'(<link\b[^>]*\bhref=")([^"]+)(")', re.I)
SCRIPT = re.compile(r'(<script\b[^>]*\bsrc=")([^"]+)(")', re.I)

def digest(path):
    h = hashlib.md5()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 16), b''):
            h.update(chunk)
    return h.hexdigest()[:8]

def stamp(html_path, text, tag_re, missing):
    def fix(m):
        url = m.group(2)
        if re.match(r'^([a-z]+:)?//', url, re.I) or url.startswith('data:'):
            return m.group(0)
        if tag_re is LINK and 'stylesheet' not in m.group(0).lower():
            return m.group(0)
        base, _, _frag = url.partition('#')
        clean = base.split('?')[0]
        if not clean:
            return m.group(0)
        target = os.path.normpath(os.path.join(os.path.dirname(html_path), clean))
        if not os.path.isfile(target):
            missing.append((html_path, url))
            return m.group(0)
        return m.group(1) + clean + '?v=' + digest(target) + m.group(3)
    return tag_re.sub(fix, text)

def main():
    changed, missing = [], []
    for dirpath, _dirs, files in os.walk(ROOT):
        if '.git' in dirpath.split(os.sep):
            continue
        for name in files:
            if not name.endswith('.html'):
                continue
            p = os.path.join(dirpath, name)
            with open(p, encoding='utf-8') as f:
                before = f.read()
            after = stamp(p, before, LINK, missing)
            after = stamp(p, after, SCRIPT, missing)
            if after != before:
                with open(p, 'w', encoding='utf-8') as f:
                    f.write(after)
                changed.append(os.path.relpath(p, ROOT))
    for c in changed:
        print('stamped', c)
    for p, url in missing:
        print('MISSING', os.path.relpath(p, ROOT), '->', url, file=sys.stderr)
    print('%d file(s) stamped, %d missing target(s)' % (len(changed), len(missing)))
    return 1 if missing else 0

if __name__ == '__main__':
    sys.exit(main())
