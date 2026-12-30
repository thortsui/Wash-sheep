"""洗羊羊的音效：CC0 真實錄音剪接＋程式合成（來源見 assets/audio/來源.md）。
重做：python tools/audio/make_sfx.py <放原始錄音的資料夾，檔名是 Freesound 編號.mp3> <暫存資料夾>（要有 ffmpeg、numpy、scipy）"""
import os, subprocess, sys
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt, resample_poly
SR = 44100
src, tmp = sys.argv[1], sys.argv[2]
dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'audio')
R = np.random.default_rng(27)
T = lambda n: np.arange(int(n * SR)) / SR
bp = lambda x, a, b, o=2: sosfilt(butter(o, [a, b], 'band', fs=SR, output='sos'), x)
noise = lambda n: R.standard_normal(int(n * SR))


def loud(x, w=.1):
    return np.sqrt(np.convolve(x ** 2, np.ones(int(w * SR)) / int(w * SR)).max())


def raw(i, a, n, pitch=1.0, low=80, high=12000):
    b = subprocess.run(['ffmpeg', '-v', 'error', '-i', os.path.join(src, f'{i}.mp3'), '-ac', '1', '-af', f'aresample=48000,asetrate={int(48000 * pitch)},aresample={SR}', '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = bp(np.frombuffer(b, 'f4').astype('f8'), low, high)
    s = int(a / pitch * SR)
    x = x[s:s + int(n * SR)].copy()
    assert len(x) > n * SR * .97, f'{i} 不夠長'
    return x


def cut(i, a, n, fade, pitch=1.0, attack=.004, **k):
    x = raw(i, a, n, pitch, **k)
    t = np.arange(len(x)) / SR
    x *= np.minimum(1, t / attack) * np.clip((len(x) / SR - t) / fade, 0, 1) ** 1.5
    return x / loud(x)


def mix(*parts):
    out = np.zeros(max(len(x) + int(d * SR) for x, _, d in parts))
    for x, v, d in parts:
        s = int(d * SR)
        out[s:s + len(x)] += x * v
    return out


def tone(f0, f1, n, decay, h=(1, .3, .1)):
    """音高從 f0 滑到 f1、指數衰減的純音"""
    t = T(n)
    p = 2 * np.pi * np.cumsum(f0 * (f1 / f0) ** (t / n)) / SR
    return sum(v * np.sin(p * (k + 1)) for k, v in enumerate(h)) * np.exp(-t / decay) * np.minimum(1, t / .003) * np.clip((n - t) / .02, 0, 1)


def whoosh(n, a, b, peak=.35):
    """揮動的風聲：雜訊的亮度先升後降"""
    t = T(n) / n
    w = np.exp(-((t - peak) / .2) ** 2)
    x = noise(n)
    return (bp(x, a, a * 2.5) * (1 - w) * .4 + bp(x, b * .5, b * 1.6) * w) * np.sin(np.pi * np.clip(t, 0, 1)) ** 1.2


def save(name, x, db=.2):
    x = x / loud(x) * db
    x = np.where(abs(x) > .6, np.sign(x) * (.6 + .3 * np.tanh((abs(x) - .6) / .3)), x)
    p, o = os.path.join(tmp, name + '.wav'), os.path.join(dst, name + '.mp3')
    wavfile.write(p, SR, (x * 32767).astype('i2'))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', p, '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '80k', '-ac', '1', o], check=True)
    print(f'{name}: {len(x) / SR:.2f} 秒 {os.path.getsize(o)} 位元組 峰值 {abs(x).max():.2f} 開始有聲 {np.argmax(abs(x) > .02) / SR * 1000:.0f} ms')


def loop(name, x, n, db=.16):
    """循環用：尾巴和開頭交叉淡接，存成 WAV（MP3 會在接縫多出空白）"""
    N = int(n * SR); f = len(x) - N
    assert f > SR * .15, name
    t = np.linspace(0, np.pi / 2, f)
    y = x[:N].copy(); y[:f] = x[:f] * np.sin(t) + x[N:N + f] * np.cos(t)
    y = resample_poly(np.concatenate([y, y, y]), 1, 2)
    y = y[len(y) // 3:2 * len(y) // 3]; y = y / np.sqrt((y ** 2).mean()) * db * .7; y = np.clip(y, -.95, .95)
    o = os.path.join(dst, name + '.wav'); wavfile.write(o, SR // 2, (y * 32767).astype('i2'))
    e = [np.sqrt((s ** 2).mean()) for s in np.array_split(y, 12)]
    print(f'{name}: {len(y) / SR * 2:.2f} 秒 {os.path.getsize(o)} 位元組 峰值 {abs(y).max():.2f} 忽大忽小 {max(e) / min(e):.2f} 倍 接縫跳動 {abs(y[0] - y[-1]):.3f}')


# ---- 三個循環 ----
w = raw(532823, .05, 2.5, low=150); w2 = raw(852533, 11.5, 2.5, low=250)
loop('water_loop', w / loud(w) + .5 * w2 / loud(w2), 2.1)
loop('dryer_loop', raw(815169, 18, 2.6, low=90), 2.2)
b = np.zeros(int(3.0 * SR))
for _ in range(120):   # 泡泡：一顆一顆往上滑的短音，加一點柔和的沙沙聲；繞回開頭所以沒有接縫
    f = R.uniform(350, 1500); g = tone(f, f * R.uniform(1.3, 1.9), R.uniform(.03, .08), .03, (1, .15)) * R.uniform(.25, 1)
    s = R.integers(0, int(2.4 * SR)); i = (s + np.arange(len(g))) % int(2.4 * SR); b[i] += g
b[int(2.4 * SR):] = b[:len(b) - int(2.4 * SR)]
h = bp(noise(3.0), 900, 4200)
y = b / loud(b) + .22 * h / loud(h)
loop('foam_loop', y, 2.4)
# ---- 羊叫（真實錄音） ----
save('baa1', cut(669765, .98, .78, .12))
save('baa2', cut(710300, .03, 1.5, .3))
save('baa3', cut(692900, .2, 1.3, .2, low=150))
save('baa_mini', cut(171149, .02, .48, .1, 1.45))
# ---- 動作 ----
save('mud_hit', mix((cut(495118, .05, .5, .3), 1, 0), (tone(150, 55, .22, .07), .8, 0)))
save('mud_hit_face', mix((cut(719131, .02, .5, .3), 1, 0), (cut(495117, .02, .45, .3, .8), .7, .03), (tone(120, 45, .25, .08), .7, 0)))
save('pick', mix((tone(420, 860, .11, .06), 1, 0), (tone(1250, 1300, .09, .03), .35, .06)))
save('throw', whoosh(.34, 250, 1500))
save('steal', mix((whoosh(.26, 400, 2600), 1, 0), (tone(620, 980, .1, .05), .3, .12), (tone(930, 1480, .14, .06), .35, .2)))
save('switch_on', mix((cut(584729, .0, .25, .15), 1, 0), (tone(700, 760, .06, .02), .2, .03)))
save('switch_off', mix((cut(584729, .0, .28, .15, .72), 1, 0), (tone(420, 360, .07, .025), .2, .03)))
save('hop', tone(210, 420, .16, .09, (1, .2)))
save('shake', np.concatenate([whoosh(.13, 500, 3000, .5) * v for v in (1, .9, .8, .65, .45, .25)]))
g = whoosh(.9, 200, 900, .3) * .5
for k in range(26):    # 紙融化：越來越低的濕黏啵啵聲
    f = 900 * .93 ** k * R.uniform(.8, 1.2); n = tone(f, f * .6, .09, .035, (1, .2)); s = int((.02 + k * .038) * SR); n = n[:max(0, len(g) + 9000 - s)]
    g = np.pad(g, (0, max(0, s + len(n) - len(g)))); g[s:s + len(n)] += n * .12
save('paper_melt', g)
pl = lambda f, n=.9: tone(f, f, n, .28, (1, .5, .28, .14, .08)) + .3 * tone(f * 2.003, f * 2.003, n, .16)
D = [587.3, 659.3, 784, 880, 1174.7]    # D 徵五聲音階
save('done', mix(*[(pl(f), 1, k * .085) for k, f in enumerate(D)], (pl(587.3, 1.3), .7, .51), (pl(880, 1.3), .7, .51), (pl(1174.7, 1.3), .8, .51), (bp(noise(1.1), 5000, 11000) * np.exp(-T(1.1) / .35), .12, .5)))
save('new_kind', mix(*[(pl(f), 1, d) for f, d in ((784, 0), (784, .13), (1174.7, .26), (1568, .42))], (pl(1174.7, 1.2), .7, .42), (bp(noise(1.2), 5000, 11000) * np.exp(-T(1.2) / .4), .15, .42)))
save('tap', tone(900, 700, .05, .018, (1, .2)), .12)
