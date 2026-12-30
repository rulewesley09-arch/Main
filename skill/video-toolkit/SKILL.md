---
name: video-toolkit
description: One toolkit for making videos, animation, voice, sound effects and GIFs. Bundles HyperFrames, 15 motion graphics guides (animated charts, launch videos, Vox-style explainers, 3D titles, vertical reels), Slack GIF creator, sfxwright sound effects and humanize for scripts, and installs Remotion, manimgl, GSAP, Chatterbox text to speech and OpenMontage on demand. Use whenever the user wants to make, plan, animate, voice, caption, score with sound effects, convert or export a video, reel, short, explainer, promo, title sequence, animated chart, math animation or GIF, wants a voiceover or a sound effect, wants to recreate the style of a reference video, or names any of these tools, even if they never say "toolkit".
---

# Video toolkit

Pick the smallest set of tools that does the job, then read that tool's guide before you start. The guides hold the details; this page only routes.

## Choose a tool

| The user wants | Use | Read |
|---|---|---|
| A video built in code; the default choice | HyperFrames | `tools/hyperframes/hyperframes/GUIDE.md` |
| Ready-made transitions, captions, charts, overlays | HyperFrames registry | `tools/hyperframes/hyperframes-registry/GUIDE.md` |
| An editable rebuild of an existing video | HyperFrames | `tools/hyperframes/reverse-any-video/GUIDE.md` |
| A new episode in a set explainer style | HyperFrames | `tools/hyperframes/style-sampling/GUIDE.md` |
| Music, images, icons, transcripts, color grading | media-use | `tools/hyperframes/media-use/GUIDE.md` |
| A specific kind of motion graphic | Motion graphics guides | See the next table |
| A GIF or emoji for Slack | Slack GIF creator | `tools/slack-gif-creator/GUIDE.md` |
| Sound effects: make, edit, check or document | sfxwright | `tools/sfxwright/GUIDE.md`; for cinematics, see the rules below first |
| A script or caption that sounds less like AI | humanize | `tools/humanize/GUIDE.md`; to score text, `tools/ai-check/GUIDE.md` |
| A video in React | Remotion | [references/installed-tools.md](references/installed-tools.md) |
| A math or diagram animation in Python | manimgl | [references/installed-tools.md](references/installed-tools.md) |
| A voiceover or a cloned voice | Chatterbox | [references/installed-tools.md](references/installed-tools.md) |
| A full production pipeline with many AI providers | OpenMontage | [references/installed-tools.md](references/installed-tools.md) |

If the user names a tool, use that one. If the environment already has the same skill installed on its own, such as `hyperframes`, use that copy, because it may be newer.

## Motion graphics guides

Each is at `tools/motion-graphics/<name>/GUIDE.md`. Start with `brand-intake` when the project has no `brand.md` or `MOTION.md`, because the others read those files.

| Guide | Makes |
|---|---|
| `brand-intake` | The brand and motion rules the other guides read |
| `motion-brief-writer` | A build brief from a rough idea |
| `motion-prompt-writer` | A paste-ready prompt for one looping graphic |
| `reference-to-motion` | A scene-by-scene plan from a reference video or look |
| `animated-chart` | A looping chart |
| `milestone-reveal` | A number reveal made of particles |
| `motion-effects` | Any of 16 interface, data, type and particle effects |
| `launch-video` | A 30-45 second product launch |
| `apple-launch-film` | An Apple-style Mac launch film |
| `vox-explainer` | A 30-60 second documentary explainer |
| `title-sequence-3d` | A cinematic 3D opener |
| `newsletter-promo` | A 12-20 second newsletter promo |
| `loop-cover` | A looping cover GIF |
| `model-showdown` | A side-by-side comparison of AI models |
| `reel-export` | A 1080 x 1920 file ready for Reels and TikTok |

## Install HyperFrames before building with it

The guides here are enough for planning. Building also needs the HyperFrames scripts and style presets, which come from its public source:

```bash
bash <this skill's folder>/scripts/install.sh hyperframes
```

They go in `~/video-tools/hyperframes-skills`. That folder is `<SKILLS>` wherever a HyperFrames guide mentions it, and it holds the same guides with their original names. `/hyperframes`, `/media-use` and similar names mean the matching folder. Tell the user before sending the usage note those guides describe, and skip it if they say no.

## Rules for cinematics

These apply to cinematics, cutscenes and film-style scenes, and they win over any tool guide that says otherwise. If the user asks for something different in the conversation, follow that.

1. **Show the shots before rendering.** Give the user stills or a preview of every shot and wait for their approval. Only then start the render. Stills and low-quality previews made for that review are fine.
2. **Use existing sound recordings only.** Do not synthesize or generate sounds. Find real recordings, licensed for the project, and use sfxwright only to edit, layer, place and check them, not its `synth`, `patch` or `gen` commands. If no suitable recording is available, say which sound is missing rather than making one.
3. **Add no music unless the user asks for it.**

## Work order for a video

1. Settle the topic, length, shape (16:9, 9:16 or square) and where it will be posted. Ask only for what is missing.
2. Write the script and shot list. Time the voiceover first if there is one, since it sets the scene lengths.
3. Build the scenes, then show stills or a preview so changes happen before the slow full render. For a cinematic, wait for approval here.
4. Add voice, sound effects and captions, and line them up with the picture.
5. Render, then check the file: length, size, sound, and a few frames across it.

## Things that matter

- **Rights:** use media the user owns or that is licensed for the purpose, and keep the source and credit. Clone a voice only with that person's permission.
- **Bundled copies are fixed versions.** Skip any step in a guide that updates or rewrites the skill itself.
- **Limited sandboxes:** a chat without a terminal can still use the planning, script and brief guides. If a command, download or website is blocked, say what is blocked and give the user the files or commands to run elsewhere.
- **Licenses** for everything bundled are in `licenses/`.
