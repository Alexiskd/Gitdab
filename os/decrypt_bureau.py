"""Déchiffre les fichiers du Bureau (*.enc) pendant la construction de l'image, avec CV_KEY."""
import os
import sys
from pathlib import Path

src, dest = Path(sys.argv[1]), Path(sys.argv[2])
dest.mkdir(parents=True, exist_ok=True)
key = os.environ.get("CV_KEY", "").strip()
if not key:
    print("CV_KEY absent : Bureau laissé vide.")
    sys.exit(0)
from cryptography.fernet import Fernet

f = Fernet(key.encode())
for enc in src.glob("*.enc"):
    (dest / enc.name[:-4]).write_bytes(f.decrypt(enc.read_bytes()))
    print("Bureau :", enc.name[:-4])
