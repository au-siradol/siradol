"""Build the cacheable site page and a self-contained local copy."""
from pathlib import Path
import base64, json, re
src = Path(__file__).resolve().parent
out = src.parent
template = (src/'page.html.in').read_text()
# Compact the page styles while preserving spaces between selector components.
def compact_style(match):
    css = re.sub(r'/\*.*?\*/', '', match[1], flags=re.S)
    css = re.sub(r'\s*([{};,>])\s*',r'\1',css)
    return '<style>'+re.sub(r': +',':',css)+'</style>'
template = re.sub(r'<style>(.*?)</style>',compact_style,template,flags=re.S)
template = re.sub(r'\n +<', '\n<', template)
survey = json.loads((src/'survey.js').read_text().split('=',1)[1].split(';',1)[0])
# Simplified context wings use footprints. Only the Galleria uses survey polygons.
gallery = {k:v for k,v in survey.items() if k in ('AGallery','BGallery')}

def script(match):
    name = match[1]
    code = (out/name).read_text()
    if name == 'castelvecchio/survey.js':
        code = 'const survey=' + json.dumps(gallery, separators=(',',':')) + ';'
    if name in ('castelvecchio/model.js','castelvecchio/route.js','castelvecchio/canvas.js','castelvecchio/viewer.js'):
        # Preserve statement boundaries and leave vendor licences intact.
        code = '\n'.join(line.strip() for line in code.splitlines()
                         if line.strip() and not line.lstrip().startswith('//'))
    return '<script>\n' + code.replace('</script','<\\/script') + '\n</script>'

local = re.sub(r'<script src="([^"]+)"></script>', script, template)
local = re.sub(r'<link rel="stylesheet" href="([^"?]+)[^"]*">', lambda m:'<style>'+(out/m[1]).read_text()+'</style>',local)
local = re.sub(r'<style>(.*?)</style>',compact_style,local,flags=re.S)
local = local.replace('PREVIEW_DATA',base64.b64encode((src/'preview.png').read_bytes()).decode())
local = local.replace('../index.html','../../index.html')
(out.parent/'studies/Castelvecchio/Castelvecchio-Offline.html').write_text(local)
# Preload the same versioned engine already used by Firminy. Keep the small
# model inline so a new HTML response always uses matching route and geometry.
web = re.sub(r'<script src="(castelvecchio/(?!fabric[.]js)[^"]+)"></script>', script, template)
web = web.replace('data:image/png;base64,PREVIEW_DATA','castelvecchio/preview.png')
web = web.replace('<head>', '''<head>
<link rel="preload" href="three-r160.min.js" as="script">
<link rel="preload" href="orbit-controls-r160.js" as="script">
<link rel="preload" href="castelvecchio/fabric.js" as="script">''')
(out/'castelvecchio.html').write_text(web)
