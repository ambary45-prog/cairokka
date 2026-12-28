"""Builds docs/index.html (the GitHub Pages site) from web/ and src/."""
import pathlib

root = pathlib.Path(__file__).resolve().parent
read = lambda p: (root / p).read_text(encoding='utf-8')

html = read('web/Index.html')
html = html.replace("<?!= include('Styles') ?>", read('web/Styles.html'))
html = html.replace("<?!= include('Logo') ?>", read('web/Logo.html').strip())
server = [read('web/local_backend.js'), read('web/price_list.js')] + [read('src/' + f) for f in ('Logic.gs', 'Auth.gs', 'Code.gs', 'Pos.gs', 'Demo.gs')]
# The local engine only starts when no shared backend is configured
app = '<script>\n' + '\n'.join(server) + '\n</script>\n' + read('web/App.html')
html = html.replace("<?!= include('App') ?>", app)

docs = root / 'docs'
docs.mkdir(exist_ok=True)
(docs / 'index.html').write_text(html, encoding='utf-8', newline='\n')
config = docs / 'config.js'
if not config.exists():
    config.write_text("""// Leave empty: each browser keeps its own data (no Google account needed).
// To share data between devices, paste your Apps Script web app URL (ends with /exec).
window.CAIROKKA_API = '';
""", encoding='utf-8', newline='\n')
print('docs/index.html', len(html))
