"""Build the small, fixed AMap context layer embedded in index.html.
Run locally with AMAP_WEB_KEY in the environment. No credentials go into HTML.
Optional --source points to an existing set of development responses.
"""
import argparse
import json
import os
import time
import urllib.parse
import urllib.request
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TRACK_ENDS = {'始': '109.666071,18.884374', '末': '109.779046,18.909463'}
CENTERS = ('109.641,18.887 109.657,18.915 109.666,18.860 109.790,18.923 '
           '109.798,18.894 109.777,18.950 109.725,18.949 109.674,18.943 '
           '109.742,18.865 109.685,18.884 109.765,18.872 109.621,18.862 109.811,18.923').split()
# Each pair selects an approach road. Only actual returned polylines are drawn.
PAIRS = ('始-毛纳村 毛脑村-水满乡 水满乡-水满村 番满-方龙村 水满-什再 始-什再 '
         '水满村-什永 末-也裕二村 末-南什村 也裕-黑赤村 罗柳-也裕二村 '
         '丰示村-南万村 什坡村-仕阶 什仍村-南什村 丰示村-什坡村').split()
SERVICES = {'水满客运站', '水满客运站停车场', '五指山市水满中心卫生院', '五指山市公安局水满派出所'}
GRID = [(109.610+i*.037, 18.837+j*.033) for j in range(5) for i in range(7)]


def request(source, name, route, **params):
    if source:
        return json.loads((source/(name+'.json')).read_text(encoding='utf8'))
    if not os.getenv('AMAP_WEB_KEY'):
        raise SystemExit('请先在当前终端设置 AMAP_WEB_KEY')
    url = 'https://restapi.amap.com/v3/'+route+'?'+urllib.parse.urlencode(
        dict(key=os.environ['AMAP_WEB_KEY'], **params))
    for attempt in range(3):
        time.sleep(1.1+attempt)
        try:
            with urllib.request.urlopen(url, timeout=25) as response:
                obj = json.load(response)
        except (OSError, ValueError):
            if attempt < 2:
                continue
            raise SystemExit('高德请求失败，请稍后重试') from None
        if obj.get('status') == '1':
            return obj
        if obj.get('infocode') not in ('10021', '10004'):
            raise SystemExit('高德请求失败，错误码 '+str(obj.get('infocode')))
    raise SystemExit('高德请求频率受限，请稍后重试')


def make_projection(source):
    # Interpolate the official GPS -> AMap offsets on the local grid.
    # Apply their inverse only to this context layer. Leave the GPX untouched.
    loc = '|'.join(f'{x:.6f},{y:.6f}' for x,y in GRID)
    result = request(source, 'offsets', 'assistant/coordinate/convert', coordsys='gps', locations=loc)
    dest = [tuple(map(float, p.split(','))) for p in result['locations'].split(';')]
    assert len(dest) == len(GRID)
    offsets = [(a-x,b-y) for (a,b),(x,y) in zip(dest,GRID)]

    def project(value):
        a,b = map(float,value.split(','))
        x,y = a,b
        for _ in range(3):
            u = max(0,min(6,(x-109.610)/.037))
            v = max(0,min(4,(y-18.837)/.033))
            i,j = min(5,int(u)),min(3,int(v))
            s,t,k = u-i,v-j,j*7+i
            def offset(c):
                return ((1-t)*((1-s)*offsets[k][c]+s*offsets[k+1][c])
                        + t*((1-s)*offsets[k+7][c]+s*offsets[k+8][c]))
            x,y = a-offset(0),b-offset(1)
        return round(x,6), round(y,6)
    return project


def inside(p):
    return 109.615 <= p[0] <= 109.821 and 18.845 <= p[1] <= 18.966


def build(source):
    project = make_projection(source)
    # Check against the two track endpoints converted independently by AMap.
    for gps,coord in zip([(109.662012,18.886226),(109.774872,18.911212)], TRACK_ENDS.values()):
        assert max(abs(a-b) for a,b in zip(project(coord),gps)) < .00004
    refs = dict(TRACK_ENDS)
    places = {}
    queries = [('westgeo',refs['始']),('eastgeo',refs['末'])]+[('poi'+s,s) for s in CENTERS]
    for key,loc in queries:
        data = request(source,key,'geocode/regeo',location=loc,radius=3000,extensions='all')
        for poi in data['regeocode']['pois']:
            label = poi['name']
            category = poi['type'].split(';')[-1]
            kind = {'村庄级地名':'村庄', '乡镇级地名':'乡镇'}.get(category)
            if label in SERVICES:
                kind = '设施'
            if not kind:
                continue
            coords = project(poi['location'])
            if inside(coords):
                refs[label] = poi['location']
                places[(label,coords)] = [label,kind,*coords]

    edges,lines = set(),[]
    for spec in PAIRS:
        a,b = spec.split('-')
        key = 'routee' if spec == '末-也裕二村' else 'route'+spec
        obj = request(source,key,'direction/driving',origin=refs[a],destination=refs[b],
                      strategy=0,extensions='base')
        steps = obj['route']['paths'][0]['steps']
        if not steps:
            raise ValueError(spec)
        for step in steps:
            label = step.get('road') or ''
            coords = [project(pt) for pt in step['polyline'].split(';') if pt]
            for p,q in zip(coords,coords[1:]):
                edge = tuple(sorted((p,q)))
                if p == q or edge in edges or not (inside(p) and inside(q)):
                    continue
                edges.add(edge)
                if lines and lines[-1][0] == label and lines[-1][1][-1] == p:
                    lines[-1][1].append(q)
                else:
                    lines.append([label,[p,q]])
    if not lines or not places:
        raise ValueError('没有可显示的地点或道路，保留原网页')
    return dict(source='高德地图',places=sorted(places.values()),roads=lines)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source',type=Path)
    data = build(parser.parse_args().source)
    html = ROOT/'index.html'
    text = html.read_text(encoding='utf8')
    marker = '<script id="amapContext" type="application/json">'
    start = text.index(marker)+len(marker)
    end = text.index('</script>',start)
    payload = json.dumps(data,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')
    assert json.loads(payload) == json.loads(json.dumps(data))
    html.write_text(text[:start]+payload+text[end:],encoding='utf8')
    print(Counter(p[1] for p in data['places']),len(data['roads']),'段')
    print(sorted({n for n,_ in data['roads'] if n}))

