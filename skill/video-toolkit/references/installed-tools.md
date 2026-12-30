# Tools that need installing

These are too large to bundle. The install script gets them from their own public sources, at tested versions. It needs git, uv, Node.js 22+ and FFmpeg, plus make for OpenMontage.

```bash
bash <this skill's folder>/scripts/install.sh remotion chatterbox   # name only what the task needs
```

Names: `hyperframes`, `remotion`, `manimgl`, `chatterbox`, `openmontage`, `slack-gif`. They go in `~/video-tools`, and paths below are inside it. Chatterbox takes about 6 GB.

## Remotion

A blank project is in `remotion-blank/`. Copy that folder for each new video.

- Preview: `npm run dev`
- One frame: `npx remotion still MyComp out/frame.png --frame=45`
- Video: `npx remotion render MyComp out/video.mp4`

If Remotion can't download its browser, find an installed Chrome Headless Shell and pass `--browser-executable=<path>`. In Claude Code cloud sessions it is `/opt/pw-browsers/chromium_headless_shell`. Remotion is free for teams of up to 3; larger companies need a paid license.

## manimgl

A working example:

```python
from manimlib import *


class SquareToCircle(Scene):
    def construct(self):
        square = Square(fill_opacity=0.5)
        self.play(ShowCreation(square))
        self.play(ReplacementTransform(square, Circle(fill_opacity=0.5)))
```

- Window: `manimgl/.venv/bin/manimgl scene.py SceneName`
- Save the last frame: add `-s -w`
- Save the video: add `-w`

With no screen, put `xvfb-run -a` in front. Math formulas also need LaTeX; plain text and shapes do not. manimgl and Manim Community (`manim`) are different libraries, so do not mix their examples.

## Chatterbox

Run scripts with `chatterbox/.venv/bin/python`. Nano is the smallest model and runs on a normal processor:

```python
import torchaudio as ta
from chatterbox.tts_turbo import ChatterboxTurboTTS

model = ChatterboxTurboTTS.from_pretrained(device="cpu", nano=True)
wav = model.generate("Your line here.")
ta.save("voice.wav", wav, model.sr)
```

Use `device="cuda"` with an NVIDIA card. To clone a voice, pass `audio_prompt_path="clip.wav"` with about 10 seconds of speech from someone who agreed to it. The first run downloads about 3 GB from `huggingface.co` and `us.aws.cdn.hf.co`. If the download stalls, run `export HF_HUB_DISABLE_XET=1` and try again.

## OpenMontage

Work inside `OpenMontage` and start with its `AGENT_GUIDE.md`. `make preflight` lists what works with the current keys, and `make demo-list` lists demos that need none. The user adds API keys to `OpenMontage/.env`; never ask for them in chat. It is AGPL-3.0: sharing or hosting a changed version means publishing the changes.

## GSAP

For browser animations. Run `npm install gsap` in the project that needs it.

## Openverse

`https://api.openverse.org/v1/` searches openly licensed images and audio without a key, with a small daily limit. Check each result's license: CC0 needs no credit, CC BY does, and NC files cannot be used commercially.

## Slack GIF packages

`slack-gif` creates `slack-gif/.venv` with what the Slack GIF creator needs. Run its scripts with `slack-gif/.venv/bin/python`.
