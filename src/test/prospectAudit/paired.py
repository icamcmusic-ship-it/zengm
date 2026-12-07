# Paired before/after check of prospectAudit runs (same seed): the classes that exist at league creation (season indexes 0-2) are the
# same players in both runs, so their ovr/pot changes are the knee's alone. Usage: python3 paired.py before.json after.json
import json, sys, statistics as st

a = json.load(open(sys.argv[1]))
b = json.load(open(sys.argv[2]))
SK = ["ins", "dnk", "ft", "fg", "tp", "oiq", "diq", "drb", "pss", "reb"]
for si in range(3):
    A = {p["pid"]: p for p in a["seasons"][si]["prospects"]}
    B = {p["pid"]: p for p in b["seasons"][si]["prospects"]}
    com = [k for k in A if k in B]
    ch = [k for k in com if A[k]["r"] != B[k]["r"]]
    def m(keys, f):
        return round(st.mean([f(k) for k in keys]), 2) if keys else None
    print(si, "n", len(com), "changed", len(ch),
          "d_ovr all", m(com, lambda k: B[k]["ovr"] - A[k]["ovr"]), "d_pot all", m(com, lambda k: B[k]["pot"] - A[k]["pot"]),
          "| changed: d_ovr", m(ch, lambda k: B[k]["ovr"] - A[k]["ovr"]), "d_pot", m(ch, lambda k: B[k]["pot"] - A[k]["pot"]),
          "d_value", m(ch, lambda k: B[k]["value"] - A[k]["value"]),
          "d_sumSK", m(ch, lambda k: sum(B[k]["r"][x] - A[k]["r"][x] for x in SK)),
          "d_spd", m(ch, lambda k: B[k]["r"]["spd"] - A[k]["r"]["spd"]),
          "hgt same", all(A[k]["r"]["hgt"] == B[k]["r"]["hgt"] for k in com))
