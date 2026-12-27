"""Bundle the existing local viewer as a portable HTML file, without network access."""
import base64
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / '五指山十峰-离线.html'


def local(name):
    path = (ROOT / name).resolve()
    if ROOT not in path.parents or not path.is_file():
        raise ValueError(name)
    return path


def script(tag):
    name = tag[1]
    code = local(name).read_text(encoding='utf-8')
    if name == 'assets/track.js':
        data = json.loads(code.strip().removeprefix('window.TRACK=').rstrip(';'))
        # The original thumbnail and photo are often the same JPEG. Embed
        # each unique file once, then restore the two properties at load time.
        pictures = {}
        for photo in data['photos']:
            for key in ('src','thumb'):
                file = photo[key]
                if file not in pictures:
                    b64 = base64.b64encode(local(file).read_bytes()).decode('ascii')
                    pictures[file] = 'data:image/jpeg;base64,' + b64
        code += '\n;(()=>{const images=' + json.dumps(pictures) + ';' + (
            'for(const p of TRACK.photos){p.src=images[p.src];p.thumb=images[p.thumb]}})();')
    if name == 'analysis.js':
        for view in ('overview', 'ridge', 'descent'):
            file = 'assets/analysis/' + view + '.jpg'
            if code.count(file) != 1:
                raise ValueError('Expected one illustration reference to ' + file)
            code = code.replace(file, 'data:image/jpeg;base64,' +
                                base64.b64encode(local(file).read_bytes()).decode('ascii'))
    if name == 'vendor/three.min.js':
        code = '/*\n' + local('vendor/three.LICENSE.txt').read_text(encoding='utf8') + '\n*/\n' + code
    if re.search(r'</script',code,re.I):
        raise ValueError('Unexpected script terminator in '+name)
    return '<script>\n' + code + '\n</script>'


def main():
    page = local('index.html').read_text(encoding='utf8')
    for name in ('style.css', 'analysis.css'):
        page = page.replace(f'<link rel="stylesheet" href="{name}">',
                            '<style>\n'+local(name).read_text(encoding='utf8')+'\n</style>')
    page = re.sub(r'<script src="([^"]+)"></script>',script,page)
    if '<script src=' in page or '<link rel="stylesheet"' in page:
        raise ValueError('外部脚本或样式尚未内嵌')
    OUTPUT.write_text(page,encoding='utf8')
    print(OUTPUT.name,OUTPUT.stat().st_size,'bytes')


if __name__ == '__main__':
    main()
