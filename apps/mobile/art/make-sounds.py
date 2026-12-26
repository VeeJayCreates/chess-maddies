"""Makes every sound in assets/sounds from scratch. Needs numpy: python art/make-sounds.py"""
import wave
from pathlib import Path
import numpy as np

RATE = 44100
OUT = Path(__file__).parent.parent / 'assets' / 'sounds'
rng = np.random.default_rng(7)


def silence(seconds):
    return np.zeros(int(RATE * seconds))


def put(track, sound, at):
    start = int(RATE * at)
    track[start:start + len(sound)] += sound[:max(0, len(track) - start)]
    return track


def low_pass(x, hz):
    a = 1 - np.exp(-2 * np.pi * hz / RATE)
    y, last = np.empty_like(x), 0.0
    for i, v in enumerate(x):
        last += a * (v - last)
        y[i] = last
    return y


def knock(weight=1.0, bright=1.0, seconds=0.24):
    """A felted wooden piece set down on a wooden board: a soft click, then the board ringing briefly."""
    t = np.arange(int(RATE * seconds)) / RATE
    # Frequency, loudness and decay time of each way the wood vibrates.
    modes = [(172, 1.0, 0.045), (318, 0.75, 0.034), (547, 0.5, 0.024), (921, 0.34 * bright, 0.016),
             (1460, 0.24 * bright, 0.011), (2380, 0.13 * bright, 0.007), (3650, 0.06 * bright, 0.004)]
    body = sum(a * np.exp(-t / d) * np.sin(2 * np.pi * f / weight ** 0.35 * t + rng.uniform(0, 0.5)) for f, a, d in modes)
    click = low_pass(rng.normal(size=len(t)), 5200 * bright) * np.exp(-t / 0.0028) * 1.5 * bright
    felt = low_pass(rng.normal(size=len(t)), 900) * np.exp(-t / 0.02) * 0.5
    attack = np.minimum(1, t / 0.0008)
    return (body + click + felt) * attack * weight


def mallet(hz, seconds=1.2, loud=1.0):
    """A soft marimba note."""
    t = np.arange(int(RATE * seconds)) / RATE
    tone = (np.sin(2 * np.pi * hz * t) * np.exp(-t / 0.42) + 0.28 * np.sin(2 * np.pi * hz * 3.93 * t) * np.exp(-t / 0.07)
            + 0.1 * np.sin(2 * np.pi * hz * 9.5 * t) * np.exp(-t / 0.022) + 0.16 * np.sin(2 * np.pi * hz * 2 * t) * np.exp(-t / 0.2))
    return tone * np.minimum(1, t / 0.002) * loud


def room(x, amount=0.16):
    """A little of the room around the board."""
    tail = np.concatenate([x, silence(0.12)])
    out = tail.copy()
    for ms, g in [(11, 0.55), (19, 0.42), (31, 0.3), (47, 0.2), (71, 0.12)]:
        d = int(RATE * ms / 1000)
        out[d:] += low_pass(tail, 2600)[:-d] * g * amount * 2
    return out


def tune(notes, seconds, loud=0.8):
    track = silence(seconds)
    for hz, at in notes:
        put(track, mallet(hz, seconds - at, loud), at)
    return track


def save(name, x, peak):
    x = x / np.max(np.abs(x)) * peak
    fade = int(RATE * 0.02)
    x[-fade:] *= np.linspace(1, 0, fade)
    with wave.open(str(OUT / f'{name}.wav'), 'wb') as f:
        f.setnchannels(1), f.setsampwidth(2), f.setframerate(RATE)
        f.writeframes((x * 32767).astype('<i2').tobytes())
    print(f'{name}: {len(x) / RATE:.2f} s')


OUT.mkdir(parents=True, exist_ok=True)
C, D, E, F, G, A, B = 261.63, 293.66, 329.63, 349.23, 392.0, 440.0, 493.88
save('move', room(knock()), 0.62)
save('opponent', room(knock(weight=1.25, bright=0.7)), 0.56)
save('capture', room(put(put(silence(0.34), knock(0.8, 1.7, 0.16), 0), knock(1.35, 1.0), 0.062)), 0.82)
save('castle', room(put(put(silence(0.42), knock(1.2, 0.8), 0), knock(0.95, 1.05), 0.135)), 0.68)
save('check', room(put(put(silence(0.95), knock(1.1, 1.3), 0), tune([(E * 2, 0), (B * 2, 0.09)], 0.85, 0.55), 0.03)), 0.66)
save('promote', room(put(put(silence(1.3), knock(), 0), tune([(C * 2, 0), (E * 2, 0.08), (G * 2, 0.16), (C * 4, 0.24)], 1.2, 0.5), 0.05)), 0.66)
save('illegal', room(low_pass(knock(1.7, 0.25), 700)), 0.42)
save('lift', room(knock(0.35, 0.5, 0.08), 0.08), 0.14)
save('tap', room(knock(0.45, 1.1, 0.07), 0.08), 0.2)
save('start', room(put(put(silence(0.95), knock(0.9), 0), tune([(G, 0), (C * 2, 0.11)], 0.85, 0.5), 0.04)), 0.55)
save('win', room(tune([(C, 0), (E, 0.12), (G, 0.24), (C * 2, 0.36), (E * 2, 0.5), (G, 0.5), (C * 2, 0.5)], 1.9)), 0.7)
save('lose', room(tune([(A, 0), (F, 0.2), (D, 0.42), (D / 2, 0.42), (F / 2, 0.42)], 1.8)), 0.6)
save('draw', room(tune([(G, 0), (D * 2, 0.16), (G, 0.36), (D, 0.36)], 1.5)), 0.58)
