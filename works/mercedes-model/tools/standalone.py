"""Bundle the web viewer with the pinned Three.js modules, offline, with their MIT license."""
import base64,json,re,sys
from pathlib import Path
works=Path(__file__).resolve().parents[2]
lib=Path(sys.argv[1])
def module(key):
    return 'data:text/javascript;base64,'+base64.b64encode((lib/('mbm-'+key+'.js')).read_bytes()).decode()
imports={'three':module('three'),'three/addons/controls/OrbitControls.js':module('controls'),'three/addons/utils/BufferGeometryUtils.js':module('utils')}
dest=works.parent/'outputs/mbm-ref/web'
dest.mkdir(exist_ok=True,parents=True)
for name in ('model','plans'):
    html=(works/f'mercedes-{name}.html').read_text()
    html=re.sub(r'<link rel="stylesheet".*?>','',html)
    html=re.sub(r'<script src="../outputs/.*?</script>','',html)
    html=html.replace('../index.html','Museum-'+('plans' if name=='model' else 'model')+'.html').replace('&larr; Index','Plans' if name=='model' else 'Sections')
    for file in ('geometry.js','mbm-data.js'):
        html=html.replace(f'<script src="mercedes-model/{file}"></script>','<script>\n'+(works/'mercedes-model'/file).read_text()+'\n</script>')
    html=re.sub(r'<script type="importmap">.*?</script>','<!-- Three.js\n'+(lib/'mbm-license').read_text()+'-->\n<script type="importmap">'+json.dumps({'imports':imports})+'</script>',html,flags=re.S)
    if name=='plans':
        html=re.sub(r'<button [^>]*id="tLines".*?</button>','<button id="tLines" hidden></button>',html)
        html=html.replace('Everything above the chosen level is cut away; the plan\'s own lines lie on that level\'s floors, raised or sloped with them. Lines over voids are left out.', 'PDF 35–38 · Level 2 offices +10.62 m · Race hall +11.34 m · Mezzanine +14.22 m')
        html=html.replace('id="status"','id="status" hidden')
    (dest/f'Museum-{name}.html').write_text(html)
