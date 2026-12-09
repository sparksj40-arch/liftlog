"""Acquire pinned OFL fonts at build time; no third-party requests at app runtime.
Only explicit package members are copied. npm verifies registry integrity; SHA-256
manifest permits independent verification of the prepared output.
"""
import base64, hashlib, json, pathlib, shutil, subprocess, tarfile, tempfile
ROOT=pathlib.Path(__file__).resolve().parents[1]
PACKAGES={'fraunces':('5.2.6',[400]),'inter':('5.2.6',[400,600,700])}
DEST=ROOT/'font-assets'

def verify(directory=DEST):
    manifest=json.loads((directory/'manifest.json').read_text())
    expected={f'{name}-{w}.woff2' for name,(_,weights) in PACKAGES.items() for w in weights}|{f'{n}-LICENSE' for n in PACKAGES}
    if set(manifest['sha256'])!=expected or manifest['packages']!={f'@fontsource/{n}':v for n,(v,_) in PACKAGES.items()}:
        raise ValueError('Unexpected font asset manifest')
    if {p.name for p in directory.iterdir()}!=expected|{'manifest.json'}:
        raise ValueError('Unexpected font asset files')
    for name,digest in manifest['sha256'].items():
        p=directory/name
        if not p.is_file() or p.is_symlink():raise ValueError('Invalid font asset '+name)
        data=p.read_bytes()
        if hashlib.sha256(data).hexdigest()!=digest:raise ValueError('Changed font asset '+name)
        if name.endswith('.woff2') and (data[:4]!=b'wOF2' or len(data)<1000):raise ValueError('Invalid WOFF2 '+name)
        if name.endswith('-LICENSE') and 'SIL OPEN FONT LICENSE' not in data.decode(errors='replace').upper():raise ValueError('Missing OFL text '+name)
    print('PASS verified offline font assets')

def prepare():
    with tempfile.TemporaryDirectory(prefix='liftlog-fonts-') as td:
        tmp=pathlib.Path(td);stage=tmp/'assets';stage.mkdir(); hashes={}
        for name,(version,weights) in PACKAGES.items():
            package=f'@fontsource/{name}@{version}'
            result=json.loads(subprocess.check_output(['npm','pack',package,'--json','--ignore-scripts','--registry=https://registry.npmjs.org','--fetch-retries=1','--fetch-timeout=30000','--pack-destination',str(tmp)],cwd=tmp,text=True))
            item=result[0];archive=tmp/item['filename'];data=archive.read_bytes()
            if item.get('name')!=f'@fontsource/{name}' or item.get('version')!=version:raise ValueError('Unexpected font package')
            if item.get('integrity')!='sha512-'+base64.b64encode(hashlib.sha512(data).digest()).decode():raise ValueError('Package integrity mismatch')
            with tarfile.open(archive,'r:gz') as tar:
                members={f'package/files/{name}-latin-{w}-normal.woff2':f'{name}-{w}.woff2' for w in weights}
                licenses=[x for x in ['package/LICENSE','package/LICENSE.md','package/OFL.txt'] if x in tar.getnames()]
                if len(licenses)!=1:raise ValueError('Expected exactly one license in '+package)
                members[licenses[0]]=f'{name}-LICENSE'
                for src,dst in members.items():
                    m=tar.getmember(src)
                    if not m.isfile() or m.size>2_000_000:raise ValueError('Unexpected font archive member')
                    b=tar.extractfile(m).read();(stage/dst).write_bytes(b);hashes[dst]=hashlib.sha256(b).hexdigest()
        (stage/'manifest.json').write_text(json.dumps({'packages':{f'@fontsource/{n}':v for n,(v,_) in PACKAGES.items()},'sha256':hashes},indent=2)+'\n')
        verify(stage)
        if DEST.exists():
            if DEST.is_symlink() or not DEST.is_dir():raise ValueError('Unsafe font output directory')
            shutil.rmtree(DEST)
        shutil.copytree(stage,DEST)

if __name__=='__main__':
    import sys
    if '--verify' in sys.argv:verify()
    else:prepare()
