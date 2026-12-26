"""Explicit desktop consent for the next locally published official mint."""
import json, subprocess, sys, threading, queue
from tkinter import ttk
import standby

def setup(win,bar,append,events,address,node,repo,worker_env,unlock,launch,halt,child):
    root=standby.directory()
    resume=sys.argv[sys.argv.index('--resume')+1] if '--resume' in sys.argv else None
    def journal_matches():
        import sqlite3
        from contextlib import closing
        path=repo/'.state'/(address+'.sqlite')
        with closing(sqlite3.connect(path.as_uri()+'?mode=ro',uri=True,timeout=2)) as db:
            row=db.execute('SELECT data FROM history ORDER BY id DESC LIMIT 1').fetchone()
            state=json.loads(row[0]) if row else {}
            return state.get('asset')==resume and state.get('wallet')==address and not state.get('blocked')
    win.title('BurnOne | Official reserve')
    def line(text,**kwargs):
        ttk.Label(bar,text=text,wraplength=562,justify='left',**kwargs).pack(anchor='w',pady=4)
    line('BurnOne   /   Solana Mainnet',font=('Segoe UI',15,'bold'))
    line('回购钱包 1     '+address)
    if resume:
        line('仅恢复当前合约  '+resume)
        line('先核对原交易回执，再继续回购及销毁。不会重新提交已记录的订单。')
    else:
        line('仅授权本机下一次明确发布并激活的 BURNONE 合约。当前地址待定。网站更新不会单独启动交易。')
    line('持续预算，无累计上限。该钱包所有现有及后续到账的 SOL 均计入，每次计算留出 0.01 SOL。网络费及账户租金另计，失败也可能付费。')
    line('从观察高点回落 10%、20%、30%、40% 时，分别按可用余额的相同比例回购。反弹至跌幅一半时永久销毁一半回购库存，恢复高点时销毁剩余库存。不卖出。')
    line('点击授权即同意上述真实主网交易。请确保已有钱包备份。停止或关闭窗口可终止后续提交，已提交的交易无法撤回。')
    status=ttk.Label(bar,text='正在核对发布状态…',foreground='#165da3')
    status.pack(anchor='w',pady=8)
    buttons=ttk.Frame(bar)
    buttons.pack(anchor='w')
    replies=queue.Queue()
    session=None
    config=None
    busy=False
    phase='checking'
    def job(task,fn):
        nonlocal busy
        busy=True
        def work():
            try:replies.put((task,fn(),None))
            except Exception as ex:replies.put((task,None,type(ex).__name__))
        threading.Thread(target=work,daemon=True).start()
    def command(args):
        result=subprocess.run(args,cwd=repo,env=worker_env(),capture_output=True,
            timeout=95,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
        if result.returncode:raise ValueError('Preflight rejected')
        return result.stdout.decode().strip()
    def remote():
        if not node:raise FileNotFoundError()
        return json.loads(command([sys.executable,'-B','tools/standby_check.py']))
    def verify(ticket,mint):
        # No private key is accessed during these independent read-only checks.
        command([sys.executable,'-B','tools/standby_check.py',mint,str(ticket['revision'])])
        command([node,'worker/run.mjs','--check',mint,address])
        standby.validate_target(ticket,remote(),mint)
        if resume and (mint!=resume or not journal_matches()):raise ValueError()
        return mint
    def reset():
        nonlocal session,phase
        phase='stopped'
        if session:
            if not resume:standby.cancel(session,root)
            session=None
    def stop():
        try:reset()
        finally:
            halt()
            status.configure(text='已停止。不会继续提交。')
            cancel.configure(state='disabled')
            start.configure(state='disabled')
    def arm():
        nonlocal session,phase,target
        if phase!='ready' or busy or session:return
        if resume:
            target=resume
            session=dict(owner=address,revision=config['revision'])
            phase='verifying'
            start.configure(state='disabled',text='已授权')
            cancel.configure(state='normal')
            status.configure(text='正在核验  '+target)
            retry()
            return
        try:session=standby.begin(config,root)
        except Exception:
            status.configure(text='无法创建本机授权，请检查目录权限。')
            return
        phase='waiting'
        start.configure(state='disabled',text='已授权')
        cancel.configure(state='normal')
        status.configure(text='已授权，等待正式 CA。请保持窗口开启。')
        win.title('BurnOne | Waiting for official CA')
        append('Waiting for a local activation. Wallet remains locked.')
    start=ttk.Button(buttons,text='授权并等待正式 CA',command=arm,state='disabled')
    cancel=ttk.Button(buttons,text='停止并撤销本次授权',command=stop,state='disabled')
    for button in (start,cancel):button.pack(side='left',padx=(0,12))
    def boot():
        if phase=='checking' and not busy:job('config',remote)
    def process(task,value,err):
        nonlocal config,phase
        if phase=='stopped':return
        if task=='config':
            if err:
                status.configure(text='无法核对发布状态，稍后自动重试。')
                win.after(7000,boot)
            elif value.get('officialMint','') != resume or type(value.get('revision')) is not int:
                status.configure(text='当前已有正式 CA 或配置异常，未启用预授权。')
            else:
                phase='ready'
                config=value
                if resume:
                    if not journal_matches():
                        stop()
                        status.configure(text='记录与合约不一致或交易失败，已停止。')
                        return
                    start.configure(text='授权并恢复策略')
                start.configure(state='normal')
                status.configure(text='等待你确认  ·  未授权，未启动')
                win.title('BurnOne | Ready for authorization')
            return
        if not session or phase!='verifying':return
        if err:
            status.configure(text='合约、交易池或网络尚未通过核验，未解锁钱包。将重试同一地址。')
            win.after(15000,retry)
            return
        if (resume or standby.receive(root,session))!=value:raise ValueError()
        reset()
        status.configure(text='已核验并锁定  '+value)
        key=unlock(address)
        if not key or str(key.pubkey())!=address:raise ValueError()
        launch(value,address,'rolling',key,True)
        phase='live'
        win.title('BurnOne | Live strategy')
    def retry():
        if phase=='verifying' and session and not busy:
            ticket=session
            if (resume or standby.receive(root,ticket))!=target:
                stop()
                return
            job('verify',lambda:verify(ticket,target))
    target=None
    def poll():
        nonlocal busy,phase,target
        try:
            while not events.empty():append(events.get())
            while not replies.empty():
                busy=False
                process(*replies.get())
            if phase=='waiting':
                target=standby.receive(root,session)
                if target:
                    phase='verifying'
                    status.configure(text='正在核验  '+target)
                    retry()
            if phase=='live' and child().poll() is not None:stop()
        except Exception as ex:
            stop()
            append('Session stopped. Check local configuration. '+type(ex).__name__)
        win.after(300,poll)
    if '--smoke' not in sys.argv:boot()
    poll()
    return reset
