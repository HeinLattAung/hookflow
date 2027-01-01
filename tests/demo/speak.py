# Speaks one file for each line of demo.mp4, for voice.ts. Reads JSON from stdin.
import json
import sys

import soundfile
import torch
from chatterbox.tts import ChatterboxTTS

files = json.load(sys.stdin)
device = "mps" if torch.backends.mps.is_available() else "cpu"
model = ChatterboxTTS.from_pretrained(device)
seconds = []
for file, text in files.items():
    # The same voice reads a line a little differently each time.
    torch.manual_seed(7)
    audio = model.generate(text, temperature=0.7).squeeze(0).cpu()
    # It leaves silence around every line.
    loud = (audio.abs() > 0.01).nonzero()
    audio = audio[loud[0] : loud[-1] + model.sr // 10]
    soundfile.write(file, audio.numpy(), model.sr)
    seconds.append(len(audio) / model.sr)
print(json.dumps(seconds))
