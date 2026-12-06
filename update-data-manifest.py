"""Run after changing/adding game assets and before uploading (Python 3)."""
from pathlib import Path
import hashlib,json
root=Path(__file__).resolve().parent
files=[]
for path in sorted(root.rglob('*')):
    rel=path.relative_to(root).as_posix()
    if not path.is_file() or not (rel in ['index.html','online-mode.html','online-mode-4.html','manifest.webmanifest'] or rel.startswith(('effects1/','effects2/','effects3/','effects4/','pwa/'))):continue
    if path.suffix.lower() not in ['.html','.js','.css','.json','.webmanifest','.png','.jpg','.jpeg','.webp','.gif','.svg','.ico','.mp3','.mp4','.m4a','.wav','.ogg','.webm','.woff','.woff2','.ttf']:continue
    data=path.read_bytes();files.append(dict(path=rel,size=len(data),sha256=hashlib.sha256(data).hexdigest()))
revision=hashlib.sha256(json.dumps(files,sort_keys=True).encode()).hexdigest()
(root/'data-manifest.json').write_text(json.dumps(dict(schema=1,revision=revision,files=files),ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(f'{len(files)} files, {sum(f["size"] for f in files)/1048576:.1f} MB, revision {revision[:12]}')
