"""Step 3 of 3: train the small network and write it as a JavaScript module.

Usage: python train.py <folder with the samples> <output .js> [epochs]
"""
import base64, functools, glob, sys, time
import jax, jax.numpy as jnp, numpy as np

folder, out = sys.argv[1], sys.argv[2]
epochs = int(sys.argv[3]) if len(sys.argv) > 3 else 12
SIDE = 20


def load(kind):
    names = sorted(glob.glob(f"{folder}/{kind}.*.x.bin"))
    x = np.concatenate([np.fromfile(n, np.float32) for n in names]).reshape(-1, SIDE, SIDE, 1)
    y = np.concatenate([np.fromfile(n.replace(".x.", ".y."), np.uint8) for n in names])
    return x, y


x, y = load("train")
cx, cy = load("check")
print(x.shape, cx.shape, np.bincount(y), flush=True)

C1, C2, HIDDEN = 16, 32, 64
rng = np.random.default_rng(1)
he = lambda *shape: jnp.asarray(rng.normal(size=shape) * np.sqrt(2 / np.prod(shape[:-1])), jnp.float32)
params = dict(
    k1=he(3, 3, 1, C1), b1=jnp.zeros(C1), k2=he(3, 3, C1, C2), b2=jnp.zeros(C2),
    w3=he(4 * 4 * C2, HIDDEN), b3=jnp.zeros(HIDDEN), w4=he(HIDDEN, 10), b4=jnp.zeros(10),
)


def forward(p, x, key=None):
    def layer(x, k, b):
        x = jax.nn.relu(jax.lax.conv_general_dilated(x, k, (1, 1), "VALID", dimension_numbers=("NHWC", "HWIO", "NHWC")) + b)
        return jax.lax.reduce_window(x, -jnp.inf, jax.lax.max, (1, 2, 2, 1), (1, 2, 2, 1), "VALID")
    # 20 -> 18 -> 9 -> 7 -> 3 would lose a row, so pad the second step: 9 -> 8 after a pad of one.
    x = layer(x, p["k1"], p["b1"])
    x = layer(jnp.pad(x, ((0, 0), (0, 1), (0, 1), (0, 0))), p["k2"], p["b2"])
    x = x.reshape(x.shape[0], -1)
    if key is not None:
        x = x * jax.random.bernoulli(key, 0.8, x.shape) / 0.8
    return jax.nn.relu(x @ p["w3"] + p["b3"]) @ p["w4"] + p["b4"]


def loss(p, x, y, key):
    logs = jax.nn.log_softmax(forward(p, x, key))
    soft = jax.nn.one_hot(y, 10) * 0.95 + 0.005
    return -(soft * logs).sum(1).mean()


@jax.jit
def step(p, m, v, t, x, y, key, rate):
    g = jax.grad(loss)(p, x, y, key)
    m = jax.tree.map(lambda a, b: 0.9 * a + 0.1 * b, m, g)
    v = jax.tree.map(lambda a, b: 0.999 * a + 0.001 * b * b, v, g)
    p = jax.tree.map(lambda p, m, v: p - rate * (m / (1 - 0.9**t)) / (jnp.sqrt(v / (1 - 0.999**t)) + 1e-8), p, m, v)
    return p, m, v


guess = jax.jit(lambda p, x: forward(p, x).argmax(1))
m = v = jax.tree.map(jnp.zeros_like, params)
key = jax.random.PRNGKey(0)
batch, t = 256, 0
total = epochs * (len(x) // batch)
for epoch in range(epochs):
    started = time.time()
    order = rng.permutation(len(x))
    for i in range(len(x) // batch):
        t += 1
        key, sub = jax.random.split(key)
        pick = order[i * batch : (i + 1) * batch]
        rate = 0.002 * 0.5 * (1 + np.cos(np.pi * t / total)) + 1e-5
        params, m, v = step(params, m, v, t, x[pick], y[pick], sub, rate)
    said = np.concatenate([np.asarray(guess(params, cx[i : i + 4096])) for i in range(0, len(cx), 4096)])
    print(epoch, f"check {np.mean(said == cy):.4f}", f"{time.time() - started:.0f}s", flush=True)

lines = []
for name, value in params.items():
    value = np.asarray(value)
    scale = float(np.abs(value).max()) / 127
    whole = np.round(value / scale).astype(np.int8)
    lines.append(f'  {name}: {{ scale: {scale:.8g}, data: "{base64.b64encode(whole.tobytes()).decode()}" }},')
open(out, "w").write(
    "// The trained numbers of the digit network in `digitNet.js`. Written by\n"
    "// `tools/train-digits/train.py`: never edit it by hand. Each layer is a base64\n"
    "// string of signed bytes, and `scale` turns a byte back into a weight.\n"
    "export const DIGIT_WEIGHTS = {\n" + "\n".join(lines) + "\n};\n"
)
