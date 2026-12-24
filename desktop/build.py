from pathlib import Path
import os,sys,subprocess,shutil
run=lambda *cmd:subprocess.run(cmd,check=True)
name='OpenCreator'
run(sys.executable,'-m','PyInstaller','--clean','--noconfirm','--windowed','--onedir','--name',name,
    '--collect-all','keyring','desktop/launcher.py')
mac=sys.platform=='darwin'
win=os.name=='nt'
root=Path('dist')/(name+'.app' if mac else name)
folder=root/'Contents'/'MacOS' if mac else root
runtime=folder/'runtime'
runtime.mkdir(exist_ok=True)
node=Path(shutil.which('node')).resolve()
shutil.copy2(node,runtime/node.name)
for file in ['package.json','catalog.js','sdk.js','transport.js','registry.js','queue.js','studio.js','LICENSE']:
    shutil.copy2(file,runtime/file)
shutil.copytree('web',runtime/'web')
for loc in [node.parent/'LICENSE',node.parent.parent/'LICENSE']:
    if loc.is_file():
        shutil.copy2(loc,runtime/'NODE-LICENSE.txt')
        break
if not (runtime/'NODE-LICENSE.txt').exists():
    from urllib.request import urlretrieve
    version=subprocess.check_output([str(node),'--version'],text=True).strip()
    urlretrieve('https://raw.githubusercontent.com/nodejs/node/'+version+'/LICENSE',runtime/'NODE-LICENSE.txt')
if mac:
    run('codesign','--force','--deep','--sign','-',str(root))
binary=folder/(name+'.exe' if win else name)
run(str(binary.resolve()),'--smoke')
subprocess.run([str(binary.resolve()),'--check-window'],check=True,timeout=45)
out=Path('installers')
out.mkdir(exist_ok=True)
if win:
    run('ISCC.exe','desktop/setup.iss')
elif mac:
    pack=Path('build/dmg')
    pack.mkdir(parents=True,exist_ok=True)
    run('ditto',str(root),str(pack/root.name))
    (pack/'Applications').symlink_to('/Applications')
    run('hdiutil','create','-srcfolder',str(pack),'-volname','Open Creator','-format','UDZO',str(out/'OpenCreator-macOS-arm64.dmg'))
else:
    pack=Path('build/pkg')
    (pack/'DEBIAN').mkdir(parents=True,exist_ok=True)
    (pack/'DEBIAN/control').write_text('Package: open-creator-desktop\nVersion: 0.2.1\nArchitecture: amd64\nMaintainer: Open Creator contributors <contributors@example.invalid>\nDepends: libc6 (>= 2.35), libx11-6, libxext6, libxrender1, libxft2, xdg-utils\nDescription: Open Creator local desktop studio\n')
    shutil.copytree(root,pack/'opt/open-creator',symlinks=True)
    apps=pack/'usr/share/applications'
    apps.mkdir(parents=True)
    (apps/'open-creator.desktop').write_text('[Desktop Entry]\nType=Application\nName=Open Creator\nExec=/opt/open-creator/OpenCreator\nTerminal=false\nCategories=Utility;\n')
    run('dpkg-deb','--root-owner-group','--build',str(pack),str(out/'OpenCreator-linux-amd64.deb'))
