# Which skill sub-ratings reach 75 for top-60 prospects in a prospectClasses run, and how far above their base. Usage: subHits.py file mode
import json, sys
from collections import Counter

d = json.load(open(sys.argv[1]))
mode = sys.argv[2] if len(sys.argv) > 2 else "on"
BASES = ["diq"] * 4 + ["tp"] * 3 + ["ins"] * 3 + ["dnk"] * 2 + ["fg"] * 2 + ["reb"] * 2 + ["drb"] * 3 + ["pss"] * 2 + ["spd"] * 2 + ["jmp"] * 2
c = Counter()
gaps = []
for r in d[mode]:
    if r["rank"] > 60:
        continue
    for i, v in enumerate(r["sub"][:21]):
        if v >= 75:
            b = r["r"][BASES[i]]
            c[(i, BASES[i])] += 1
            gaps.append(v - b)
print(c.most_common())
print("gap (sub - base) of the 75+ skill subs:", sorted(gaps))
