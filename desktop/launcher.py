"""Native credential window and supervisor for the bundled loopback studio."""
import json
import os
import pathlib
import shutil
import subprocess
import sys
import threading
import webbrowser
from urllib.request import build_opener, ProxyHandler

if getattr(sys, 'frozen', False):
    runtime = pathlib.Path(sys.executable).resolve().parent / 'runtime'
    node = runtime / ('node.exe' if os.name == 'nt' else 'node')
else:
    runtime = pathlib.Path(__file__).resolve().parents[1]
    node = shutil.which('node')
service = 'OpenCreatorStudio'
names = dict(openai='OPENAI_API_KEY', claude='ANTHROPIC_API_KEY', gemini='GEMINI_API_KEY',
             grok='XAI_API_KEY', deepseek='DEEPSEEK_API_KEY', openrouter='OPENROUTER_API_KEY',
             mistral='MISTRAL_API_KEY', groq='GROQ_API_KEY', ollama='OLLAMA_LOCAL',
             elevenlabs='ELEVENLABS_API_KEY', stability='STABILITY_API_KEY',
             replicate='REPLICATE_API_TOKEN', together='TOGETHER_API_KEY', fal='FAL_KEY')
keys = {}
child = None

def vault():
    # Direct selection prevents fallback to third-party plaintext backends.
    if sys.platform == 'win32':
        from keyring.backends.Windows import WinVaultKeyring as Backend
    elif sys.platform == 'darwin':
        from keyring.backends.macOS import Keyring as Backend
    else:
        from keyring.backends.SecretService import Keyring as Backend
    result = Backend()
    if result.priority <= 0:
        raise RuntimeError()
    return result

def launch(values, probe=None):
    allowed = {'PATH','HOME','SYSTEMROOT','WINDIR','TEMP','TMP','TMPDIR','USERPROFILE','LANG','LOCALAPPDATA'}
    env = {k:v for k,v in os.environ.items() if k.upper() in allowed}
    args = [str(node),str(runtime/'studio.js')]
    args += ['--probe',probe] if probe else ['--desktop']
    proc = subprocess.Popen(args, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                            stderr=subprocess.DEVNULL, cwd=str(runtime), env=env, text=True,
                            creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
    try:
        proc.stdin.write(json.dumps(values))
        proc.stdin.close()
        timer = threading.Timer(55 if probe else 15, proc.kill)
        timer.start()
        try:
            line = proc.stdout.readline()
        finally:
            timer.cancel()
        if probe:
            proc.wait(timeout=5)
            return json.loads(line)
        address = line.split()[1]
        if not address.startswith('http://127.0.0.1:'):
            raise RuntimeError()
        return proc,address
    except Exception:
        proc.kill()
        proc.wait()
        raise

def stop():
    global child
    if child and child.poll() is None:
        child.terminate()
        try: child.wait(timeout=4)
        except subprocess.TimeoutExpired: child.kill()
    child = None

def smoke():
    proc,url = launch({})
    try:
        with build_opener(ProxyHandler({})).open(url+'config',timeout=8) as r:
            if len(json.load(r)['providers']) < 12: raise RuntimeError()
    finally:
        proc.terminate()
        proc.wait(timeout=6)

def window():
    import tkinter as tk
    from tkinter import ttk, messagebox
    root=tk.Tk()
    root.title('Open Creator Desktop · Settings')
    root.minsize(465,475)
    panel=ttk.Frame(root,padding=23)
    panel.pack(fill='both',expand=True)
    panel.columnconfigure(0,weight=1)
    provider=tk.StringVar(value='openai')
    status=tk.StringVar(value='Choose a provider or start Studio without a key for a free preview.')
    remember=tk.BooleanVar(value=False)
    def row(widget,n):
        widget.grid(row=n,column=0,sticky='ew',pady=5)
        return widget
    row(ttk.Label(panel,text='Open Creator Desktop',font=('Helvetica',18,'bold')),0)
    row(ttk.Label(panel,text='Settings   /   Provider'),1)
    chooser=row(ttk.Combobox(panel,state='readonly',textvariable=provider,values=list(names)),2)
    row(ttk.Label(panel,text='API key · Hidden input. Ollama runs locally without a key.'),3)
    field=row(ttk.Entry(panel,show='*',exportselection=False),4)
    row(ttk.Checkbutton(panel,text='Save in the operating system credential store',variable=remember),5)
    generation=0
    storage_notice=''
    def changed(*args):
        nonlocal generation
        generation+=1
        field.configure(state='normal')
        field.delete(0,'end')
        remember.set(False)
        if provider.get()=='ollama':field.configure(state='disabled')
        status.set('Use saved key to load a credential, or enter a new one.')
    chooser.bind('<<ComboboxSelected>>',changed)
    def use():
        nonlocal generation,storage_notice
        generation+=1
        storage_notice=''
        p=provider.get()
        k='1' if p=='ollama' else field.get().strip() or keys.get(names[p],'')
        if not k or len(k)>2048 or not k.isascii() or not all(32<ord(c)<127 for c in k):
            status.set('Enter a valid credential first.')
            return False
        keys[names[p]]=k
        field.delete(0,'end')
        status.set('Enabled for this session. Start or restart Studio to apply.')
        if remember.get() and p!='ollama':
            try:
                vault().set_password(service,p,k)
                status.set('Saved in the OS credential store. Restart Studio to apply.')
            except Exception:
                storage_notice='Secure storage unavailable. Session only. '
                status.set(storage_notice)
        return True
    def load():
        nonlocal generation,storage_notice
        generation+=1
        storage_notice=''
        p=provider.get()
        if p=='ollama':
            status.set('Local Ollama needs no saved credential.')
            return
        try:
            k=vault().get_password(service,p)
            if not k: raise RuntimeError()
            keys[names[p]]=k
            field.delete(0,'end')
            status.set('Loaded into this session. Test the connection or restart Studio.')
        except Exception: status.set('No saved key or the secure store is locked.')
    def remove():
        p=provider.get()
        keys.pop(names[p],None)
        changed()
        stop()
        try:
            vault().delete_password(service,p)
            status.set('Removed from this session and the OS store. Studio stopped.')
        except Exception: status.set('Session cleared. Studio stopped. Check the OS store for a saved key.')
    def check():
        p=provider.get()
        if not use():return
        current=generation
        values={names[p]:keys[names[p]]}
        probe.configure(state='disabled')
        status.set('Checking '+p+' without generating content…')
        def work():
            try:
                r=launch(values,p)
                msg=r.get('error') or 'Connected. Catalog entries or presets: '+str(r['count'])+'. Model access may vary.'
            except Exception:msg='Connection test failed. Check the network and provider account.'
            def done():
                if current==generation:status.set(storage_notice+p+' · '+msg)
                probe.configure(state='normal')
            root.after(0,done)
        threading.Thread(target=work,daemon=True).start()
    def start():
        global child
        nonlocal generation
        generation+=1
        if (field.get() or provider.get()=='ollama') and not use():return
        if child and not messagebox.askyesno('Restart Studio?','Restarting clears session drafts and jobs. Save your output first.'):return
        stop()
        try:
            child,url=launch(dict(keys))
            try:webbrowser.open(url)
            except Exception:pass
            status.set(storage_notice+'Studio is running at '+url+' Keep this window open.')
        except Exception: status.set('Startup failed. Check the installation and local browser.')
    actions=row(ttk.Frame(panel),6)
    for title,command in [('Enable',use),('Use saved key',load),('Remove & stop',remove)]:
        ttk.Button(actions,text=title,command=command).pack(side='left',padx=2)
    probe=row(ttk.Button(panel,text='Test Connection',command=check),7)
    row(ttk.Button(panel,text='Start / restart Studio',command=start),8)
    row(ttk.Button(panel,text='API key guide',command=lambda:webbrowser.open('https://github.com/sunaliagus/open-creator-sdk/blob/main/docs/KEYS.md')),9)
    row(ttk.Label(panel,textvariable=status,wraplength=400),10)
    root.report_callback_exception=lambda *_:status.set('Action failed. Check your local settings.')
    if '--check-window' in sys.argv:
        root.update_idletasks()
        if not chooser['values'] or field.cget('show')!='*':
            raise RuntimeError('Settings did not initialize')
        root.after(200,root.destroy)
    try:root.mainloop()
    finally:stop()

if __name__=='__main__':
    if '--smoke' in sys.argv:smoke()
    else:window()
