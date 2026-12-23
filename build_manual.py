"""Build manual.html from the same UI and renderer as the hosted planner."""

import base64
import json
import mimetypes
import posixpath
import re
from pathlib import Path


DIST = Path(__file__).resolve().parent
LOCAL_IMPORT = re.compile(r"""(\bfrom\s+|\bimport\s*(?:\(\s*)?)(['"])(\.{1,2}/[^'"\n]+)\2""")


def data_url(data, mime):
    return 'data:' + mime + ';base64,' + base64.b64encode(data).decode('ascii')


def asset(path):
    mime = mimetypes.guess_type(path.name)[0] or 'application/octet-stream'
    return data_url(path.read_bytes(), mime)


def module_urls():
    # A data: module has no directory; give every local import a named entry in the import map.
    imports = {}
    pending = ['app.js']
    while pending:
        name = pending.pop()
        if 'podves/' + name in imports:
            continue

        def dependency(match):
            target = posixpath.normpath(posixpath.join(posixpath.dirname(name), match[3]))
            if target.startswith('../') or not (DIST / target).is_file():
                raise ValueError(f'Unresolved module in {name}: {target}')
            pending.append(target)
            return match[1] + match[2] + 'podves/' + target + match[2]

        source = (DIST / name).read_text()
        source = LOCAL_IMPORT.sub(dependency, source)
        source = re.sub(r'^//# sourceMappingURL=.*$', '', source, flags=re.MULTILINE)
        imports['podves/' + name] = data_url(source.encode(), 'text/javascript')
    return imports


def stylesheet(match):
    path = DIST / match[1]
    css = re.sub(r'url\(\./([\w./-]+)\)', lambda m: 'url(' + asset(path.parent / m[1]) + ')',
                 path.read_text())
    return '<style>\n' + css + '\n</style>'


def build(folder=DIST):
    html = (folder / 'index.html').read_text().replace('href="../','href="./').replace('src="../','src="./')
    html = html.replace('<script src="./preferences.js"></script>', '<script>globalThis.PODVES_MANUAL_ONLY=true;'+(DIST/'preferences.js').read_text()+'</script>')
    html = re.sub(r'<nav class="language-links">.*?</nav>', '', html)
    # Standalone copies must never request remote ads.
    html = re.sub(r'<!-- Yandex Autoplacement .*?<!-- End Yandex -->\n', '', html, flags=re.S)
    html = re.sub(r'<!-- Yandex\.Metrika counter -->.*?<!-- /Yandex\.Metrika counter -->\n', '', html, flags=re.S)
    if 'yandex.ru/ads/' in html or 'mc.yandex.ru' in html:
        raise ValueError('External advertising or analytics code in standalone build')
    html = re.sub(r'<link rel="stylesheet" href="\./([^"]+)">', stylesheet, html)
    paths = [DIST / 'reference.jpg', DIST / 'vendor/LiberationSans-Regular.ttf', *sorted((DIST/'thumbs').glob('*.png'))]
    assets = {'./' + str(path.relative_to(DIST)): asset(path) for path in paths}
    scripts = (
        '<script>globalThis.PODVES_MANUAL_ONLY=true;globalThis.PODVES_ASSETS=' + json.dumps(assets) + ';</script>\n'
        '<script type="importmap">' + json.dumps({'imports': module_urls()}) + '</script>\n'
        '<script type="module">import "podves/app.js";</script>'
    )
    entry = '<script type="module" src="./app.js"></script>'
    if html.count(entry) != 1:
        raise ValueError('Missing app entry point')
    html = html.replace(entry, scripts)
    policy = "default-src 'none'; script-src 'unsafe-inline' data:; img-src data: blob:; style-src 'unsafe-inline'; font-src data:; connect-src data: blob:; worker-src blob:; base-uri 'none'; form-action 'none'"
    html = html.replace('<meta charset="utf-8">', '<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="' + policy + '">', 1)
    html = html.replace('</head>', '<meta name="robots" content="noindex"></head>')
    license_files = [DIST/'fonts/OFL.txt', *sorted((DIST/'vendor').glob('*LICENSE.txt'))]
    licenses = '\n\n'.join(path.name + '\n' + path.read_text() for path in license_files)
    html = html.replace('</body>', '<script type="text/plain" id="licenses">' + licenses + '</script>\n</body>', 1)
    target = folder / 'manual.html'
    temp = target.with_suffix('.html.tmp')
    temp.write_text(html)
    temp.replace(target)
    print(f'{target} ({target.stat().st_size:,} bytes)')


if __name__ == '__main__':
    from build_locales import localize, PLANNER, LANGS
    localize(DIST,PLANNER)
    for suffix in LANGS.values():
        build(DIST/suffix)
