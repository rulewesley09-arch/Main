# Video tools

Video tools for Claude Code.

| What | Where | License |
|---|---|---|
| [HyperFrames](https://github.com/heygen-com/hyperframes) core skills, v0.10.82 | `.claude/skills/` | Apache-2.0 |
| [Motion graphics skills](https://github.com/charlie947/motion-graphics-skills) (15) | `.agents/skills/`, linked from `.claude/skills/` | MIT |
| [Slack GIF creator](https://github.com/ComposioHQ/awesome-claude-skills/tree/master/slack-gif-creator) skill | `.claude/skills/slack-gif-creator` | Apache-2.0 |
| [humanize](https://github.com/harshaneel/humanize) plugin | turned on in `.claude/settings.json` | MIT |
| [sfxwright](https://github.com/m4bwav/sfxwright) sound effects plugin | turned on in `.claude/settings.json` | MIT |
| [OpenMontage](https://github.com/calesthio/OpenMontage) | `tools/OpenMontage` (submodule) | AGPL-3.0 |
| [Chatterbox](https://github.com/resemble-ai/chatterbox) text to speech | `tools/chatterbox` (submodule) | MIT |
| [manimgl](https://github.com/3b1b/manim) math animation | `tools/manimgl/` | MIT |
| [GSAP](https://gsap.com) animation library | `package.json` | GSAP Standard License |
| [First Take](director/README.md), a 3D directing and animation program | `director/` | See [credits](director/CREDITS.md) |
| [Remotion](https://www.remotion.dev) blank video project | `my-video/` | Remotion License (free for teams of up to 3) |

## Use it in another Claude conversation

**As a skill:** `video-toolkit.skill` holds all of this in one file. Download it and upload it where you manage your skills in Claude. It then works in any conversation. The larger tools (OpenMontage, Chatterbox, manimgl, Remotion) are downloaded from their own public sources when a task needs them, so those need a session that can run commands and reach the internet.

**As a repository:** start a Claude Code session and pick this repository. The skills and plugins load on their own.

To rebuild the skill after changing anything, run `python3 skill/build.py`. Its main guide is `skill/video-toolkit/SKILL.md`.

## Setup

```bash
./setup.sh
```

This installs everything in the table. To install only some, name them, for example `./setup.sh remotion chatterbox`. It needs git, make, uv, Node.js 22+ and FFmpeg. Chatterbox uses about 6 GB of disk, plus its voice models, which download from Hugging Face on first use.

## Running the tools

| Tool | Command |
|---|---|
| First Take | `cd director && npm start` |
| Remotion preview | `cd my-video && npm run dev` |
| manimgl example | `cd tools/manimgl && .venv/bin/manimgl first_scene.py SquareToCircle` |
| Chatterbox | `tools/chatterbox/.venv/bin/python your_script.py` |
| OpenMontage | See `tools/OpenMontage/README.md` |

OpenMontage API keys go in `tools/OpenMontage/.env`. Never commit that file.

## Notes for Claude Code cloud sessions

- **manimgl** needs a virtual display: put `xvfb-run -a` before the command, and add `-s -w` to save a still.
- **Remotion** can't download its own browser: add `--browser-executable=/opt/pw-browsers/chromium_headless_shell` to `npx remotion still` and `npx remotion render`.
- **Chatterbox** voice models need `huggingface.co` and `us.aws.cdn.hf.co` allowed in the environment. If a download stalls, run `export HF_HUB_DISABLE_XET=1` first.
- **Openverse** search needs `api.openverse.org` allowed, and has a small daily limit without an account.
