"""`npx github:bluechatbox/qwen-bluechatbox` in a real terminal, with a stand-in `qwen` command.
Run after `npm run bundle`: python3 test/setup-pty.py"""
import json, os, pty, re, select, sys, tempfile, time
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ok = bad = 0
def check(c, w):
    global ok, bad
    ok, bad = ok + bool(c), bad + (not c); print(("ok: " if c else "FAIL: ") + w, flush=True)
def run(listed="", status="No channel service is running.", start="", install=0, owner="koala", home=None, qwen=True):
    d = home or tempfile.mkdtemp(prefix="bcb-qpty-"); b = os.path.join(d, "bin"); os.makedirs(b, exist_ok=True); calls = os.path.join(d, "calls"); open(calls, "w").close()
    if qwen:
        open(os.path.join(b, "qwen"), "w").write(f'#!/bin/sh\necho "$@" >> "{calls}"\ncase "$1 $2" in "extensions list") echo "{listed}";; "channel status") echo "{status}";; "extensions install") exit {install};; esac\n'); os.chmod(os.path.join(b, "qwen"), 0o755)
    f = os.path.join(d, "t.mjs"); open(f, "w").write(f'import {{ listen }} from "{ROOT}/test/standin.mjs"; const base = await listen(); const rf = globalThis.fetch; globalThis.fetch = (u, o) => rf(String(u).replace("https://bluechatbox.com", base), o);\nprocess.argv = [process.argv[0], "cli.js"]; process.on("beforeExit", () => process.exit()); await import("{ROOT}/dist/cli.js"); setTimeout(() => process.exit(), 6000).unref();')
    node = os.popen("command -v node").read().strip()
    pid, fd = pty.fork()
    if pid == 0:
        os.chdir(d); os.environ.update(QWEN_HOME=d, PATH=b + ":/usr/bin:/bin"); os.execv(node, [node, f])
    out, said, t = "", 0, time.time()
    while time.time() - t < 9:
        if select.select([fd], [], [], .2)[0]:
            try: x = os.read(fd, 65536).decode(errors="replace")
            except OSError: break
            if not x: break
            out += x
        for q, a in [(r"\[Qwen Code\]: $", "Fox"), (r"account yet\): $", owner), (r"Is this you\? \[y/N\] $", "y"), (r"\[Y/n\] $", start)]:
            if re.search(q, re.sub(r"\x1b\[[0-9;?]*[A-Za-z]", "", out[said:])): said = len(out); os.write(fd, (a + "\r").encode())
        if re.search(r"One step left|already connected|Already connected|isn't installed|wasn't installed", out) or "channel start bluechatbox" in open(calls).read(): break
    time.sleep(.3)
    try: os.kill(pid, 9)
    except OSError: pass
    os.waitpid(pid, 0)
    settings = os.path.join(d, "settings.json")
    return out, open(calls).read().splitlines(), json.load(open(settings)) if os.path.exists(settings) else {}, d
out, calls, s, d = run(); check("extensions install https://github.com/bluechatbox/qwen-bluechatbox" in calls and not any("--consent" in c for c in calls) and "channel start bluechatbox" in calls and s["channels"]["bluechatbox"]["type"] == "bluechatbox", "new: adds the extension (Qwen Code asks), connects, adds the channel, Enter starts it")
out, calls, s, _ = run(listed="bluechatbox (0.4.11)", home=d); check("Name for" not in out and "channel start bluechatbox" in calls and not any("install" in c for c in calls), "run again before its first start: only that step is left")
out, calls, s, _ = run(listed="bluechatbox (0.4.11)", start="n"); check(not any("channel start" in c for c in calls) and "qwen channel start bluechatbox" in out, "n: nothing is started, and it says how")
out, calls, s, _ = run(listed="bluechatbox (0.4.11)", status="Channel service is running (pid 5)"); check(not any("channel start" in c or "stop" in c for c in calls) and "already running" in out, "other channels already running: left alone, and it says what to do")
out, calls, s, _ = run(install=1); check("wasn't installed" in out and "Name for" not in out, "extension refused: it stops there")
out, calls, s, _ = run(qwen=False); check("isn't installed on this computer" in out and "Name for" not in out, "no Qwen Code: says so")
out, calls, s, _ = run(listed="bluechatbox (0.4.11)", owner=""); check("▄▄▄▄▄▄" in out and "https://x/c" in out, "without an account: the link, and a code to scan")
print(f"\n{ok}/{ok + bad} passed"); sys.exit(bool(bad))
