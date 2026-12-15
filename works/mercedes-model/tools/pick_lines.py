"""Lines of one spot of a plan, sorted by kind, for the user to pick in the browser.

The user (2026-12-15): when something is fixed, draw the PDF plan's own lines over the
plan, say what each kind is, and let the user choose which lines to use.

Run:  python pick_lines.py                       the three cores still in doubt
      python pick_lines.py <job> <page> <core>   a core (TL, R or B) on a plan page
      python pick_lines.py <job> <page> x0,y0,x1,y1   any box (PDF pt)
Writes outputs/mbm-ref/pick/ (not in git: it holds crops of the book's plans):
  <job>.png   the plan page cropped to the spot
  <job>.json  every line and wall piece in the spot, by kind, and the model's current outline
  index.html  the picking page; open index.html?job=<job>.  'บันทึก' downloads
              pick-<job>.json with the chosen pieces (ids and their points in pt and in metres)
"""
import json, math, os, sys
import fitz
from shapely.geometry import Polygon, LineString, box as Box
from shapely.ops import unary_union

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_data import doc, flat, cores, CX, CY, PT_PER_M as K

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', '..', 'outputs', 'mbm-ref', 'pick')
ZOOM = 8                      # px per pt of the crop
MARGIN = 4.0                  # m round the core's rectangle

# Pens, by their width against the spot's widest black pen (0.60 pt on p.36, 0.64 on p.35).
# What each draws is read off pp.35-36 by drawing every pen on its own (my reading, see note).
PENS = [
    (1.00, 'pen-cut',   'ขอบผนังที่ถูกตัด (เส้นหนาสุด)', 'ขอบของผนังคอนกรีตหนาไส้เทา: ผนัง core ผนังโถง', '#d62728'),
    (0.82, 'pen-wall',  'ขอบผนังบาง', 'ผนังกั้นห้อง ห้องน้ำ ห้องเก็บของ', '#ff7f0e'),
    (0.62, 'pen-lift',  'ขอบลิฟต์แก้ว ลูกศรระดับ', 'ขอบ pulpit ของลิฟต์ ลูกศรป้ายระดับ หน้าผนังบางส่วน', '#9467bd'),
    (0.53, 'pen-shaft', 'ช่องลิฟต์ ขอบบันได ราวโค้ง', 'กากบาทช่องลิฟต์ ขอบบันได ขอบโถงโค้ง', '#1f77b4'),
    (0.48, 'pen-048',   'เส้นปากกา 0.29', 'มีน้อยมาก', '#17becf'),
    (0.40, 'pen-door',  'ประตู ขั้นบันได เส้นประ', 'วงประตู ขั้นบันได เส้นของที่อยู่เหนือศีรษะ', '#2ca02c'),
    (0.20, 'pen-label', 'ป้ายห้อง เส้นชี้ รายละเอียดเล็ก', 'กรอบป้ายห้อง เส้นชี้ป้าย ของเล็ก', '#8c564b'),
]
AREAS = [
    ('fill-thick', 'ผนังหนาไส้เทา (พื้นที่)', 'แถบเทาและดำในผังรวมกัน หนากว่า 0.2 ม. (ที่โมเดลใช้ตอนนี้)', '#e377c2'),
    ('fill-thin',  'ผนังไส้เทาที่บางกว่า 0.2 ม.', 'แถบเทาและดำที่บาง เช่นผนังบางของ core', '#bcbd22'),
    ('fill-light', 'พื้นที่เทาอ่อน', 'พื้นที่ระบายเทาอ่อนในผัง', '#aaaaaa'),
]
OTHER = [('pen-grey', 'เส้นสีเทา', 'เส้นที่ไม่ใช่สีดำ', '#7f7f7f'),
         ('pen-other', 'เส้นอื่น', 'สีอื่น', '#000000')]


def to_pt(ring): return [[round(x * K + CX, 2), round(-n * K + CY, 2)] for x, n in ring]
def rp(pts): return [[round(x, 2), round(y, 2)] for x, y in pts]


def extract(job, page, spot):
    if isinstance(spot, str):                           # a core: its rectangle (from p.41) + margin
        rect = Polygon(to_pt(cores()[spot]))
        x0, y0, x1, y1 = rect.bounds
        bx = (x0 - MARGIN * K, y0 - MARGIN * K, x1 + MARGIN * K, y1 + MARGIN * K)
        label = 'core %s, PDF p.%d' % (spot, page)
    else:
        rect, bx, label = None, spot, 'PDF p.%d, box %s' % (page, ','.join('%g' % v for v in spot))
    area = Box(*bx)
    D = doc[page - 1].get_drawings()
    inside = lambda r: not (r.x1 < bx[0] or r.x0 > bx[2] or r.y1 < bx[1] or r.y0 > bx[3])
    top = max(round(d.get('width') or 0, 2) for d in D           # the widest black pen in the spot
              if d['type'] != 'f' and max(d.get('color') or (0,)) < 0.05 and inside(d['rect']))
    items = []
    # -- pens: one item per drawn stroke
    for i, d in enumerate(D):
        if d['type'] == 'f': continue
        r = d['rect']
        if r.x1 < bx[0] or r.x0 > bx[2] or r.y1 < bx[1] or r.y0 > bx[3]: continue
        w, col = round(d.get('width') or 0, 2), d.get('color') or (0, 0, 0)
        if max(col) < 0.05:
            kind = min(PENS, key=lambda p: abs(p[0] - w / top))[1]
        elif abs(col[0] - col[1]) < 0.05 and abs(col[1] - col[2]) < 0.05:
            kind = 'pen-grey'
        else:
            kind = 'pen-other'
        for k, poly in enumerate(flat(d)):
            if len(poly) < 2 or not LineString(poly).intersects(area): continue
            items.append(dict(id='d%d.%d' % (i, k), kind=kind, type='line', w=w,
                              len=round(LineString(poly).length / K, 2), pts=rp(poly)))
    # -- areas: the grey and black hatch merged (as wall_mass in build_data), and the light grey
    hatch, light = [], []
    for d in D:
        f = d.get('fill')
        if d['type'] != 'f' or not f: continue
        r = d['rect']
        if r.x1 < bx[0] - 20 or r.x0 > bx[2] + 20 or r.y1 < bx[1] - 20 or r.y0 > bx[3] + 20: continue
        dark = max(f) < 0.05 or all(abs(v - 0.7) < 0.03 for v in f[:3])
        pale = all(abs(v - 0.89) < 0.03 for v in f[:3])
        if not (dark or pale): continue
        for poly in flat(d):
            if len(poly) >= 3:
                g = Polygon(poly).buffer(0)
                if g.is_empty: continue
                (hatch if dark else light).append(g.buffer(0.01 * K) if dark else g)
    def polys(g): return [q for q in getattr(g, 'geoms', [g]) if q.geom_type == 'Polygon' and not q.is_empty]
    pieces = []
    for q in polys(unary_union(hatch)):
        if not q.intersects(area) or q.area < 0.05 * K * K: continue
        thick = q.area > 0.3 * K * K and not q.buffer(-0.1 * K).is_empty
        pieces.append((q, 'fill-thick' if thick else 'fill-thin'))
    pieces += [(q, 'fill-light') for q in polys(unary_union(light)) if q.intersects(area) and q.area > 0.05 * K * K]
    used = set()
    if rect is not None:                                # the pieces the model's core is made from now
        seed, zone = rect.buffer(-0.6 * K), rect.buffer(0.8 * K)
        thick = [(j, q) for j, (q, kd) in enumerate(pieces) if kd == 'fill-thick' and q.intersects(zone)]
        U = unary_union([q for j, q in thick if q.intersects(seed)] or [Polygon()])
        used = {j for j, q in thick if q.intersects(seed)}
        while True:
            near = [(j, q) for j, q in thick if j not in used and q.distance(U) < 1.0 * K]
            if not near: break
            used |= {j for j, q in near}; U = unary_union([U] + [q for j, q in near])
    picks = [p for p in json.load(open(os.path.join(HERE, 'picks.json')))
             if p['page'] == page and p['core'] == spot] if os.path.exists(os.path.join(HERE, 'picks.json')) else []
    if picks:                                           # the user's own pick is the default
        from shapely.geometry import Point
        pp = [Point(*q) for q in picks[0]['walls']]
        used = {j for j, (q, kd) in enumerate(pieces) if any(q.buffer(0.02 * K).contains(t) for t in pp)}
    for j, (q, kd) in enumerate(pieces):
        q = q.simplify(0.01 * K)
        items.append(dict(id='a%d' % j, kind=kd, type='area', area=round(q.area / K / K, 2),
                          pts=rp(q.exterior.coords), holes=[rp(h.coords) for h in q.interiors],
                          sel=j in used))
    # -- the model's outline now (mbm-data.js)
    drop = [d for p in picks for d in p.get('drop', [])] if rect is not None else []
    model = []
    if rect is not None:
        s = open(os.path.join(HERE, '..', 'mbm-data.js')).read()
        data = json.loads(s[s.index('{'):s.rindex('}') + 1])
        model = [to_pt(c['outer']) for c in data['core_levels'] if c['core'] == spot and c['page'] == page]
    kinds = [dict(key=k, name=n, note=t, color=c) for _, k, n, t, c in PENS] + \
            [dict(key=k, name=n, note=t, color=c) for k, n, t, c in AREAS + OTHER]
    for kd in kinds:
        kd['count'] = sum(1 for it in items if it['kind'] == kd['key'])
    kinds = [kd for kd in kinds if kd['count']]
    os.makedirs(OUT, exist_ok=True)
    pix = doc[page - 1].get_pixmap(matrix=fitz.Matrix(ZOOM, ZOOM), clip=fitz.Rect(*bx))
    pix.save(os.path.join(OUT, job + '.png'))
    json.dump(dict(job=job, label=label, page=page, box=[round(v, 2) for v in bx], pt_per_m=K,
                   centre=[CX, CY], top_pen=top, kinds=kinds, items=items, model=model, drop=drop),
              open(os.path.join(OUT, job + '.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    print(job, label, len(items), 'pieces,', len(used), 'used by the model now')
    return dict(job=job, label=label)


PAGE = r'''<!DOCTYPE html>
<html lang="th"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>เลือกเส้นจากผัง</title>
<style>
*{box-sizing:border-box}
body{margin:0;font:13px/1.45 -apple-system,"Helvetica Neue",Helvetica,Arial,sans-serif;color:#111;background:#fff;display:flex;height:100vh;overflow:hidden}
#view{flex:1;position:relative;background:#f4f4f4;overflow:hidden;cursor:grab}
#view.drag{cursor:grabbing}
svg{width:100%;height:100%;display:block}
#side{width:340px;border-left:1px solid #ddd;padding:14px 16px;overflow:auto;display:flex;flex-direction:column;gap:12px}
h1{font-size:14px;margin:0}
.sub{color:#777}
.jobs a{margin-right:10px;color:#111}
.jobs a.on{font-weight:600;text-decoration:none}
.kind{display:grid;grid-template-columns:14px 1fr auto;gap:2px 8px;align-items:start;padding:6px 0;border-top:1px solid #eee}
.sw{width:14px;height:14px;margin-top:2px;border-radius:2px}
.kname{font-weight:600}
.knote{grid-column:2/4;color:#777;font-size:12px}
.kbtn{grid-column:2/4;display:flex;gap:6px}
button{font:inherit;font-size:12px;background:#fff;border:1px solid #ccc;border-radius:3px;padding:2px 8px;cursor:pointer}
button:hover{border-color:#111}
.cnt{color:#555;font-variant-numeric:tabular-nums}
#info{min-height:58px;background:#fafafa;border:1px solid #eee;padding:6px 8px;font-size:12px}
.hid{opacity:.35}
#save{background:#111;color:#fff;border-color:#111;padding:6px 12px;font-size:13px}
.help{color:#777;font-size:12px}
</style></head><body>
<div id="view"><svg id="svg"></svg></div>
<div id="side">
  <div><h1 id="title">เลือกเส้นจากผัง</h1><div class="sub" id="label"></div></div>
  <div class="jobs" id="jobs"></div>
  <div class="help">กดที่เส้นหรือพื้นที่เพื่อสลับ เอา / ไม่เอา · เส้นเข้ม = เอา · เส้นจาง = ไม่เอา · หมุนล้อเมาส์เพื่อซูม ลากเพื่อเลื่อน · เส้นประดำ = ขอบ core ในโมเดลตอนนี้ · ลายขีดเทา = ส่วนที่ตัดทิ้ง</div>
  <div id="kinds"></div>
  <div id="info">ชี้ที่เส้นเพื่อดูว่าเป็นเส้นอะไร</div>
  <div style="display:flex;gap:6px;flex-wrap:wrap">
    <button id="save">บันทึก</button><button id="reset">กลับค่าเริ่มต้น</button><button id="none">ไม่เอาทั้งหมด</button><button id="model">ซ่อน/แสดงขอบโมเดล</button><button id="bg">ซ่อน/แสดงผัง</button>
  </div>
  <div class="cnt" id="total"></div>
</div>
<script>
const JOBS = __JOBS__;
const q = new URLSearchParams(location.search), job = q.get('job') || JOBS[0].job;
document.getElementById('jobs').innerHTML = JOBS.map(j => `<a href="?job=${j.job}" class="${j.job==job?'on':''}">${j.label}</a>`).join('');
const NS = 'http://www.w3.org/2000/svg', svg = document.getElementById('svg');
const el = (t, a, p) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
const KEY = 'mbm-pick-' + job;
fetch(job + '.json').then(r => r.json()).then(D => {
  document.getElementById('label').textContent = D.label;
  const [x0, y0, x1, y1] = D.box, kinds = Object.fromEntries(D.kinds.map(k => [k.key, k]));
  const def = new Set(D.items.filter(i => i.sel).map(i => i.id));
  let sel = new Set(JSON.parse(localStorage.getItem(KEY) || 'null') || def);
  const hidden = new Set();
  let vb = [x0, y0, x1 - x0, y1 - y0];
  const setVB = () => svg.setAttribute('viewBox', vb.join(' '));
  setVB();
  const bg = el('image', {href: job + '.png', x: x0, y: y0, width: x1 - x0, height: y1 - y0, opacity: .55}, svg);
  el('rect', {x: x0, y: y0, width: x1 - x0, height: y1 - y0}, el('clipPath', {id: 'spot'}, el('defs', {}, svg)));
  const gA = el('g', {'clip-path': 'url(#spot)'}, svg), gL = el('g', {'clip-path': 'url(#spot)'}, svg), gM = el('g', {'pointer-events': 'none'}, svg);
  const path = it => 'M' + it.pts.map(p => p.join(',')).join('L') + (it.type == 'area' ? 'Z' + (it.holes || []).map(h => 'M' + h.map(p => p.join(',')).join('L') + 'Z').join('') : '');
  const nodes = {};
  // areas first (under the lines), the widest pens last (on top)
  const order = D.items.slice().sort((a, b) => (a.type == 'area' ? 0 : 1) - (b.type == 'area' ? 0 : 1) || (a.w || 0) - (b.w || 0));
  for (const it of order) {
    const k = kinds[it.kind], g = el('g', {}, it.type == 'area' ? gA : gL);
    let vis, hit;
    if (it.type == 'area') {
      vis = el('path', {d: path(it), fill: k.color, 'fill-rule': 'evenodd', stroke: k.color, 'stroke-width': .15}, g);
      hit = vis;
    } else {
      vis = el('path', {d: path(it), fill: 'none', stroke: k.color, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'}, g);
      hit = el('path', {d: path(it), fill: 'none', stroke: 'transparent', 'stroke-width': 1.6, 'pointer-events': 'stroke'}, g);
    }
    g.style.cursor = 'pointer';
    g.addEventListener('click', e => { if (moved) return; sel.has(it.id) ? sel.delete(it.id) : sel.add(it.id); paint(); });
    g.addEventListener('mouseenter', () => { vis.setAttribute('stroke', '#000'); info(it); });
    g.addEventListener('mouseleave', () => { vis.setAttribute('stroke', k.color); });
    nodes[it.id] = {it, g, vis};
  }
  const pat = el('pattern', {id: 'hatch', width: 1.2, height: 1.2, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)'}, svg.querySelector('defs'));
  el('line', {x1: 0, y1: 0, x2: 0, y2: 1.2, stroke: '#555', 'stroke-width': .25}, pat);
  for (const ring of D.drop || []) el('path', {d: 'M' + ring.map(p => p.join(',')).join('L') + 'Z', fill: 'url(#hatch)', stroke: '#555', 'stroke-width': .2, 'clip-path': 'url(#spot)'}, gM);
  for (const ring of D.model) el('path', {d: 'M' + ring.map(p => p.join(',')).join('L') + 'Z', fill: 'none', stroke: '#000', 'stroke-width': .35, 'stroke-dasharray': '1.2 .8'}, gM);
  function info(it) {
    const k = kinds[it.kind];
    document.getElementById('info').innerHTML = `<b style="color:${k.color}">${k.name}</b><br>${k.note}<br>` +
      (it.type == 'area' ? `พื้นที่ ${it.area} ตร.ม.` : `ปากกา ${it.w} pt · ยาว ${it.len} ม.`) +
      ` · ${sel.has(it.id) ? '<b>เอา</b>' : 'ไม่เอา'} · ${it.id}`;
  }
  function paint() {
    const sw = Math.max(vb[2] / svg.clientWidth, .02);       // pt per screen px
    for (const id in nodes) {
      const {it, g, vis} = nodes[id], on = sel.has(id);
      g.style.display = hidden.has(it.kind) ? 'none' : '';
      if (it.type == 'area') { vis.setAttribute('fill-opacity', on ? .55 : .12); vis.setAttribute('stroke-opacity', on ? 1 : .3); }
      else { vis.setAttribute('stroke-width', (on ? 3 : 1.4) * sw); vis.setAttribute('stroke-opacity', on ? 1 : .45); }
    }
    for (const id in kinds) {
      const c = document.getElementById('c-' + id);
      if (c) c.textContent = D.items.filter(i => i.kind == id && sel.has(i.id)).length + ' / ' + kinds[id].count;
    }
    document.getElementById('total').textContent = 'เลือกแล้ว ' + sel.size + ' ชิ้น' + (sameAs(def) ? ' (ค่าเริ่มต้น = ที่โมเดลใช้ตอนนี้)' : '');
    localStorage.setItem(KEY, JSON.stringify([...sel]));
  }
  const sameAs = s => s.size == sel.size && [...s].every(i => sel.has(i));
  document.getElementById('kinds').innerHTML = D.kinds.map(k => `<div class="kind" id="k-${k.key}">
    <div class="sw" style="background:${k.color}"></div><div class="kname">${k.name}</div><div class="cnt" id="c-${k.key}"></div>
    <div class="knote">${k.note}</div>
    <div class="kbtn"><button data-a="all" data-k="${k.key}">เอาทั้งชนิด</button><button data-a="clr" data-k="${k.key}">ไม่เอาทั้งชนิด</button><button data-a="eye" data-k="${k.key}">ซ่อน</button></div></div>`).join('');
  document.getElementById('kinds').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const k = b.dataset.k, its = D.items.filter(i => i.kind == k);
    if (b.dataset.a == 'all') its.forEach(i => sel.add(i.id));
    if (b.dataset.a == 'clr') its.forEach(i => sel.delete(i.id));
    if (b.dataset.a == 'eye') { hidden.has(k) ? hidden.delete(k) : hidden.add(k); b.textContent = hidden.has(k) ? 'แสดง' : 'ซ่อน'; document.getElementById('k-' + k).classList.toggle('hid', hidden.has(k)); }
    paint();
  });
  document.getElementById('reset').onclick = () => { sel = new Set(def); paint(); };
  document.getElementById('none').onclick = () => { sel = new Set(); paint(); };
  document.getElementById('model').onclick = () => { gM.style.display = gM.style.display ? '' : 'none'; };
  document.getElementById('bg').onclick = () => { bg.style.display = bg.style.display ? '' : 'none'; };
  document.getElementById('save').onclick = () => {
    const K = D.pt_per_m, [cx, cy] = D.centre, m = p => [+((p[0] - cx) / K).toFixed(3), +(-(p[1] - cy) / K).toFixed(3)];
    const chosen = D.items.filter(i => sel.has(i.id)).map(i => ({id: i.id, kind: i.kind, kind_name: kinds[i.kind].name, type: i.type,
      pts: i.pts, holes: i.holes, pts_m: i.pts.map(m), holes_m: (i.holes || []).map(h => h.map(m))}));
    const out = {job, label: D.label, page: D.page, saved: new Date().toISOString(), chosen};
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 1)], {type: 'application/json'}));
    a.download = 'pick-' + job + '.json'; a.click();
    document.getElementById('total').textContent = 'บันทึกแล้ว: pick-' + job + '.json (' + chosen.length + ' ชิ้น) ในโฟลเดอร์ Downloads';
  };
  // zoom and pan
  let drag = null, moved = false;
  const view = document.getElementById('view');
  const toSvg = (cx, cy) => { const r = svg.getBoundingClientRect(), s = Math.max(vb[2] / r.width, vb[3] / r.height);
    return [vb[0] + (cx - r.left - (r.width - vb[2] / s) / 2) * s, vb[1] + (cy - r.top - (r.height - vb[3] / s) / 2) * s, s]; };
  view.addEventListener('wheel', e => { e.preventDefault(); const [px, py] = toSvg(e.clientX, e.clientY), f = Math.exp(e.deltaY * .0015);
    vb = [px - (px - vb[0]) * f, py - (py - vb[1]) * f, vb[2] * f, vb[3] * f]; setVB(); paint(); }, {passive: false});
  view.addEventListener('mousedown', e => { drag = [e.clientX, e.clientY, vb[0], vb[1]]; moved = false; });
  addEventListener('mousemove', e => { if (!drag) return; const s = toSvg(0, 0)[2], dx = e.clientX - drag[0], dy = e.clientY - drag[1];
    if (Math.abs(dx) + Math.abs(dy) > 3) { moved = true; view.classList.add('drag'); }
    vb[0] = drag[2] - dx * s; vb[1] = drag[3] - dy * s; setVB(); });
  addEventListener('mouseup', () => { drag = null; view.classList.remove('drag'); setTimeout(() => moved = false, 0); });
  addEventListener('resize', paint);
  paint();
  window.PICK = {D, sel, nodes};
});
</script></body></html>
'''


def main(args):
    if args:
        job, page, spot = args[0], int(args[1]), args[2]
        if ',' in spot: spot = tuple(float(v) for v in spot.split(','))
        jobs = [(job, page, spot)]
    else:
        jobs = [('core-B-36', 36, 'B'), ('core-R-36', 36, 'R'), ('core-TL-35', 35, 'TL')]
    for j in jobs: extract(*j)
    # the page lists every job in the folder
    listed = []
    for f in sorted(os.listdir(OUT)):
        if f.endswith('.json') and not f.startswith('pick-'):
            d = json.load(open(os.path.join(OUT, f)))
            listed.append(dict(job=d['job'], label=d['label']))
    open(os.path.join(OUT, 'index.html'), 'w').write(PAGE.replace('__JOBS__', json.dumps(listed, ensure_ascii=False)))
    print('open outputs/mbm-ref/pick/index.html?job=' + jobs[0][0])


if __name__ == '__main__':
    main(sys.argv[1:])
