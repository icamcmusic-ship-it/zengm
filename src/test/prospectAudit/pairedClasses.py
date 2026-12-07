# Analysis of prospectClasses.script.test.ts output (docs/audit-prospects.md): knee off vs on, paired by class and pid.
# Usage: python3 pairedClasses.py classes.json
import json, re, sys, statistics as st
from collections import Counter

d = json.load(open(sys.argv[1]))
SK = ["ins", "dnk", "ft", "fg", "tp", "oiq", "diq", "drb", "pss", "reb"]
ATH = ["hgt", "stre", "spd", "jmp", "endu", "wng"]
EXP = ["pdef", "idef", "oreb", "dreb", "csh", "dsh", "bsc"]
ELITE = re.compile(r"Sniper|Sharpshoot|Logo|Deep-Range|Splash|Laser|Automatic|Silk|Big Range|Lockdown|\bLock\b|Clamp|Eliminator|Engine|Force of Nature|Yamming|Prodigy|Phenom|Savant|Maestro|\bKing\b|Apex|Anomaly|Triple-Double|Superstar|Do-It-All|Wizard|Pharaoh|Master|Mr\.|Walking Bucket|Shot Creator|Shot-Creating|Ankle|Eras|Obliterat|Rim Reaper|Rim-Reaping|Terror|Fortress|\bGlide\b|Architect|\bGeneral\b|Titan|Juggernaut|Unicorn|Deadeye|\bAce\b|Walking-Bucket|Prototype")
SUB_ATH = {12, 13, 14, 15}  # filled below from data when possible


def tiers(rows):
    return {
        "1-3": [r for r in rows if r["rank"] <= 3],
        "4-10": [r for r in rows if 4 <= r["rank"] <= 10],
        "11-30": [r for r in rows if 11 <= r["rank"] <= 30],
        "31-60": [r for r in rows if 31 <= r["rank"] <= 60],
        "1-60": [r for r in rows if r["rank"] <= 60],
        "61+": [r for r in rows if r["rank"] > 60],
    }


def cnt(r, keys, t=75):
    return sum(1 for k in keys if (r["r"].get(k) or 0) >= t)


# Skill subs: indexes whose base is not spd/jmp (sub order from common/subRatings.ts: the last four are the speed and leaping subs)
NSUB = len(d["off"][0]["sub"])
SKSUB = list(range(NSUB - 4))

for mode in ("off", "on"):
    print(f"\n== knee {mode}: n={len(d[mode])}")
    print("tier | any base skill>=75 % | base skills>=75 /player | any skill sub>=75 % | skill subs>=75 /player | SK>=70 /player | athletic>=75 /player | mean ovr | mean pot | mean value | best skill | elite-word labels %")
    for name, rows in tiers(d[mode]).items():
        lab = [r["label"] for r in rows if r.get("label")]
        print(name, "|", f"{100 * sum(cnt(r, SK) > 0 for r in rows) / len(rows):.1f}",
              f"| {st.mean([cnt(r, SK) for r in rows]):.3f}",
              f"| {100 * sum(any(r['sub'][i] >= 75 for i in SKSUB) for r in rows) / len(rows):.1f}",
              f"| {st.mean([sum(r['sub'][i] >= 75 for i in SKSUB) for r in rows]):.3f}",
              f"| {st.mean([cnt(r, SK, 70) for r in rows]):.3f}",
              f"| {st.mean([cnt(r, ['stre', 'spd', 'jmp', 'endu', 'hgt']) for r in rows]):.3f}",
              f"| {st.mean([r['ovr'] for r in rows]):.2f} | {st.mean([r['pot'] for r in rows]):.2f} | {st.mean([r['value'] for r in rows]):.2f}",
              f"| {st.mean([max(r['r'][k] for k in SK) for r in rows]):.1f}",
              f"| {100 * sum(bool(ELITE.search(l)) for l in lab) / max(1, len(lab)):.1f}" if lab else "")
    rows = [r for r in d[mode] if r["rank"] <= 60]
    c = Counter(k for r in rows for k in SK if r["r"][k] >= 75)
    print("base skills >=75 in top 60:", dict(c.most_common()))
    print("share >=75 / >=70 / >=65 per skill, top 60:", {k: (round(100 * sum(r['r'][k] >= 75 for r in rows) / len(rows), 1), round(100 * sum(r['r'][k] >= 70 for r in rows) / len(rows), 1), round(100 * sum(r['r'][k] >= 65 for r in rows) / len(rows), 1)) for k in SK + EXP})

off = {(r["cls"], r["pid"]): r for r in d["off"]}
on = {(r["cls"], r["pid"]): r for r in d["on"]}
com = [k for k in off if k in on]
same_hgt = all(off[k]["r"]["hgt"] == on[k]["r"]["hgt"] for k in com)
ch = [k for k in com if off[k]["r"] != on[k]["r"]]
print(f"\n== paired: {len(com)} prospects ({len(off)} / {len(on)}), height identical: {same_hgt}, ratings changed: {len(ch)} ({100 * len(ch) / len(com):.1f}%)")
for label, keys in (("all", com), ("changed", ch)):
    if not keys:
        continue
    print(label, "d_ovr", round(st.mean([on[k]["ovr"] - off[k]["ovr"] for k in keys]), 3),
          "| ovr changed share", round(100 * sum(on[k]["ovr"] != off[k]["ovr"] for k in keys) / len(keys), 1),
          "| d_pot", round(st.mean([on[k]["pot"] - off[k]["pot"] for k in keys]), 3),
          "| |d_pot|", round(st.mean([abs(on[k]["pot"] - off[k]["pot"]) for k in keys]), 3),
          "| d_value", round(st.mean([on[k]["value"] - off[k]["value"] for k in keys]), 3))
if ch:
    print("changed: mean change per rating", {k: round(st.mean([on[x]["r"][k] - off[x]["r"][k] for x in ch]), 2) for k in ATH + SK + EXP})
# draft order: how many of each class's top 14 / top 60 (by value) stay in it
keep14 = []
keep60 = []
for c in sorted({k[0] for k in com}):
    a = sorted([r for r in d["off"] if r["cls"] == c], key=lambda r: -r["value"])
    b = sorted([r for r in d["on"] if r["cls"] == c], key=lambda r: -r["value"])
    keep14.append(len({r["pid"] for r in a[:14]} & {r["pid"] for r in b[:14]}) / 14)
    keep60.append(len({r["pid"] for r in a[:60]} & {r["pid"] for r in b[:60]}) / 60)
print("top-14 kept", round(100 * st.mean(keep14), 1), "% | top-60 kept", round(100 * st.mean(keep60), 1), "%")
