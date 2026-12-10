"use client";
/**
 * A4 question paper for every kind of assessment. Loaded only when someone
 * exports (see src/lib/paper/pdf.ts), because the PDF library is large.
 */
import { Document, Font, Image, Page, pdf, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { Paper, Part, Question, Section, Stimulus } from "@/lib/paper/schema";
import type { PdfOptions, Pictures } from "@/lib/paper/pdf";
import { isGapPart, paperMarks, partMarks, sectionMarks, shuffled } from "@/lib/paper/utils";

// Noto covers Tamil, Hindi and maths signs; the fonts built into PDF do not.
const font = (name: string) => `/fonts/${name}.ttf`;
Font.register({
  family: "Sans",
  fonts: [{ src: font("NotoSans-Regular") }, { src: font("NotoSans-SemiBold"), fontWeight: 600 }, { src: font("NotoSans-Italic"), fontStyle: "italic" }],
});
for (const [family, file] of [["Tamil", "NotoSansTamil-Regular"], ["Hindi", "NotoSansDevanagari-Regular"], ["Maths", "NotoSansMath-Regular"]])
  Font.register({ family, fonts: [{ src: font(file) }, { src: font(file), fontWeight: 600 }, { src: font(file), fontStyle: "italic" }] });
Font.registerHyphenationCallback((word) => [word]);

const INK = "#172125";
const SOFT = "#5f6e73";
const BRAND = "#153a45";
const LINE = "#dfe5e6";
const GREEN = "#047857";

const st = StyleSheet.create({
  page: { fontFamily: ["Sans", "Tamil", "Hindi", "Maths"], fontSize: 10, color: INK, paddingTop: 36, paddingHorizontal: 42, paddingBottom: 54 },
  head: { alignItems: "center", textAlign: "center", borderBottomWidth: 1.5, borderBottomColor: BRAND, paddingBottom: 10 },
  org: { fontSize: 15, lineHeight: 1.45, fontWeight: 600, color: BRAND },
  title: { fontSize: 12, lineHeight: 1.45, fontWeight: 600, marginTop: 3 },
  small: { fontSize: 8.5, color: SOFT },
  facts: { flexDirection: "row", justifyContent: "space-between", borderBottomWidth: 0.75, borderBottomColor: LINE, paddingVertical: 6, marginBottom: 8 },
  names: { flexDirection: "row", gap: 18, marginBottom: 12 },
  blank: { flexGrow: 1, borderBottomWidth: 0.75, borderBottomColor: SOFT, height: 12 },
  box: { backgroundColor: "#f6f8f8", borderWidth: 0.75, borderColor: LINE, borderRadius: 3, padding: 10, marginBottom: 10 },
  section: { flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderBottomColor: BRAND, paddingBottom: 4, marginTop: 12, marginBottom: 8 },
  code: { width: 20, height: 20, backgroundColor: BRAND, borderRadius: 3, marginRight: 8, alignItems: "center", justifyContent: "center" },
  sectionTitle: { fontSize: 13, lineHeight: 1.3, fontWeight: 600, color: BRAND, flexGrow: 1 },
  part: { fontSize: 10, fontWeight: 600, color: "#1f5665", marginTop: 6 },
  italic: { fontStyle: "italic", color: SOFT, marginBottom: 6 },
  q: { flexDirection: "row", marginBottom: 10 },
  no: { width: 32, fontWeight: 600, color: BRAND },
  option: { flexDirection: "row", marginTop: 3 },
  key: { marginTop: 4, borderLeftWidth: 2, borderLeftColor: "#10b981", paddingLeft: 6, fontSize: 9, color: GREEN },
  rule: { borderBottomWidth: 0.5, borderBottomColor: "#b3bfc2", height: 20 },
  // Not on the page itself: an inherited line height makes react-pdf drop the page numbers.
  body: { fontSize: 10, lineHeight: 1.45 },
  foot: { position: "absolute", bottom: 24, left: 42, right: 42, flexDirection: "row", justifyContent: "space-between", fontSize: 8, color: SOFT },
});

const marksText = (n: number) => `${n} mark${n === 1 ? "" : "s"}`;

export function renderPaper(paper: Paper, options: PdfOptions, pictures: Pictures) {
  return pdf(<PaperPdf paper={paper} options={options} pictures={pictures} />).toBlob();
}

function PaperPdf({ paper, options, pictures }: { paper: Paper; options: PdfOptions; pictures: Pictures }) {
  const h = paper.header || {};
  const heading = options.campus || h.organisation;
  const Pic = ({ url, w, h: maxH }: { url?: string; w: number; h: number }) => {
    const p = url ? pictures.get(url) : null;
    if (!p) return <Text style={st.small}>[Picture not available]</Text>;
    const width = Math.min(w, maxH * p.ratio);
    // eslint-disable-next-line jsx-a11y/alt-text
    return <Image src={p.src} style={{ width, height: width / p.ratio }} />;
  };
  const shared = { showKey: options.includeAnswers, Pic };

  return (
    <Document title={paper.title} creator="Achariya exam portal">
      <Page size="A4" style={st.page}>
        <View style={st.foot} fixed>
          <Text>{options.generatedBy ? `Prepared by ${options.generatedBy}` : paper.title}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
        <View style={st.body}>
        <View style={st.head}>
          {!!heading && <Text style={st.org}>{heading}</Text>}
          {!!h.programme && <Text>{h.programme}</Text>}
          <Text style={st.title}>{paper.title}</Text>
          {!!h.subtitle && <Text style={{ fontStyle: "italic" }}>{h.subtitle}</Text>}
          {!!(options.detail || h.academicYear) && <Text style={st.small}>{[options.detail, h.academicYear].filter(Boolean).join("  ·  ")}</Text>}
        </View>
        <View style={st.facts}>
          <Text>Time: {paper.durationMin} minutes</Text>
          {options.includeAnswers && <Text style={{ fontWeight: 600, color: GREEN }}>Answer key</Text>}
          <Text>Total marks: {paperMarks(paper)}</Text>
        </View>
        {!options.includeAnswers && (
          <View style={st.names}>
            {["Name", "ID number", "Date"].map((t, i) => (
              <View key={t} style={{ flexDirection: "row", gap: 4, flexGrow: i ? 1 : 2, flexBasis: 0 }}>
                <Text>{t}</Text>
                <View style={st.blank} />
              </View>
            ))}
          </View>
        )}
        {paper.instructions.length > 0 && (
          <View style={st.box}>
            <Text style={{ fontWeight: 600, color: BRAND, marginBottom: 2 }}>Instructions</Text>
            {paper.instructions.map((t, i) => (
              <Text key={i}>
                {i + 1}. {t}
              </Text>
            ))}
          </View>
        )}
        {paper.sections.map((s) => (
          <SectionPdf key={s.id} section={s} {...shared} />
        ))}
        <Text style={{ textAlign: "center", marginTop: 12, color: SOFT }}>End of paper</Text>
        </View>
      </Page>
    </Document>
  );
}

type Shared = { showKey: boolean; Pic: (p: { url?: string; w: number; h: number }) => React.ReactNode };

function SectionPdf({ section: s, ...shared }: { section: Section } & Shared) {
  const head = (
    <>
      {!!s.code && (
        <View style={st.section} wrap={false} minPresenceAhead={80}>
          <View style={st.code}>
            <Text style={{ color: "#fff", fontWeight: 600, lineHeight: 1 }}>{s.code}</Text>
          </View>
          <Text style={st.sectionTitle}>{s.title}</Text>
          <Text style={st.small}>
            {marksText(sectionMarks(s))}
            {s.durationMin ? ` · ${s.durationMin} minutes` : ""}
          </Text>
        </View>
      )}
      {!!s.instructions && <Text style={st.italic}>{s.instructions}</Text>}
    </>
  );
  return (
    <View>
      {!s.parts.length && head}
      {s.parts.map((p, i) => (
        <PartPdf key={p.id} part={p} head={i ? null : head} {...shared} />
      ))}
    </View>
  );
}

function PartPdf({ part, head, ...shared }: { part: Part; head?: React.ReactNode } & Shared) {
  const inPlace = isGapPart(part);
  const [first, ...rest] = part.questions;
  // Keeps the headings on the same page as the first question under them.
  const together = !inPlace && !part.stimulus && first && !isTall(first);
  const titles = (
    <>
      {head}
      {!!part.title && (
        <Text style={st.part} minPresenceAhead={60}>
          {part.title}
          {part.choose ? ` · answer ${part.choose.pick} of ${part.questions.length}` : ""} · {marksText(partMarks(part))}
        </Text>
      )}
      {!!part.instructions && <Text style={st.italic}>{part.instructions}</Text>}
    </>
  );
  return (
    <View style={{ marginBottom: 6 }}>
      {together ? (
        <View wrap={false}>
          {titles}
          <QuestionPdf q={first} {...shared} />
        </View>
      ) : (
        titles
      )}
      {part.stimulus && <StimulusPdf s={part.stimulus} gaps={inPlace ? part.questions : undefined} {...shared} />}
      {inPlace ? <GapList questions={part.questions} showKey={shared.showKey} /> : (together ? rest : part.questions).map((q) => <QuestionPdf key={q.id} q={q} {...shared} />)}
    </View>
  );
}

/** Words to choose from (or the answers) under a passage whose gaps are numbered in the text. */
function GapList({ questions, showKey }: { questions: Question[]; showKey: boolean }) {
  // Typed gaps are answered on the line in the passage itself.
  const listed = showKey ? questions : questions.filter((q) => q.options?.length);
  return (
    <View style={{ marginBottom: 8 }}>
      {listed.map((q) => {
        const key = q.type === "gap_fill_choice" ? q.options?.find((o) => o.id === q.answer)?.text : [q.answer, ...(q.acceptedAnswers || [])].filter(Boolean).join(" / ");
        return (
          <View key={q.id} style={{ flexDirection: "row", marginBottom: 2 }} wrap={false}>
            <Text style={st.no}>({q.gapRef})</Text>
            <Text style={{ flex: 1 }}>
              {(q.options || []).map((o) => `(${o.id}) ${o.text}`).join("     ")}
              {showKey && <Text style={{ color: GREEN }}>{q.options?.length ? "     " : ""}Answer: {key || "not set"}</Text>}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

function StimulusPdf({ s, gaps, showKey, Pic }: { s: Stimulus; gaps?: Question[] } & Shared) {
  const text = (s.text || "").replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_, n) => (gaps ? `(${n}) ______________` : `(${n}) __________`));
  const short = text.split("\n").filter((l) => l.trim());
  const isPoem = s.kind === "poem" || (s.kind === "audio" && short.length >= 4 && text.length / short.length < 70);
  const images = s.images || [];
  return (
    <View style={{ marginTop: 4 }}>
      {!!s.label && (
        <Text style={{ fontWeight: 600, fontSize: 9, color: BRAND, marginBottom: 3 }}>
          {s.label}
          {s.caption ? ` · ${s.caption}` : ""}
        </Text>
      )}
      {s.kind === "audio" && <Text style={st.italic}>Listen to the recording. It is played {s.maxPlays || 2} time{(s.maxPlays || 2) === 1 ? "" : "s"}.</Text>}
      {images.length > 0 && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 8 }}>
          {images.map((i, k) => (
            <View key={k} wrap={false}>
              <Pic url={i.url} w={images.length > 1 ? 245 : 400} h={images.length > 1 ? 180 : 260} />
              {!!i.caption && <Text style={st.small}>{i.caption}</Text>}
            </View>
          ))}
        </View>
      )}
      {!!text.trim() && (
        <View style={st.box}>
          {!!s.title && <Text style={{ textAlign: "center", fontSize: 12, lineHeight: 1.45, fontWeight: 600, color: BRAND, marginBottom: 2 }}>{s.title}</Text>}
          {!!s.source && <Text style={{ textAlign: "center", fontStyle: "italic", fontSize: 8.5, color: SOFT, marginBottom: 4 }}>{s.source}</Text>}
          {text.split(/\n\s*\n/).map((para, i) => (
            <Text key={i} style={{ marginTop: i ? 6 : 0 }}>
              {s.numberedParagraphs ? `${i + 1}  ` : ""}
              {isPoem ? para : para.replace(/\n/g, " ")}
            </Text>
          ))}
        </View>
      )}
      {showKey && !!s.transcript && (
        <View style={st.box}>
          <Text style={{ fontWeight: 600 }}>Transcript</Text>
          <Text>{s.transcript}</Text>
        </View>
      )}
    </View>
  );
}

/** Questions that may not fit on what is left of a page, so they are allowed to run over. */
function isTall(q: Question) {
  const options = q.options || [];
  const words = [q.prompt, q.explanation, q.answer, ...options.map((o) => o.text), ...(q.bulletPoints || [])].join(" ");
  return words.length > 1800 || (options.length > 4 && options.some((o) => o.imageUrl));
}

function QuestionPdf({ q, showKey, Pic }: { q: Question } & Shared) {
  const prompt = q.prompt || (q.gapRef ? `Choose the word for gap (${q.gapRef}).` : "");
  return (
    <View style={st.q} wrap={isTall(q)}>
      <Text style={st.no}>{q.displayNo}</Text>
      <View style={{ flex: 1 }}>
        <Text>
          {prompt}
          <Text style={st.small}>  [{marksText(q.marks)}]</Text>
        </Text>
        {q.bulletPoints?.filter(Boolean).map((b, i) => <Text key={i}>•  {b}</Text>)}
        {!!q.imageUrl && (
          <View style={{ marginTop: 4 }}>
            <Pic url={q.imageUrl} w={320} h={200} />
          </View>
        )}
        <AnswerArea q={q} showKey={showKey} Pic={Pic} />
        {showKey && <KeyPdf q={q} />}
      </View>
    </View>
  );
}

function AnswerArea({ q, showKey, Pic }: { q: Question } & Shared) {
  const options = q.options || [];
  const right = new Set(showKey ? q.answer.split(",").map((s) => s.trim()) : []);
  const mark = (on: boolean) => (on ? { color: GREEN, fontWeight: 600 as const } : {});
  switch (q.type) {
    case "mcq_single":
    case "gap_fill_choice":
    case "multi_select":
    case "mcq_image":
      if (options.some((o) => o.imageUrl))
        return (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 5 }}>
            {options.map((o) => (
              <View key={o.id} style={{ width: 145 }} wrap={false}>
                {!!o.imageUrl && <Pic url={o.imageUrl} w={145} h={105} />}
                <Text style={mark(right.has(o.id))}>
                  ({o.id}) {o.text}
                </Text>
              </View>
            ))}
          </View>
        );
      return (
        <View>
          {q.type === "multi_select" && <Text style={st.small}>Choose all that apply.</Text>}
          {options.map((o) => (
            <View key={o.id} style={st.option}>
              <Text style={[{ width: 22 }, mark(right.has(o.id))]}>({o.id})</Text>
              <Text style={[{ flex: 1 }, mark(right.has(o.id))]}>{o.text}</Text>
            </View>
          ))}
        </View>
      );
    case "true_false":
      return (
        <View style={{ flexDirection: "row", gap: 24, marginTop: 3 }}>
          {["True", "False"].map((v, i) => (
            <Text key={v} style={mark(showKey && q.answer === v)}>
              ({"ab"[i]}) {v}
            </Text>
          ))}
        </View>
      );
    case "matching":
      return (
        <View style={{ flexDirection: "row", gap: 16, marginTop: 4 }}>
          <View style={{ flex: 1 }}>
            {(q.matchLeft || []).map((l) => (
              <Text key={l.id}>
                {l.id}. {l.text}  ______
              </Text>
            ))}
          </View>
          <View style={{ flex: 1 }}>
            {options.map((o) => (
              <Text key={o.id}>
                ({o.id}) {o.text}
              </Text>
            ))}
          </View>
        </View>
      );
    case "ordering":
      return (
        <View style={{ marginTop: 3 }}>
          {/* stored in the correct order, so mixed up for the question paper */}
          {shuffled(q.orderItems || [], q.id).map((o) => (
            <Text key={o.id}>____  {o.text}</Text>
          ))}
        </View>
      );
    case "speaking":
      return <Text style={[st.italic, { marginTop: 3 }]}>Spoken answer, {q.durationSec?.max ?? 90} seconds at most.</Text>;
    default: {
      if (showKey) return null;
      const { min, max } = q.wordLimit || {};
      const lines = q.type === "long_writing" ? 12 : q.type === "short_answer" ? Math.min(6, Math.max(2, Math.ceil(q.marks * 1.5))) : 1;
      return (
        <View>
          {(min || max) && <Text style={st.small}>Write {[min, max].filter(Boolean).join(" to ")} words.</Text>}
          {Array.from({ length: lines }, (_, i) => (
            <View key={i} style={st.rule} />
          ))}
        </View>
      );
    }
  }
}

function KeyPdf({ q }: { q: Question }) {
  const options = q.options || [];
  const listed = ["mcq_single", "gap_fill_choice", "multi_select", "mcq_image"].includes(q.type);
  const answer = listed
    ? q.answer
        .split(",")
        .map((id) => options.find((o) => o.id === id.trim()))
        .map((o) => (o ? `(${o.id}) ${o.text}`.trim() : q.answer))
        .join(", ")
    : q.type === "ordering"
      ? (q.orderItems || []).map((o, i) => `${i + 1}. ${o.text}`).join("   ")
      : q.type === "matching"
        ? q.answer.split(",").join(",  ")
        : [q.answer, ...(q.acceptedAnswers || [])].filter(Boolean).join(" / ");
  return (
    <View style={st.key}>
      <Text>Answer: {answer || "marked by the examiner"}</Text>
      {!!q.rubric?.length && <Text>Marking: {q.rubric.map((r) => `${r.criterion} (${r.marks})`).join(" · ")}</Text>}
      {!!q.explanation && <Text style={{ color: SOFT }}>{q.explanation}</Text>}
    </View>
  );
}
