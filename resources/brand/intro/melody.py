"""The melody of the Triunity Studios opening, made from nothing but numbers.

`python melody.py [folder]` reads `score.json` and writes `melody.wav` (48 kHz, 16 bit, stereo). It needs numpy. The result is
the same file each time, byte for byte, with the same version of numpy.
"""

import json
import sys
import wave
from pathlib import Path

import numpy as np

RATE = 48000
LONG = 6.8
COUNT = int(RATE * LONG)
TIME = np.arange(COUNT) / RATE
HERE = Path(__file__).parent

# The person chose this exact sound, so the small accidents of the noise are part of it. This state brings them back.
STATE = {
    "bit_generator": "PCG64",
    "state": {"state": 213090096858001596635991403368272508174, "inc": 222003063171874261427395693950637096479},
    "has_uint32": 0,
    "uinteger": 0,
}
# The level that gives -17 LUFS and a true peak under -1.5 dB. ffmpeg measured it.
LEVEL_DB = -2.5
CLICK, WAKE = 980, 1310
PAN = [0, -0.45, 0.45, -0.25, 0.05, 0.25, -0.25, -0.1, 0.1, 0.25, 0, 0.1]
LOUD = [0.5, 0.44, 0.46, 0.44, 0.48, 0.5, 0.5, 0.48, 0.5, 0.56, 0.5, 0.62]

rng = np.random.default_rng()


def pitch(note):
    return 440 * 2 ** ((note - 69) / 12)


def put(mix, at, mono, gain=1.0, pan=0.0):
    start = int(at * RATE)
    size = min(len(mono), COUNT - start)
    angle = (pan + 1) * np.pi / 4
    mix[start : start + size, 0] += mono[:size] * gain * np.cos(angle) * 1.414
    mix[start : start + size, 1] += mono[:size] * gain * np.sin(angle) * 1.414


def edge(sound, first=0.002, last=0.05):
    begin, end = int(first * RATE), int(last * RATE)
    sound[:begin] *= np.linspace(0, 1, begin) ** 2
    sound[-end:] *= np.linspace(1, 0, end) ** 2
    return sound


def modes(tone, long, partials, attack=0.002):
    """A thing that somebody strikes. Each partial has its place, its loudness and its decay."""
    t = np.arange(int(long * RATE)) / RATE
    sound = np.zeros_like(t)
    for place, loud, decay in partials:
        if tone * place < 16000:
            sound += loud * np.sin(2 * np.pi * tone * place * t + rng.uniform(0, 0.4)) * np.exp(-t / decay)
    return edge(sound, attack, 0.2)


def marimba(tone, long=1.9, hard=1.0):
    """A bar of rosewood with its tube: the tone is long, and the click of the mallet is short."""
    low = np.clip(tone / 440, 0.4, 3)
    d = 0.95 / low**0.75
    bar = [(1, 1, d), (1.002, 0.25, d * 0.6), (3.94, 0.23 * hard, d * 0.2), (9.7, 0.07 * hard, d * 0.07), (2, 0.05, d * 0.5)]
    sound = modes(tone, long, bar, 0.0012)
    n = int(0.03 * RATE)
    sound[:n] += rng.standard_normal(n) * np.exp(-np.arange(n) / RATE / 0.004) * 0.05 * hard
    return sound


def air(long, low, high, shape, wide=0.55):
    """Noise through a soft band that moves from one height to another."""
    n, hop = int(long * RATE), 512
    window = np.hanning(2 * hop)
    out = np.zeros(n + 4 * hop)
    freqs = np.fft.rfftfreq(2 * hop, 1 / RATE) + 1
    for i in range(0, n + hop, hop):
        k = min(1, i / n)
        middle = low * (high / low) ** k
        band = np.fft.rfft(rng.standard_normal(2 * hop) * window**0.5) * np.exp(-0.5 * (np.log2(freqs / middle) / wide) ** 2)
        out[i : i + 2 * hop] += np.fft.irfft(band) * window**0.5
    out = out[:n]
    k = np.linspace(0, 1, n)
    return edge(out / np.abs(out).max() * shape(k), 0.01, 0.02)


def swell(top, power=2):
    return lambda k: np.where(k < top, (k / top) ** power, ((1 - k) / (1 - top)) ** 1.6)


def low(tone, long, decay):
    t = np.arange(int(long * RATE)) / RATE
    bend = tone * 0.35 * 0.06 * (1 - np.exp(-t / 0.06))
    return edge(np.sin(2 * np.pi * (tone * t + bend)) * np.exp(-t / decay), 0.006, 0.1)


def shaker(gain):
    n = int(0.07 * RATE)
    noise = np.diff(np.diff(rng.standard_normal(n), prepend=0), prepend=0)
    return edge(noise / np.abs(noise).max() * np.exp(-np.arange(n) / RATE / 0.016), 0.004, 0.01) * gain


def block(tone):
    return modes(tone, 0.25, [(1, 1, 0.032), (2.71, 0.45, 0.014), (5.1, 0.15, 0.006)], 0.0008)


def room(dry, long, share, dark):
    n = int(long * RATE)
    t = np.arange(n) / RATE
    size = COUNT + n
    out = dry.copy()
    for side in (0, 1):
        echo = rng.standard_normal(n) * np.exp(-t * 6.9 / long)
        echo[: int(0.012 * RATE)] = 0
        freqs = np.fft.rfftfreq(n, 1 / RATE)
        echo = np.fft.irfft(np.fft.rfft(echo) / (1 + (freqs / dark) ** 2) * (freqs / (freqs + 160)), n)
        echo /= np.sqrt((echo**2).sum())
        out[:, side] += share * np.fft.irfft(np.fft.rfft(dry[:, side], size) * np.fft.rfft(echo, size), size)[:COUNT]
    return out


def seconds(score):
    """The score in seconds. Both the sound and the picture read it."""

    def at(beat):
        return round(score["lead"] + beat * score["step"], 4)

    parts = {name: [at(beat) for beat, _ in score[name]] for name in ("pieces", "name", "end")}
    tune = [score["eye"], *score["pieces"], *score["name"], *score["end"]]
    return {
        "eye": at(score["eye"][0]),
        **parts,
        "blink": [at(beat) for beat in score["blink"]],
        "notes": [[at(beat), note] for beat, note in tune],
        "bass": [[at(beat), note] for beat, note in score["bass"]],
    }


def play(score):
    rng.bit_generator.state = STATE
    times, step = seconds(score), score["step"]
    last, notes = times["end"][1], times["notes"]
    wet, dry = np.zeros((COUNT, 2)), np.zeros((COUNT, 2))
    put(wet, times["eye"] - 0.42, air(0.46, 400, 1900, swell(0.9)), 0.07)  # the eye opens into its first note
    gap = times["name"][0] - times["blink"][1]
    put(wet, times["blink"][1] + 0.02, air(max(0.3, gap), 420, 1500, swell(0.8)), 0.055, 0.1)  # the symbol makes room
    for i, (at, note) in enumerate(notes):
        put(wet, at, marimba(pitch(note)), LOUD[i], PAN[i])
        if i > 5:
            put(wet, at, marimba(pitch(note - 12), 1.8, 0.5), 0.26, -PAN[i])  # the name has two hands
    # A silent part is still made, so the noise of all the others stays the same.
    blink, answer = float(score["blinkSounds"]), float(score["answerSounds"])
    for at, note in times["bass"]:
        heard = blink if at in times["blink"] else 1
        put(wet, at, marimba(pitch(note), 2.4, 0.35), 0.5 * heard)
        put(wet, at, low(pitch(note - 12), 0.7, 0.2), 0.26 * heard)
    for i, note in enumerate(score["chord"]):
        put(wet, last + 0.012 * i, marimba(pitch(note), 2.6, 0.5), 0.24, -0.5 + 0.33 * i)
    put(wet, last + step * 2, marimba(pitch(notes[-1][1] + 12), 1.6, 0.6), 0.1 * answer, 0.35)  # a small answer, far away
    for at, tone, gain in zip(times["blink"], (CLICK, WAKE), (0.34, 0.3)):
        put(dry, at, block(tone), gain * blink, -0.1 if tone < 1000 else 0.1)
    at, beat = times["eye"] + 2 * step, 0
    while at < last - 0.01:
        put(dry, at, shaker(0.035 if beat % 2 else 0.055), 1, 0.35)
        at, beat = at + 2 * step, beat + 1
    sound = room(wet, 1.7, 0.2, 4200) + dry
    end = last + 2.3
    sound *= np.clip((end - TIME) / 0.5, 0, 1)[:, None] ** 1.5
    sound = sound[: int(end * RATE)]
    return sound * 0.7 / np.abs(sound).max() * 10 ** (LEVEL_DB / 20)


def save(sound, file):
    with wave.open(str(file), "wb") as out:
        out.setnchannels(2)
        out.setsampwidth(2)
        out.setframerate(RATE)
        out.writeframes((np.clip(sound, -1, 1) * 32767).astype("<i2").tobytes())


if __name__ == "__main__":
    folder = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE
    save(play(json.loads((HERE / "score.json").read_text(encoding="utf-8"))), folder / "melody.wav")
