"""Generate crawlable English and Spanish pages from both Russian entry points."""
from pathlib import Path
import json
import re
import shutil

ROOT = Path(__file__).resolve().parent
GUIDE = ROOT.parent / 'Dehydrohaloalkan.github.io'
HOST = 'https://dehydrohaloalkan.github.io/'
PLANNER = HOST + 'floating-tree-studio/'
LANGS = {'ru':'', 'en':'en/', 'es':'es/'}
WORDS = json.loads((ROOT/'translations.js').read_text().removeprefix('export default ').strip().rstrip(';'))
PHRASE = re.compile(r'[а-яА-ЯёЁ]+(?:[а-яА-ЯёЁ0-9A-Za-z.,:?! ·«»()№%–—/+_\-× ]*[а-яА-ЯёЁ])?')


def localize(folder, address):
    template = (folder/'index.html').read_text()
    template = re.sub(r'<nav class="language-links">.*?</nav>', '', template)
    links = '\n'.join(f'<link rel="alternate" hreflang="{lang}" href="{address}{suffix}">'
                      for lang,suffix in {**LANGS,'x-default':'en/'}.items())
    template = re.sub(r'<link rel="alternate" hreflang=.*?\n','',template)
    template = template.replace('<meta property="og:type"',links+'\n<meta property="og:type"')
    for lang, suffix in LANGS.items():
        html = template
        if suffix:
            column = ['en','es'].index(lang)
            html = PHRASE.sub(lambda match: WORDS[match[0]][column], template)
            html = html.replace('<html lang="ru">',f'<html lang="{lang}">')
            html = re.sub(r'"inLanguage":\s*"ru"',f'"inLanguage":"{lang}"',html)
            html = html.replace('3D-designer','3D designer').replace('3D-model','3D model')
            html = html.replace('3D-diseñador','Diseñador 3D').replace('3D-modelo','Modelo 3D')
            html = html.replace('href="./','href="../').replace('src="./','src="../').replace('url(./ridge','url(../ridge')
            html = re.sub(r'(?<!hreflang="ru" href=")'+re.escape(address)+r'(?=["#])',address+suffix,html)
            html = html.replace('href="'+HOST+'"','href="'+HOST+suffix+'"') if folder==ROOT else html
            html = html.replace('href="/floating-tree-studio/"',f'href="/floating-tree-studio/{suffix}"')
            if lang=='en':
                html = html.replace('»','”').replace('«','“')
                html = re.sub(r'(\d),(\d+ m)',r'\1.\2',html)
            else:
                html = re.sub(r'<summary>(?=[^<]+\?</summary>)','<summary>¿',html)
                html = html.replace('"name": "Cómo ', '"name": "¿Cómo ').replace('"name": "Cuánto ', '"name": "¿Cuánto ').replace('"name": "Por qué ', '"name": "¿Por qué ')
        names = {'ru':'Русский','en':'English','es':'Español'}
        alternatives = ' · '.join(
            f'<a lang="{code}" hreflang="{code}" href="{address}{path}">{names[code]}</a>'
            for code,path in LANGS.items() if code != lang)
        html = html.replace('</footer>',f'<nav class="language-links">{alternatives}</nav></footer>')
        target = folder / suffix
        target.mkdir(exist_ok=True)
        for block in re.findall(r'<script type="application/ld\+json">(.*?)</script>',html,re.S):
            json.loads(block)
        (target/'index.html').write_text(html)
    pages = [address] if folder==ROOT else [HOST,PLANNER]
    urls = ''.join(f'  <url><loc>{page}{suffix}</loc></url>\n' for page in pages for suffix in LANGS.values())
    (folder/'sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+urls+'</urlset>\n')


if __name__ == '__main__':
    localize(ROOT,PLANNER)
    if (GUIDE/'index.html').exists():
        shutil.copyfile(ROOT/'preferences.js', GUIDE/'preferences.js')
        localize(GUIDE,HOST)
