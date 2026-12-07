# Analysis for prospectAudit.script.test.ts output (docs/audit-prospects.md). Usage: python3 analyze.py s1.json s2.json ...
import json, sys, re, statistics as st
from collections import Counter, defaultdict

files = sys.argv[1:]
ELITE = re.compile(r"Sniper|Sharpshoot|Logo|Deep-Range|Splash|Laser|Automatic|Silk|Big Range|Lockdown|\bLock\b|Clamp|Eliminator|Engine|Force of Nature|Yamming|Prodigy|Phenom|Savant|Maestro|\bKing\b|Apex|Anomaly|Triple-Double|Superstar|Do-It-All|Wizard|Pharaoh|Master|Mr\.|Walking Bucket|Shot Creator|Shot-Creating|Ankle|Eras|Obliterat|Rim Reaper|Rim-Reaping|Terror|Fortress|\bGlide\b|Architect|\bGeneral\b|Titan|Juggernaut|Unicorn|Deadeye|\bAce\b|Walking-Bucket|Prototype")
ATH = ["hgt", "stre", "spd", "jmp", "endu", "wng"]
SK = ["ins", "dnk", "ft", "fg", "tp", "oiq", "diq", "drb", "pss", "reb"]
EXP = ["pdef", "idef", "oreb", "dreb", "csh", "dsh", "bsc"]
ALL = ATH + SK + EXP
groups = defaultdict(list)
subn = subb = None
for f in files:
    d = json.load(open(f))
    subn, subb = d["subNames"], d["subBase"]
    s0 = d["seasons"][0]["season"]
    for s in d["seasons"]:
        si = s["season"] - s0
        for p in s["prospects"]:
            p["si"] = si
            rk = p["rank"]
            b = "P01-03" if rk <= 3 else "P04-10" if rk <= 10 else "P11-30" if rk <= 30 else "P31-60" if rk <= 60 else "Pundrafted"
            groups[b].append(p)
            if rk <= 60:
                groups["P_all60"].append(p)
                groups["P_all60_" + ("late" if si >= 3 else "creation")].append(p)
        for p in s["league"]:
            p["si"] = si
            if p["dy"] == s["season"] - 1:
                groups["Rookie"].append(p)
            if p["tid"] >= 0:
                a = p["age"]
                if 25 <= a <= 30:
                    groups["Vet25-30"].append(p)
                if 22 <= a <= 24:
                    groups["Young22-24"].append(p)
                if a >= 31:
                    groups["Vet31+"].append(p)


def val(r, k):
    return r["r"].get(k)


def sh(rows, k, t):
    v = [val(r, k) for r in rows if val(r, k) is not None]
    return 100 * sum(x >= t for x in v) / max(1, len(v))


def cnt(r, keys, t=75):
    return sum(1 for k in keys if (val(r, k) or 0) >= t)


order = ["P01-03", "P04-10", "P11-30", "P31-60", "Pundrafted", "P_all60", "P_all60_creation", "P_all60_late", "Rookie", "Young22-24", "Vet25-30", "Vet31+"]
print("n:", {g: len(groups[g]) for g in order})
for t in (60, 70, 75, 80, 85):
    print(f"\n## share >={t} (%)\nrating|" + "|".join(order))
    for k in ALL:
        print(k + "|" + "|".join(f"{sh(groups[g], k, t):.1f}" for g in order))
print("\n## mean rating")
for k in ALL + ["ovr", "pot"]:
    def m(g):
        v = [val(r, k) if k in r["r"] else r[k] for r in groups[g]]
        v = [x for x in v if x is not None]
        return st.mean(v) if v else 0
    print(k + "|" + "|".join(f"{m(g):.1f}" for g in order))
print("\n## base skills >=75 per player: mean | %0 %1 %2 %3+ | skill+expanded | athletic(stre/spd/jmp/endu) | SK>=70 | SK>=80")
for g in order:
    c = [cnt(r, SK) for r in groups[g]]
    if not c:
        continue
    C = Counter(min(x, 3) for x in c)
    print(f"{g}|{st.mean(c):.2f}|" + "|".join(f"{100 * C[i] / len(c):.0f}" for i in range(4))
          + f"|{st.mean([cnt(r, SK + EXP) for r in groups[g]]):.2f}|{st.mean([cnt(r, ['stre', 'spd', 'jmp', 'endu']) for r in groups[g]]):.2f}"
          + f"|{st.mean([cnt(r, SK, 70) for r in groups[g]]):.2f}|{st.mean([cnt(r, SK, 80) for r in groups[g]]):.2f}")
print("\n## which ratings make up the 75+ hits")
for g in ["P_all60", "Rookie", "Vet25-30"]:
    c = Counter()
    for r in groups[g]:
        for k in ALL:
            if (val(r, k) or 0) >= 75:
                c[k] += 1
    tot = sum(c.values()) or 1
    print(g, f"hits/player {tot / len(groups[g]):.2f}:", ", ".join(f"{k} {100 * v / tot:.0f}%" for k, v in c.most_common(14)))
print("\n## sub-ratings share >=75 / >=85: P01-03 | top60 | rookies | vets25-30")
for i, n in enumerate(subn):
    def s(g, t):
        v = [r["sub"][i] for r in groups[g] if r.get("sub")]
        return 100 * sum(x >= t for x in v) / max(1, len(v))
    print(f"{n} ({subb[i]})|" + "|".join(f"{s(g, 75):.1f}/{s(g, 85):.1f}" for g in ["P01-03", "P_all60", "Rookie", "Vet25-30"]))
print("subs>=75 per player:", {g: round(st.mean([sum(1 for x in (r.get('sub') or []) if x >= 75) for r in groups[g]]), 2) for g in order if groups[g]})
print("\n## labels (fuzz 0)")
for g in ["P01-03", "P04-10", "P11-30", "P31-60", "Rookie"]:
    L = [r.get("label") for r in groups[g] if r.get("label")]
    if L:
        e = sum(1 for l in L if ELITE.search(l))
        print(g, len(L), f"elite-word {100 * e / len(L):.1f}%", Counter(L).most_common(5))
print("\n## by season index: vets25-30 SK75/player, ovr | top60 prospects SK75, ovr, pot | rookies SK75")
bys, rk, pr = defaultdict(list), defaultdict(list), defaultdict(list)
for r in groups["Vet25-30"]:
    bys[r["si"]].append(r)
for r in groups["Rookie"]:
    rk[r["si"]].append(r)
for r in groups["P_all60"]:
    pr[r["si"]].append(r)
for si in sorted(bys):
    line = f"{si}|{st.mean([cnt(r, SK) for r in bys[si]]):.2f}|{st.mean([r['ovr'] for r in bys[si]]):.1f}"
    if pr[si]:
        line += f"|{st.mean([cnt(r, SK) for r in pr[si]]):.2f}|{st.mean([r['ovr'] for r in pr[si]]):.1f}|{st.mean([r['pot'] for r in pr[si]]):.1f}"
    if rk[si]:
        line += f"|{st.mean([cnt(r, SK) for r in rk[si]]):.2f}"
    print(line)
print("\n## top-60 prospects by ovr band: n, SK75/player")
by = defaultdict(list)
for r in groups["P_all60"]:
    by[r["ovr"] // 5 * 5].append(cnt(r, SK))
for k in sorted(by):
    print(k, len(by[k]), round(st.mean(by[k]), 2))
for g in ["P01-03", "P_all60", "Rookie", "Vet25-30"]:
    print("best base skill, mean:", g, round(st.mean(max(val(r, k) for k in SK) for r in groups[g]), 1))
print("\n## skill sub-ratings (not spd/jmp subs) >=75 per player | share with any | max (sub - its base) mean | share with a skill sub >= base+15")
SKSUB = [i for i, b in enumerate(subb) if b not in ("spd", "jmp")]
for g in order:
    rows = [r for r in groups[g] if r.get("sub")]
    if not rows:
        continue
    c = [sum(1 for i in SKSUB if r["sub"][i] >= 75) for r in rows]
    off = [max(r["sub"][i] - r["r"][subb[i]] for i in SKSUB) for r in rows]
    print(f"{g}|{st.mean(c):.2f}|{100 * sum(x > 0 for x in c) / len(c):.1f}%|{st.mean(off):.1f}|{100 * sum(o >= 15 for o in off) / len(off):.1f}%"
          + f"| any base skill>=75: {100 * sum(cnt(r, SK) > 0 for r in rows) / len(rows):.1f}%")
