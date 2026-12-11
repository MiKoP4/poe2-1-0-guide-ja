"""Build a static snapshot from a checkout of grindinggear/poe2-skilltree-export."""
import argparse
import hashlib
import json
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "tree"
PRE_1_0 = "bd87e6512c92b868542eddfb1ba4ea8b6dc2da36"  # Official 0.5.5 export


def read(path):
    return json.loads(path.read_bytes())


def plain(text):
    text = re.sub(r"\[([^\[\]]+)\]", lambda m: m[1].split("|")[-1], text)
    return re.sub(r"<underline>\{([^}]+)\}", r"\1", text).strip()


def new_major_ids(baseline, current):
    def major_nodes(tree):
        return {n["id"]: n for group in ("nodes", "skillOverrides") for n in tree[group].values()
                if n.get("isNotable") or n.get("isKeystone")}

    def identity(n):
        return bool(n.get("isKeystone")), plain(n["name"]).casefold()

    def effects(n):
        return tuple(sorted(plain(s).casefold() for s in n.get("stats", [])))

    old, new = major_nodes(baseline), major_nodes(current)
    old_names = {identity(n) for n in old.values()}
    retained = {}
    for key, n in new.items():
        if key in old and identity(n) == identity(old[key]):
            retained.setdefault(identity(n), set()).add(effects(n))

    result = set()
    for key, n in new.items():
        name = identity(n)
        # An existing passive may move or be copied into a class override. Two
        # different passives may also share a name in the same release.
        if name in old_names and (name not in retained or effects(n) in retained[name]):
            continue
        previous = old.get(key)
        if previous and effects(previous) == effects(n) and n.get("variantEffects") == previous.get("variantEffects"):
            continue
        # Renamed granted skills and the documented rework of Unravelling.
        if previous and (previous["name"], n["name"]) in {
            ("Ruzhan's Trap", "Ruzhan's Gambit"), ("Kelari's Judgment", "Kelari's Judgement"),
            ("Unravelling", "Threads of Chaos"),
        }:
            continue
        result.add(key)
    return result


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("official", type=Path, nargs="?", help="Existing official checkout. Default: fetch current main.")
    p.add_argument("--locales", nargs=2, type=Path, metavar=("EN", "JA"))
    args = p.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        checkout = args.official
        if not checkout:
            checkout = Path(tmp) / "export"
            subprocess.run(["git", "clone", "--depth", "1", "https://github.com/grindinggear/poe2-skilltree-export.git", checkout], check=True)
        build(checkout, args.locales)


def build(checkout, locales):
    def git(*cmd):
        return subprocess.check_output(["git", "-C", checkout, *cmd], text=True).strip()
    if git("status", "--porcelain", "--", "data.json", "assets"):
        raise ValueError("Official export has local changes")
    version = git("log", "-1", "--format=%s")
    preview = version.endswith(" preview")
    if preview:
        version = version.removesuffix(" preview")
    if not re.fullmatch(r"\d+\.\d+(?:\.\d+)?[a-z]?", version):
        raise ValueError(f"Verify upstream version before publishing: {version}")
    if preview and version in git("tag", "--points-at", "HEAD").splitlines():
        preview = False
    source = read(checkout / "data.json")
    new_ids = set()
    if version.split(".")[:2] == ["1", "0"]:
        if subprocess.run(["git", "-C", checkout, "cat-file", "-e", PRE_1_0 + ":data.json"],
                          stderr=subprocess.DEVNULL).returncode:
            subprocess.run(["git", "-C", checkout, "fetch", "--depth=1", "origin", PRE_1_0], check=True)
        baseline = json.loads(subprocess.check_output(["git", "-C", checkout, "show", PRE_1_0 + ":data.json"]))
        new_ids = new_major_ids(baseline, source)
    en, ja = [read(path) for path in locales] if locales else [{}, {}]
    names, stats = {}, {}
    previous_classes = {}
    if not locales and (OUT / "snapshot.json").exists():
        previous = read(OUT / "snapshot.json")
        previous_classes = {c["en"]: c for c in previous["classes"]}
        for n in [*previous["nodes"].values(), *previous["overrides"].values()]:
            if n["ja"]:
                names[n["en"]] = n["ja"]
            stats.update({e: j for e, j in n["stats"] if j})
            for variant in n.get("variants", []):
                stats.update({e: j for e, j in variant["stats"] if j})
    for key, n in en.get("nodes", {}).items():
        j = ja["nodes"].get(key, {})
        if n.get("id") != j.get("id") or not n.get("name") or not j.get("name"):
            continue
        names[plain(n["name"])] = plain(j["name"])
        if len(n.get("stats", [])) == len(j.get("stats", [])):
            for e, t in zip(n.get("stats", []), j.get("stats", [])):
                stats[plain(e)] = plain(t)
                if ": " in e and ": " in t:
                    stats.setdefault(plain(e.split(": ", 1)[1]), plain(t.split(": ", 1)[1]))
    manual = read(Path(__file__).with_name("tree-ja.json"))
    names.update(manual["names"])
    stats.update(manual["stats"])
    frames = read(checkout / "assets/skills.json")["frames"]
    icons = {}
    missing_names, missing_stats = set(), set()

    def translate_stats(lines):
        result = []
        for raw in lines:
            english = plain(raw)
            japanese = stats.get(english, "")
            if english and not japanese:
                missing_stats.add(english)
            result.append([english, japanese])
        return result

    def project(n):
        english = plain(n["name"])
        name = names.get(english, "")
        local_en = en.get("nodes", {}).get(str(n["skill"]), {})
        local_ja = ja.get("nodes", {}).get(str(n["skill"]), {})
        if (local_en.get("id") == local_ja.get("id") == n["id"]
                and local_en.get("name") == n["name"] and local_ja.get("name")
                and not ("shade" in english.casefold() and english in manual["names"])):
            name = plain(local_ja["name"])
        if english and not name:
            missing_names.add(english)
        kind = "keystone" if n.get("isKeystone") else "notable" if n.get("isNotable") else "normal"
        sprite = kind + "Active:" + n.get("icon", "")
        if sprite not in frames:
            sprite = "normalActive:" + n.get("icon", "")
        frame = frames.get(sprite)
        record = dict(en=english, ja=name, stats=translate_stats(n.get("stats", [])))
        if n["id"] in new_ids and (n.get("isNotable") or n.get("isKeystone")):
            record["newIn10"] = True
        if n.get("variantEffects"):
            record["variants"] = [
                {"effect": v["effect"], "stats": translate_stats(v["stats"])}
                for v in n["variantEffects"]
            ]
        if frame:
            rect = frame["frame"]
            icons[sprite] = [rect[k] for k in ("x", "y", "w", "h")]
            record["icon"] = sprite
        for key in ("ascendancyId", "classStartIndex", "isAscendancyStart", "isFree", "isMastery",
                    "isBlighted", "isKeystone", "isNotable", "isJewelSocket", "multipleChoiceParent",
                    "keystonesInRadius", "unlockConstraint"):
            if n.get(key):
                record[key] = n[key]
        return record

    nodes = {k: dict(project(n), x=n["x"], y=n["y"]) for k, n in source["nodes"].items() if k != "root"}
    overrides = {k: project(n) for k, n in source["skillOverrides"].items()}
    edges = []
    if "edges" in source:
        connections = source["edges"]
    else:
        connections = []
        for key, node in source["nodes"].items():
            curves = {str(e["to"]): e for e in node.get("connections", [])}
            for target in node["out"]:
                connections.append({"from": key, "to": target, **curves.get(str(target), {})})
    for e in connections:
        if "root" in (e["from"], e["to"]):
            continue
        if str(e["from"]) not in nodes or str(e["to"]) not in nodes:
            raise ValueError(f"Missing edge endpoint {e}")
        edge = [int(e["from"]), int(e["to"])]
        if "orbitX" in e:
            edge.extend([e["orbitX"], e["orbitY"]])
        edges.append(edge)
    classes = []
    for i, c in enumerate(source["classes"]):
        jc = ja.get("classes", [])[i] if i < len(ja.get("classes", [])) and en["classes"][i]["name"] == c["name"] else {}
        last = previous_classes.get(c["name"], {})
        translations = {(a["id"], a["en"]): a["ja"] for a in last.get("asc", [])}
        official_names = {a["id"]: a["name"] for a in en.get("classes", [])[i]["ascendancies"]} if jc else {}
        translations.update({(a["id"], official_names.get(a["id"])): a["name"] for a in jc.get("ascendancies", [])})
        classes.append(dict(en=c["name"], ja=jc.get("name", last.get("ja", "")), pairs=c.get("overridePairs", {}),
                            asc=[dict(id=a["id"], en=a["name"], ja=translations.get((a["id"], a["name"])) or names.get(a["name"], ""),
                                      pairs=a.get("overridePairs", {})) for a in c["ascendancies"] if a.get("name")]))
    snapshot = dict(version=version, preview=preview, commit=git("rev-parse", "HEAD"), nodes=nodes, edges=edges,
                    overrides=overrides, classes=classes, icons=icons,
                    localeHashes=[hashlib.sha256(path.read_bytes()).hexdigest() for path in locales or []])
    OUT.mkdir(exist_ok=True)
    (OUT / "snapshot.json").write_text(json.dumps(snapshot, ensure_ascii=False, separators=(",", ":")), encoding="utf8")
    shutil.copyfile(checkout / "assets/skills.webp", OUT / "skills.webp")
    index = ROOT / "index.html"
    with index.open(encoding="utf8", newline="") as f:
        html = f.read()
    tab = ".".join(version.split(".")[:2])
    if preview:
        tab += "プレビュー"
    html, count = re.subn(r'(<a href="#tree">)スキルツリー（[^）]+）', rf"\g<1>スキルツリー（{tab}版）", html)
    if count != 1:
        raise ValueError("Expected one #tree tab")
    with index.open("w", encoding="utf8", newline="") as f:
        f.write(html)
    print(version, len(nodes), "nodes;", len(edges), "edges")
    print("Untranslated names:", sorted(missing_names))
    print("Untranslated stats:", sorted(missing_stats))


if __name__ == "__main__":
    main()
