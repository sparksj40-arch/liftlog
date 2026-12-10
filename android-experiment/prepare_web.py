"""Build isolated native experiment assets from the same explicit public-file allowlist.
No production account or data access. This script does not build or install an APK.
"""
import ast
from pathlib import Path
import shutil
import tempfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
module = ast.parse((ROOT / 'tools/package_release.py').read_text())
public = next(ast.literal_eval(n.value) for n in module.body if isinstance(n, ast.Assign) and any(isinstance(t, ast.Name) and t.id == 'PUBLIC' for t in n.targets))
dest = HERE / 'www'
with tempfile.TemporaryDirectory(prefix='liftlog-native-') as tmp:
    stage = Path(tmp) / 'www'
    stage.mkdir()
    for name in public:
        src = ROOT / name
        if src.is_symlink() or not src.is_file():
            raise ValueError('Missing public file: ' + name)
        shutil.copyfile(src, stage / name)
    assets = ROOT / 'ocr-assets'
    if not assets.is_dir() or any(p.is_symlink() for p in assets.rglob('*')):
        raise ValueError('Prepare and verify packaged OCR assets first')
    shutil.copytree(assets, stage / 'ocr-assets')
    fonts=ROOT/'font-assets'
    if fonts.is_dir() and not fonts.is_symlink() and not any(p.is_symlink() for p in fonts.rglob('*')):
        shutil.copytree(fonts,stage/'font-assets')
    else:
        print('Experimental build using platform font fallback; prepare fonts before device review')
        sw=stage/'sw.js'
        text=sw.read_text()
        import re
        sw.write_text(re.sub(r"'\./font-assets/[^']+',",'',text))
    p = stage / 'index.html'
    html = p.read_text()
    # All Google API/network access remains disabled in the experimental shell.
    html = html.replace("script-src 'self' 'wasm-unsafe-eval' https://accounts.google.com", "script-src 'self' 'wasm-unsafe-eval'")
    html = html.replace("style-src 'self' 'unsafe-inline' https://accounts.google.com", "style-src 'self' 'unsafe-inline'")
    html = html.replace("img-src 'self' data: https://*.googleusercontent.com", "img-src 'self' data:")
    import re
    html = re.sub(r"connect-src [^;]+;", "connect-src 'self';", html)
    html = re.sub(r"frame-src [^;]+;", "frame-src 'none';", html)
    html = html.replace('<body>', '<body><div role="alert" style="padding:12px;text-align:center;background:#53381e;color:#fff">Android experiment · synthetic records only · Google disabled</div>')
    html = html.replace('<script type="module" src="app.js">', '<script src="native-guard.js"></script><script type="module" src="app.js">')
    p.write_text(html)
    # Disable ordinary UI entry points that would access real accounts or import personal backups.
    (stage / 'native-guard.js').write_text("""(()=>{const blocked=new Set(['authorize','authorize-account','create-sheet','sync','open-sheet','media-list','media-create','media-restore','import','chatgpt']);document.addEventListener('click',e=>{const b=e.target.closest('[data-act],[data-p]');if(b&&(blocked.has(b.dataset.act)||/^(gmail-|gc-)/.test(b.dataset.p||''))){e.preventDefault();e.stopImmediatePropagation();alert('Disabled in the synthetic-only Android experiment.');}},true);document.addEventListener('change',e=>{if(e.target.matches('[data-config],#import-file')){e.preventDefault();e.stopImmediatePropagation();e.target.value='';alert('Production configuration and backups are disabled in this experiment.');}},true);})();""")
    # Native shell has its own sandbox; additionally use a separate experimental database name.
    p = stage / 'storage.js'
    text = p.read_text()
    if "indexedDB.open('liftlog-v2',1)" not in text:
        raise ValueError('Storage identifier changed; review isolation before building')
    p.write_text(text.replace("indexedDB.open('liftlog-v2',1)", "indexedDB.open('liftlog-android-experiment',1)"))
    if dest.exists():
        if dest.is_symlink() or not dest.is_dir():
            raise ValueError('Unsafe native output directory')
        shutil.rmtree(dest)
    shutil.copytree(stage, dest)
print('PASS isolated native web bundle prepared; no APK built')
