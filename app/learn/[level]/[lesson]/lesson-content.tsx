import type { ReactNode } from "react";

/*
 * Renders lesson text written with light plain-text conventions as real structure:
 *  - blank line            → new block
 *  - "---"                 → divider
 *  - "TITULO EN MAYÚSCULAS" (optionally "TITULO · detalle") → section heading
 *  - "- item" lines        → bullet list
 *  - "1. paso" lines       → numbered steps
 *  - "Etiqueta: texto"     → paragraph with the label in bold
 * The text itself is never changed; anything that matches no rule stays a paragraph.
 * Some stored lessons contain escaped "\n" sequences, which are treated as line breaks.
 */

type Block =
  | { kind: "heading"; title: string; detail?: string }
  | { kind: "rule" }
  | { kind: "list"; ordered: boolean; items: string[]; lead?: string }
  | { kind: "para"; label?: string; text: string };

const HEADING = /^([A-ZÁÉÍÓÚÜÑ][A-ZÁÉÍÓÚÜÑ0-9 \-–/]{2,60}?)(?:\s*·\s*(.+))?$/;
const LABEL = /^([A-ZÁÉÍÓÚÜÑ][^:.!?]{1,34}):\s+([\s\S]+)$/;
const BULLET = /^[-•]\s+/;
const STEP = /^\d+[.)]\s+/;

function isHeading(line: string) {
  const m = HEADING.exec(line.trim());
  if (!m) return null;
  const letters = m[1].replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g, "");
  if (letters.length < 4 || m[1] !== m[1].toUpperCase()) return null;
  return { title: m[1].trim(), detail: m[2]?.trim() };
}

function parse(source: string): Block[] {
  const text = source.replace(/\r\n/g, "\n").replace(/\\n/g, "\n").trim();
  const blocks: Block[] = [];
  for (const raw of text.split(/\n{2,}/)) {
    let lines = raw.split("\n").map((l) => l.trim()).filter(Boolean);
    if (!lines.length) continue;
    if (lines.length === 1 && /^-{3,}$/.test(lines[0])) { blocks.push({ kind: "rule" }); continue; }
    const head = isHeading(lines[0]);
    if (head) { blocks.push({ kind: "heading", ...head }); lines = lines.slice(1); if (!lines.length) continue; }
    const rest = lines.slice(1);
    const allBullets = lines.every((l) => BULLET.test(l)), allSteps = lines.every((l) => STEP.test(l));
    if (allBullets || allSteps) { blocks.push({ kind: "list", ordered: allSteps, items: lines.map((l) => l.replace(allSteps ? STEP : BULLET, "")) }); continue; }
    if (rest.length && (rest.every((l) => BULLET.test(l)) || rest.every((l) => STEP.test(l)))) {
      const ordered = rest.every((l) => STEP.test(l));
      blocks.push({ kind: "list", ordered, lead: lines[0], items: rest.map((l) => l.replace(ordered ? STEP : BULLET, "")) });
      continue;
    }
    const joined = lines.join("\n");
    const m = LABEL.exec(joined);
    blocks.push(m ? { kind: "para", label: m[1], text: m[2] } : { kind: "para", text: joined });
  }
  return blocks;
}

function renderBlock(b: Block, i: number, first: boolean): ReactNode {
  switch (b.kind) {
    case "rule": return <hr key={i} />;
    case "heading": return null;
    case "list": {
      const List = b.ordered ? "ol" : "ul";
      return <div key={i} className="lesson-list">{b.lead && <p className="lesson-list-lead">{b.lead}</p>}<List>{b.items.map((it, k) => <li key={k}>{it}</li>)}</List></div>;
    }
    case "para":
      return <p key={i} className={first && b.label ? "lesson-lead" : undefined}>{b.label && <strong>{b.label}: </strong>}{b.text}</p>;
  }
}

export default function LessonContent({ content }: { content: string }) {
  const blocks = parse(content || "");
  // Group: everything after a heading (until the next heading or divider) becomes one section card.
  const out: ReactNode[] = [];
  let group: { title: string; detail?: string; children: ReactNode[] } | null = null;
  const flush = () => {
    if (group) out.push(
      <section key={"s" + out.length} className="lesson-section">
        <h3><span>{group.title.charAt(0) + group.title.slice(1).toLowerCase()}</span>{group.detail && <small>{group.detail}</small>}</h3>
        {group.children}
      </section>,
    );
    group = null;
  };
  blocks.forEach((b, i) => {
    if (b.kind === "heading") { flush(); group = { title: b.title, detail: b.detail, children: [] }; return; }
    if (b.kind === "rule") { flush(); out.push(<hr key={"r" + i} />); return; }
    const node = renderBlock(b, i, out.length === 0 && i === 0);
    if (group) group.children.push(node); else out.push(node);
  });
  flush();
  return <div className="lesson-prose">{out}</div>;
}
