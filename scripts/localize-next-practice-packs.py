#!/usr/bin/env python3
"""Builds EN/PT/FR versions of the seven new practice packs (beta, owner-approved, no native review).

Values, formulas' results, IDs and minimum words come from author-next-practice-packs.py so every
locale keeps the same practice IDs and reference figures; only the text is taken from
scripts/next-practice-packs-i18n/<lang>.json. Run: python3 scripts/localize-next-practice-packs.py
"""
import importlib.util, json, pathlib, sys

HERE = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("author", HERE / "author-next-practice-packs.py")
author = importlib.util.module_from_spec(spec); spec.loader.exec_module(author)
OUT = author.OUT / "i18n"
MIN_WORDS = [200, 200, 280, 300, 320]
TYPES = ["evidence-audit", "quantitative-reasoning", "decision-simulation", "professional-deliverable", "adversarial-defense"]

def fmt(template, **kw):
  return template.format(**kw)

def build(key, es, tr, T, lang):
  slug = key.replace("-", "_")
  if len(tr["levels"]) != len(es["levels"]): raise SystemExit(f"{lang}/{key}: level count mismatch")
  rubric = [{"name": n, "weight": 20} for n in T["rubric"]]
  levels = []
  for i, (es_level, tr_level) in enumerate(zip(es["levels"], tr["levels"]), 1):
    ltitle, facts, conflict, shock, tr_units = tr_level
    es_units = es_level[4]
    if len(tr_units) != len(es_units): raise SystemExit(f"{lang}/{key}/{i}: unit count mismatch")
    lid = f"{slug}-p{i}"
    built = []
    for j, (es_unit, tr_unit) in enumerate(zip(es_units, tr_units), 1):
      values, fn = es_unit[3], es_unit[5]
      ut, principle, failure, formula, unit, limit, deliverable = tr_unit
      uid = f"{lid}-u{j}"
      expected = fn(values)
      vals = json.dumps(values, ensure_ascii=False)
      kw = dict(ut=ut, ltitle=ltitle, principle=principle, i=i, j=j, facts=facts, conflict=conflict, shock=shock,
                vals=vals, formula=formula, expected=expected, unit=unit, limit=limit, deliverable=deliverable,
                failure=failure, nonnegotiable=tr["nonnegotiable"])
      objective = fmt(T["objective"], **kw); kw["objective"] = objective
      practices = []
      for n, (ptype, pt) in enumerate(zip(TYPES, T["practices"]), 1):
        practices.append({"id": f"{uid}-e{n}", "type": ptype, "title": pt["title"], "task": fmt(pt["task"], **kw),
          "required": pt["required"], "minWords": MIN_WORDS[n-1], "mode": pt["mode"],
          "requiresHumanReview": True, "allowCompletionByAcknowledgement": False})
      built.append({"id": uid, "title": ut, "objective": objective,
        "reading": {k: fmt(T[k], **kw) for k in ("principle", "workedCase", "quantitativeReasoning", "procedure", "misconception")}
          | {"prerequisites": [fmt(T["prereqUnit"], **kw), fmt(T["prereqObjective"], **kw), T["prereqPrevious"] if i > 1 else T["prereqFirst"]]},
        "practiceDataset": {"values": values, "formula": formula, "expected": expected, "unit": unit, "limitations": limit, "independentSyntheticDataset": True},
        "practices": practices,
        "instructor": {"expectedValue": expected, "unit": unit, "limitations": limit, "commonFailure": failure, "rubric": rubric,
          "criticalErrors": [tr["nonnegotiable"], *T["criticalErrors"]], "humanReview": True},
        "publication": {"enabled": False, "passingScore100": 80, "eachDimensionMin4Scale": 3, "criticalErrorsAllowed": 0}})
    levels.append({"id": lid, "number": i, "title": ltitle, "difficulty": T["difficulty"][i-1], "caseFacts": facts, "caseConflict": conflict, "scenarioShock": shock,
      "continuity": {"carry": fmt(T["carry"], i=i, next=i+1), "mustShowVersionHistory": True},
      "assessment": {"tasks": 8, "passing": [80, 84, 84, 88, 90][i-1], "manualApproval": True, "capstone": i == 5}, "units": built})
  return {"key": slug, "title": tr["title"], "kind": "curriculum", "status": "draft", "language": lang,
    "localeStates": {"es": "es", lang: "beta-owner-approved-no-native-review"},
    "edition": "2026-10-24 practical v1", "sourceFile": f"../../{key}.json", "audience": tr["audience"],
    "nonnegotiable": tr["nonnegotiable"], "reviewerOnly": True,
    "unitsCount": sum(len(l["units"]) for l in levels), "practicesCount": sum(len(u["practices"]) for l in levels for u in l["units"]),
    "gradingPolicy": {"minScore100": 80, "eachDimensionAtLeast4Scale": 3, "criticalErrorsAllowed": 0, "manualApproval": True, "submissionAloneNeverUnlocks": True},
    "publicationGate": {"enabled": False, "requiresBackendAssessment": True, "requiresEditorialAndPrivacyReview": True},
    "levels": levels}

if __name__ == "__main__":
  langs = sys.argv[1:] or ["en", "pt", "fr"]
  for lang in langs:
    source = json.loads((HERE / "next-practice-packs-i18n" / f"{lang}.json").read_text())
    (OUT / lang).mkdir(parents=True, exist_ok=True)
    for key, es in author.COURSES.items():
      pack = build(key, es, source["courses"][key], source["templates"], lang)
      (OUT / lang / f"{key}.json").write_text(json.dumps(pack, ensure_ascii=False, indent=2) + "\n")
    print(lang, "ok")
