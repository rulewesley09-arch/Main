#!/usr/bin/env python3
"""Build video-toolkit.skill from this repository. Needs git and network access."""
import re
import shutil
import subprocess
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SKILLS = ROOT / ".claude" / "skills"
HYPERFRAMES = ["hyperframes", "hyperframes-cli", "hyperframes-registry", "media-use", "reverse-any-video", "style-sampling"]
PLUGINS = {
    "humanize": ("https://github.com/harshaneel/humanize", "9c3dec34dc8e0ed9d26de14a869900a714da8f9e"),
    "sfxwright": ("https://github.com/m4bwav/sfxwright", "204831be338df55011039f57326e4ea495f11490"),
}
STAMP = (2026, 1, 1, 0, 0, 0)  # fixed, so the same input gives the same file


def files(folder):
    for path in sorted(folder.rglob("*")):
        if path.is_file() and "__pycache__" not in path.parts and "node_modules" not in path.parts:
            yield path


def write_zip(target, folder, prefix=""):
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as bundle:
        for path in files(folder):
            entry = zipfile.ZipInfo(prefix + path.relative_to(folder).as_posix(), STAMP)
            entry.compress_type = zipfile.ZIP_DEFLATED
            entry.external_attr = (path.stat().st_mode & 0o777) << 16
            bundle.writestr(entry, path.read_bytes())


def add_tool(source, target):
    """Copy a skill, renaming SKILL.md: an uploaded skill may hold only one."""
    shutil.copytree(source, target, ignore=shutil.ignore_patterns("__pycache__", "evals"))
    (target / "SKILL.md").rename(target / "GUIDE.md")
    for path in target.rglob("*.md"):
        text = path.read_text(encoding="utf-8")
        path.write_text(re.sub(r"\bSKILL\.md\b", "GUIDE.md", text), encoding="utf-8")


with tempfile.TemporaryDirectory() as temp:
    temp = Path(temp)
    out = temp / "video-toolkit"
    shutil.copytree(ROOT / "skill" / "video-toolkit", out, ignore=shutil.ignore_patterns("__pycache__"))
    tools, licenses = out / "tools", out / "licenses"
    tools.mkdir()
    licenses.mkdir()

    # Uploads reject nested archives, so only the guides ship; install.sh fetches the scripts and assets.
    for name in HYPERFRAMES:
        add_tool(SKILLS / name, tools / "hyperframes" / name)
        for path in list(files(tools / "hyperframes" / name)):
            if path.suffix != ".md" or "assets" in path.parts or "luts" in path.parts:
                path.unlink()
    shutil.copy(SKILLS / "HYPERFRAMES-LICENSE", licenses / "hyperframes.txt")

    for source in sorted((ROOT / ".agents" / "skills").iterdir()):
        if source.is_dir():
            add_tool(source, tools / "motion-graphics" / source.name)
    shutil.copy(ROOT / ".agents" / "skills" / "MOTION-GRAPHICS-LICENSE", licenses / "motion-graphics.txt")

    add_tool(SKILLS / "slack-gif-creator", tools / "slack-gif-creator")
    shutil.copy(SKILLS / "slack-gif-creator" / "LICENSE.txt", licenses / "slack-gif-creator.txt")

    for name, (url, commit) in PLUGINS.items():
        clone = temp / f"{name}-repo"
        subprocess.run(["git", "clone", "-q", url, clone], check=True)
        subprocess.run(["git", "-C", clone, "checkout", "-q", commit], check=True)
        wanted = {"humanize": ["humanize", "ai-check"], "sfxwright": ["sfxwright"]}[name]
        for skill in wanted:
            source = next(p.parent for p in sorted(clone.rglob("SKILL.md")) if p.parent.name == skill)
            add_tool(source, tools / skill)
        shutil.copy(clone / "LICENSE", licenses / f"{name}.txt")

    target = ROOT / "video-toolkit.skill"
    write_zip(target, out, "video-toolkit/")
    with zipfile.ZipFile(target) as bundle:
        names = bundle.namelist()
    assert [n for n in names if n.endswith("SKILL.md")] == ["video-toolkit/SKILL.md"]
    assert not [n for n in names if n.endswith((".zip", ".skill", ".tar", ".gz", ".tgz", ".7z", ".rar"))]
    print(f"{target}: {len(names)} files, {target.stat().st_size / 1e6:.1f} MB")
