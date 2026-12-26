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


def strike(hz, seconds=1.0):
    """A bright metal bell, which cuts through where wood wouldn't."""
    t = np.arange(int(RATE * seconds)) / RATE
    parts = [(1, 1.0, 0.5), (2.0, 0.7, 0.36), (2.99, 0.5, 0.24), (4.17, 0.34, 0.15), (5.43, 0.22, 0.09), (6.8, 0.12, 0.05)]
    return sum(a * np.exp(-t / d) * np.sin(2 * np.pi * hz * m * t) for m, a, d in parts) * np.minimum(1, t / 0.0012)


def boom(hz=58, seconds=1.3):
    """A deep drum. The overtones keep it audible on a phone's small speaker."""
    t = np.arange(int(RATE * seconds)) / RATE
    fall = hz * (1 + 1.6 * np.exp(-t / 0.035))
    phase = 2 * np.pi * np.cumsum(fall) / RATE
    skin = low_pass(rng.normal(size=len(t)), 1800) * np.exp(-t / 0.03) * 1.6
    return (np.sin(phase) + 0.7 * np.sin(2 * phase) + 0.55 * np.sin(4 * phase) + 0.3 * np.sin(6 * phase)) * np.exp(-t / 0.34) + skin


def brass(notes, seconds, swell=0.05):
    """A held chord, like horns far across a hall."""
    t = np.arange(int(RATE * seconds)) / RATE
    total = np.zeros(len(t))
    for hz in notes:
        for detune in (-0.0025, 0, 0.0028):
            for k in range(1, 9):
                total += np.sin(2 * np.pi * hz * (1 + detune) * k * t + k) / k ** 1.25
    return total / len(notes) * np.minimum(1, t / swell) * np.exp(-t / (seconds * 0.42))


def dense(x, drive):
    """Evens out the peaks, so it sounds louder without clipping."""
    x = x / np.max(np.abs(x))
    return np.tanh(x * drive) / np.tanh(drive)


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
check = put(put(silence(1.1), knock(1.2, 1.6), 0), strike(E * 2, 0.9) * 0.9, 0.0)
save('check', dense(room(put(check, strike(B * 2, 0.9) * 1.1, 0.13)), 2.4), 0.94)
# The drum lands with the mating move, and again when the king hits the board (MATE.landsMs in sounds.ts).
mate = put(put(silence(3.0), knock(1.4, 1.6) * 1.1, 0), boom() * 1.3, 0.02)
mate = put(put(mate, brass([D / 2, A / 2, D, F], 1.0) * 0.55, 0.04), strike(D * 2, 1.2) * 0.45, 0.04)
mate = put(put(put(mate, knock(1.9, 0.9) * 1.6, 0.9), boom(49, 1.6) * 1.6, 0.9), brass([D / 2, A / 2, D, F * 2 ** (1 / 12), A], 2.05, 0.02) * 0.8, 0.92)
save('checkmate', dense(room(mate, 0.3), 2.8), 0.98)
save('promote', room(put(put(silence(1.3), knock(), 0), tune([(C * 2, 0), (E * 2, 0.08), (G * 2, 0.16), (C * 4, 0.24)], 1.2, 0.5), 0.05)), 0.66)
save('illegal', room(low_pass(knock(1.7, 0.25), 700)), 0.42)
save('lift', room(knock(0.35, 0.5, 0.08), 0.08), 0.14)
save('tap', room(knock(0.45, 1.1, 0.07), 0.08), 0.2)
save('start', room(put(put(silence(0.95), knock(0.9), 0), tune([(G, 0), (C * 2, 0.11)], 0.85, 0.5), 0.04)), 0.55)
save('win', room(tune([(C, 0), (E, 0.12), (G, 0.24), (C * 2, 0.36), (E * 2, 0.5), (G, 0.5), (C * 2, 0.5)], 1.9)), 0.7)
save('lose', room(tune([(A, 0), (F, 0.2), (D, 0.42), (D / 2, 0.42), (F / 2, 0.42)], 1.8)), 0.6)
save('draw', room(tune([(G, 0), (D * 2, 0.16), (G, 0.36), (D, 0.36)], 1.5)), 0.58)
