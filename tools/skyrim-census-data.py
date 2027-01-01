"""Builds the Skyrim Census data for the page and for its chat agent, from the original spreadsheet.

    python tools/skyrim-census-data.py "<folder holding Skyrim Population.xlsx and MapPoints.csv>"

Writes visuals/skyrim_census/census-data.js here, and src/generated/census.ts in the
consult-ant-chat repo if it sits beside this one. Standard library only.
"""
import collections, csv, json, re, sys, zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
UESP = "https://en.uesp.net/wiki/Skyrim:"

SKILLS = ["Archery", "Block", "Heavy Armor", "One-Handed", "Smithing", "Two-Handed",
          "Alteration", "Conjuration", "Destruction", "Enchanting", "Illusion", "Restoration",
          "Alchemy", "Light Armor", "Lockpicking", "Pickpocket", "Sneak", "Speech"]
# The same merges as the Tableau workbook's groups.
SKILL_ALIASES = {"one-handed melee": "One-Handed", "skyrim:one-handed": "One-Handed",
                 "two-handed melee": "Two-Handed", "heavy armour": "Heavy Armor"}
SKILL_BY_KEY = {s.lower(): s for s in SKILLS} | SKILL_ALIASES
# Order matters: the position of each flag is its bit in the row's flags number.
FLAGS = ["Child", "Vampire", "Follower", "Can marry", "Essential", "Protected", "Trader"]


def read_sheet(path, sheet):
    book = zipfile.ZipFile(path)
    strings = ["".join(t.text or "" for t in s.iter(NS + "t"))
               for s in ET.fromstring(book.read("xl/sharedStrings.xml"))]
    rows = []
    for row in ET.fromstring(book.read(sheet)).iter(NS + "row"):
        cells = {}
        for c in row.iter(NS + "c"):
            v = c.findtext(NS + "v")
            if c.get("t") == "s" and v is not None:
                v = strings[int(v)]
            cells[re.match("[A-Z]+", c.get("r"))[0]] = re.sub(r"\s+", " ", (v or "").replace("\xa0", " ")).strip()
        rows.append(cells)
    head = rows[0]
    return [{head[k]: v for k, v in r.items() if k in head} for r in rows[1:]]


def base_id(raw):
    """Excel read some hexadecimal IDs as numbers: it dropped leading zeros, and took 135E6 to be 135,000,000.
    IDs with more than one part, or a note instead of an ID, are kept as they are."""
    raw = re.sub(r"(\[\d+\]|\u00c2)$", "", raw)  # footnote marks copied from the web page
    if re.fullmatch(r"\d+(\.\d+)?E\+\d+", raw) or (raw.isdigit() and 8 < len(raw) < 16):
        digits, power = f"{float(raw):.6e}".split("e")
        digits = digits.replace(".", "").rstrip("0")
        # 1.9E+19 was 19E18: all 8-character IDs start 000, so there are at most 3 digits before the E.
        digits = digits.ljust(2, "0")
        return f"{digits}E{int(power) - len(digits) + 1}".zfill(8)
    return raw.zfill(8) if raw.isdigit() else raw


def number(raw):
    if raw in ("", "None"):
        return None
    value = float(raw)
    return int(value) if value.is_integer() else round(value, 1)


def yes(raw):
    return bool(raw) and raw.lower() not in ("no", "none")


def main(folder):
    people = read_sheet(folder / "Skyrim Population.xlsx", "xl/worksheets/sheet2.xml")
    lists = {"race": [], "gender": ["Male", "Female", "Randomised", "Unknown"], "location": [""],
             "class": ["Unknown"], "aggression": ["Unaggressive", "Aggressive", "Very Aggressive", "Frenzied", "Unknown"],
             "place": [""], "added": ["Skyrim"], "morality": ["Unknown"]}

    def index(name, value):
        if value not in lists[name]:
            lists[name].append(value)
        return lists[name].index(value)

    # Races and locations in order of size, so the lists read well without sorting.
    for name, column in (("race", "Race"), ("location", "Location")):
        for value, _ in collections.Counter(p.get(column, "") for p in people).most_common():
            index(name, value)

    unknown_skills, rows = set(), []
    for p in people:
        get = lambda k: "" if p.get(k) in (None, "None") else p[k]
        skills = 0
        for s in filter(None, (s.strip() for s in get("Primary Skills").split(","))):
            if s.lower() in SKILL_BY_KEY:
                skills |= 1 << SKILLS.index(SKILL_BY_KEY[s.lower()])
            else:
                unknown_skills.add(s)
        flags = ["Child" in get("Race Details"), get("Vampire") == "Vampire" or "Vampire" in get("Race Details"),
                 yes(get("Follower")), yes(get("Marry")), yes(get("Essential")), yes(get("Protected")),
                 bool(get("Buys") or get("Sells"))]
        place = get("House") or get("Store") or get("Location Details")
        aggression = get("Aggression").replace("Unagressive", "Unaggressive") or "Unknown"
        assert get("url").startswith(UESP), get("url")
        rows.append([p["Name"], base_id(p["BaseID"]), get("url")[len(UESP):],
                     index("race", p["Race"]), index("gender", p["Gender"]), index("location", get("Location")),
                     index("class", "Warrior" if get("Class") == "warrior" else get("Class") or "Unknown"), index("aggression", aggression), skills,
                     *(number(get(f"{s}_player_level_10")) for s in ("Level", "Health", "Magicka", "Stamina")),
                     index("place", place), index("added", get("Added by") or "Skyrim"),
                     index("morality", get("Morality").replace("No crime", "No Crime") or "Unknown"),
                     sum(1 << i for i, f in enumerate(flags) if f)])
    rows.sort(key=lambda r: (r[0].lower(), r[1]))

    with open(folder / "MapPoints.csv", encoding="utf-8-sig") as f:
        points = {r["Location"]: [int(r["X"]), int(r["Y"]), r["Type"]] for r in csv.DictReader(f)}

    # The totals the original dashboard shows. If one is off, the spreadsheet or the cleaning has changed.
    in_loc = lambda name: sum(r[5] == lists["location"].index(name) for r in rows)
    with_skill = lambda name: sum(r[8] >> SKILLS.index(name) & 1 for r in rows)
    checks = {
        "people": (len(rows), 2629), "with a location": (len(rows) - in_loc(""), 717), "Whiterun": (in_loc("Whiterun"), 97),
        "Nord": (sum(r[3] == lists["race"].index("Nord") for r in rows), 872),
        "with skills": (sum(r[8] > 0 for r in rows), 2175), "One-Handed": (with_skill("One-Handed"), 813),
        "Lockpicking": (with_skill("Lockpicking"), 19), "unique IDs": (len({r[1] for r in rows}), 2629),
        "IDs still damaged": (sum(bool(re.fullmatch(r".{0,7}|\d{9,15}|.*E\+.*", r[1])) for r in rows), 0), "unrecognised skills": (len(unknown_skills), 0),
        "map points in the list": (sum(k in lists["location"] for k in points), len(points)),
    }
    wrong = {k: v for k, v in checks.items() if v[0] != v[1]}
    if wrong:
        sys.exit(f"Totals don't match (found, expected): {wrong} {sorted(unknown_skills)}")

    data = {"lists": lists, "skills": SKILLS, "flags": FLAGS, "points": points, "uesp": UESP,
            "fields": ["name", "id", "url", "race", "gender", "location", "class", "aggression", "skills", "level",
                       "health", "magicka", "stamina", "place", "added", "morality", "flags"]}
    dump = lambda x: json.dumps(x, ensure_ascii=False, separators=(",", ":"))
    body = "{" + ",\n".join(f'"{k}":{dump(v)}' for k, v in data.items()) + ',\n"rows":[\n' + ",\n".join(map(dump, rows)) + "\n]}"
    note = "// Generated by tools/skyrim-census-data.py in the consult-ant repo. Do not edit: change the script and rerun it.\n"
    targets = [(ROOT / "visuals/skyrim_census/census-data.js", f"{note}window.CENSUS_DATA = {body};\n")]
    chat = ROOT.parent / "consult-ant-chat" / "src" / "generated"
    if chat.is_dir():
        # Typed as any: src/census.ts gives the rows their types.
        targets.append((chat / "census.ts", f"{note}export const CENSUS_DATA: any = {body};\n"))
    for path, text in targets:
        path.write_text(text, encoding="utf-8", newline="\n")
        print(f"Wrote {path} ({len(text.encode()) / 1024:.0f} KB)")
    print("All totals match:", ", ".join(f"{k} {v[0]}" for k, v in checks.items()))


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(Path(sys.argv[1]))
