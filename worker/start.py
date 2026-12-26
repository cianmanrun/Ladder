"""Interactive operator console. Run locally on a trusted machine only."""
from pathlib import Path
from decimal import Decimal, InvalidOperation
import sys, os, json, subprocess, base64, shutil, threading, queue
import tkinter as tk
from tkinter import ttk, filedialog, messagebox, simpledialog
from solders.keypair import Keypair
from solders.pubkey import Pubkey

repo=Path(__file__).resolve().parents[1]
address=json.loads((repo/'tools/asset.json').read_bytes())['reserveWallet']
node=shutil.which('node')
automatic='--standby' in sys.argv
win=tk.Tk()
win.title('BurnOne · Solana operator')
win.configure(padx=24,pady=20)
win.columnconfigure(0,weight=1)
def label(text):
    ttk.Label(win,text=text,wraplength=545,justify='left').grid(sticky='w',pady=(10,5))
def field(value=''):
    entry=ttk.Entry(win,width=68)
    entry.insert(0,value)
    entry.grid(sticky='ew')
    return entry
if not automatic:
    label('Solana mainnet · enter the exact Pump mint. Do not use a test mint.')
    mint=field()
    label('Reserve public key')
    wallet=field(address)
    label('Maximum additional SOL for purchases during this session (fees and rent extra)')
    budget=field()
    label('The reserve keeps 0.01 SOL aside when calculating buys. At 10 / 20 / 30 / 40% drawdowns it spends that percentage of the smaller of free SOL and remaining budget. At halfway recovery it permanently burns half the acquired inventory. At the old high it burns the rest. No sales.')
    label('Watch does not unlock any key. Live mode continues until stopped or this window closes. For coin reserves, live mode can also distribute 80/20 rewards when a positive payout is simulated. Never paste a private key into these fields.')
bar=ttk.Frame(win)
bar.grid(sticky='ew',pady=12)
out=tk.Text(win,height=11,width=75,wrap='word',state='disabled')
out.grid(sticky='nsew')
win.rowconfigure(out.grid_info()['row'],weight=1)
events=queue.Queue()
child=None
def append(line):
    out.configure(state='normal')
    out.insert('end',line+'\n')
    if int(out.index('end').split('.')[0])>250:out.delete('1.0','50.0')
    out.see('end')
    out.configure(state='disabled')
def readlog(proc):
    for line in proc.stdout:events.put(line.strip())
    proc.wait()
    events.put('Worker stopped.')
def poll():
    while not events.empty():append(events.get())
    running=child is not None and child.poll() is None
    for obj in [watch,start,mint,wallet,budget]:obj.configure(state='disabled' if running else 'normal')
    stop.configure(state='normal' if running else 'disabled')
    win.after(300,poll)
def unlock(pub):
    if os.name=='nt' and pub==address:
        path=Path(os.environ['LOCALAPPDATA'])/'BurnOneReserve'/'reserve.dpapi'
        if path.exists():
            import win32crypt
            return Keypair.from_bytes(win32crypt.CryptUnprotectData(path.read_bytes(),None,None,None,1)[1])
    file=filedialog.askopenfilename(title='Select your encrypted reserve backup',filetypes=[('Encrypted ZIP','*.zip')])
    if not file:return
    password=simpledialog.askstring('Local backup','Backup password',show='*')
    if not password:return
    import pyzipper
    with pyzipper.AESZipFile(file,'r') as z:
        z.setpassword(password.encode())
        return Keypair.from_bytes(bytes(json.loads(z.read('solana-keypair.json'))))
def run(live):
    global child
    if child and child.poll() is None:return
    try:
        pub=str(Pubkey.from_string(wallet.get().strip()))
        token=str(Pubkey.from_string(mint.get().strip()))
        if token==pub:raise ValueError()
        cap=Decimal(budget.get().strip())*10**9 if live else Decimal(0)
        if live and (not cap.is_finite() or not 0<cap<=2**53-1 or cap!=int(cap)):raise ValueError()
    except (ValueError,InvalidOperation):
        return messagebox.showerror('Review details','Enter valid public addresses and a positive budget in SOL (up to nine decimals) for live mode.')
    if not node:return messagebox.showerror('Node.js','Install Node.js 24 first.')
    key=None
    if live:
        if not messagebox.askyesno('Authorize mainnet session',f'Reserve\n{pub}\n\nMint\n{token}\n\nBuy up to {cap/10**9:f} SOL plus rent and fees. Allow irreversible burns of the recorded buyback inventory, including prior cycles pending recovery. Allow fee distributions for verified project reserves. Network fees apply even on failed transactions. Stop ends new submissions only.\n\nDo you have a verified backup and authorize these real mainnet actions?',default='no'):return
        try:
            key=unlock(pub)
            if not key:return
            if str(key.pubkey())!=pub:raise ValueError()
        except Exception:
            return messagebox.showerror('Key mismatch','Could not verify the key for this reserve. No session started.')
    launch(token,pub,int(cap),key,live)
def worker_env():
    return {k:v for k,v in os.environ.items() if k.upper() not in ['NODE_OPTIONS','NODE_PATH','NODE_EXTRA_CA_CERTS','NODE_TLS_REJECT_UNAUTHORIZED','BURNONE_RPC']}
def launch(token,pub,cap,key,live):
    global child
    env=worker_env()
    cmd=[node,'worker/run.mjs','--live' if live else '--watch',token,pub,str(cap)]
    child=subprocess.Popen(cmd,cwd=repo,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,env=env,
        creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0),text=True,encoding='utf8',errors='replace')
    if key:child.stdin.write(base64.b64encode(bytes(key)).decode()+'\n')
    child.stdin.close()
    append(('Live' if live else 'Read only')+' · '+token)
    threading.Thread(target=readlog,args=(child,),daemon=True).start()
def halt():
    if child and child.poll() is None:child.terminate()
def close():
    if automatic:disarm()
    halt()
    win.destroy()
if automatic:
    sys.path.insert(0,str(repo/'tools'))
    import console_standby
    disarm=console_standby.setup(win,bar,append,events,address,node,repo,worker_env,
                                  unlock,launch,halt,lambda:child)
else:
    watch=ttk.Button(bar,text='Watch only',command=lambda:run(False))
    start=ttk.Button(bar,text='Authorize live strategy',command=lambda:run(True))
    stop=ttk.Button(bar,text='Stop',command=halt)
    for button in [watch,start,stop]:button.pack(side='left',padx=(0,10))
    poll()
win.protocol('WM_DELETE_WINDOW',close)
if '--smoke' in sys.argv:win.withdraw();win.after(100,close)
win.mainloop()
