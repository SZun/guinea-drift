"""Keep narration overrides separate from the written script."""

import hashlib
from pathlib import Path


def spoken(phonemes):
    return phonemes.replace("bˈɔɪ", "bˈuːi").replace("kˈɑːvɛɹˌiəns", "kˌoʊvˈɛɹiəns")


def clip_path(line):
    key = "boo-ee-v1:" + line if "buoy" in line.lower() else line
    if "covariance" in line.lower():
        key = "co-variance-v2:" + key
    return Path("assets") / (hashlib.sha256(key.encode()).hexdigest() + ".npy")
