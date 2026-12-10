import React from "react";
import {
  Document,
  Page,
  Text,
  View,
  StyleSheet,
  Image,
} from "@react-pdf/renderer";
import { LOGO_PDF_SRC } from "@/lib/logo";

interface Question {
  id: string;
  type: string;
  question: string;
  options: string[];
  correctAnswer: string;
  explanation?: string;
  imageUrl?: string;
}

interface PrintConfig {
  assessmentName: string;
  schoolName: string;
  position: string;
  department: string;
  classification: string;
  date: string;
  day: string;
  duration: string;
  generatedBy?: string;
  includeAnswers: boolean;
}

const styles = StyleSheet.create({
  page: {
    paddingTop: 40,
    paddingBottom: 60,
    paddingHorizontal: 40,
    fontFamily: "Helvetica",
    backgroundColor: "#ffffff",
    color: "#0f172a",
    fontSize: 10,
    position: "relative",
  },

  // ✅ WATERMARK
  watermark: {
    position: "absolute",
    top: 180,
    left: 120,
    width: 320,
    height: 320,
  },
  contentWrapper: {
    position: "relative",
    zIndex: 10,
  },

  schoolHeader: {
    fontSize: 15,
    fontFamily: "Helvetica-Bold",
    textAlign: "center",
    textTransform: "uppercase",
    letterSpacing: 1.2,
    color: "#1e293b",
    marginBottom: 10,
    borderBottomWidth: 1.5,
    borderBottomColor: "#0f172a",
    borderBottomStyle: "solid",
    paddingBottom: 6,
  },

  topGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "stretch",
    marginBottom: 15,
    borderBottomWidth: 0.5,
    borderBottomColor: "#cbd5e1",
    paddingBottom: 10,
  },

  gridColLeft: {
    width: "30%",
    justifyContent: "space-between",
  },

  gridColCenter: {
    width: "40%",
    textAlign: "center",
    justifyContent: "center",
  },

  gridColRight: {
    width: "30%",
    textAlign: "right",
    justifyContent: "space-between",
  },

  metaBlock: {
    marginBottom: 6,
  },

  metaLabel: {
    fontSize: 7.5,
    fontFamily: "Helvetica-Bold",
    color: "#64748b",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 1,
  },

  metaValue: {
    fontSize: 9.5,
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
  },

  assessmentTitle: {
    fontSize: 12,
    fontFamily: "Helvetica-Bold",
    textTransform: "uppercase",
    color: "#0f172a",
    marginBottom: 3,
    lineHeight: 1.2,
  },

  assessmentSub: {
    fontSize: 8,
    fontFamily: "Helvetica-Bold",
    color: "#475569",
    textTransform: "uppercase",
  },

  instructionBlock: {
    padding: 8,
    backgroundColor: "#f8fafc",
    borderLeftWidth: 2,
    borderLeftColor: "#94a3b8",
    marginBottom: 15,
  },

  instructionText: {
    fontSize: 8,
    color: "#475569",
    fontFamily: "Helvetica-Oblique",
    lineHeight: 1.4,
  },

  questionsList: {
    flexDirection: "column",
  },

  questionBox: {
    marginBottom: 14,
    paddingBottom: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: "#f1f5f9",
  },

  questionHeader: {
    flexDirection: "row",
    marginBottom: 6,
  },

  questionNum: {
    fontSize: 9.5,
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
    marginRight: 4,
  },

  questionText: {
    flex: 1,
    fontSize: 9.5,
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
    lineHeight: 1.4,
  },

  optionsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    marginLeft: 14,
    marginTop: 2,
  },

  optionRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    width: "48%",
    marginBottom: 5,
  },

  optionLetter: {
    width: 14,
    fontSize: 8.5,
    fontFamily: "Helvetica-Bold",
    color: "#6366f1",
  },

  optionText: {
    flex: 1,
    fontSize: 8.5,
    color: "#334155",
    lineHeight: 1.2,
  },

  answerSection: {
    marginTop: 6,
    marginLeft: 14,
    padding: 6,
    backgroundColor: "#ecfdf5",
    borderLeftWidth: 1.5,
    borderLeftColor: "#10b981",
    borderRadius: 2,
  },

  answerText: {
    fontSize: 8.5,
    fontFamily: "Helvetica-Bold",
    color: "#065f46",
  },

  explanationLabel: {
    marginTop: 4,
    fontSize: 7.5,
    fontFamily: "Helvetica-Bold",
    color: "#047857",
    textTransform: "uppercase",
    letterSpacing: 0.3,
  },

  explanationText: {
    marginTop: 2,
    fontSize: 8,
    color: "#065f46",
    fontFamily: "Helvetica-Oblique",
    lineHeight: 1.3,
  },

  signatureBox: {
    marginTop: 20,
    alignItems: "flex-end",
    opacity: 0.45,
  },

  signatureText: {
    fontSize: 8.5,
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },

  pageFooter: {
    position: "absolute",
    bottom: 25,
    left: 40,
    right: 40,
    borderTopWidth: 0.5,
    borderTopColor: "#e2e8f0",
    paddingTop: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 8,
    color: "#94a3b8",
    fontFamily: "Helvetica-Bold",
  },
  diagramImage: {
    maxWidth: 240,
    maxHeight: 160,
    marginTop: 6,
    marginBottom: 6,
    marginLeft: 14,
    objectFit: "contain",
    borderWidth: 0.5,
    borderColor: "#cbd5e1",
  },
});

const decodeBase64Utf8 = (base64: string): string => {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(base64, "base64").toString("utf-8");
  }
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
};

const encodeBase64Utf8 = (str: string): string => {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(str, "utf-8").toString("base64");
  }
  const bytes = new TextEncoder().encode(str);
  let binaryString = "";
  for (let i = 0; i < bytes.length; i++) {
    binaryString += String.fromCharCode(bytes[i]);
  }
  return btoa(binaryString);
};

const sanitizeSvgUrl = (url: string): string => {
  if (!url || !url.startsWith("data:image/svg+xml;base64,")) {
    return url;
  }
  try {
    const base64Data = url.substring("data:image/svg+xml;base64,".length);
    const decoded = decodeBase64Utf8(base64Data);
    
    // Replace any font-family declaration in styles or attributes with Helvetica
    let sanitized = decoded;
    sanitized = sanitized.replace(/font-family\s*:\s*[^'";}]+/gi, 'font-family: Helvetica');
    sanitized = sanitized.replace(/font-family\s*=\s*["'][^"']*["']/gi, 'font-family="Helvetica"');
    
    // Remove font-weight styles and attributes to avoid react-pdf font-resolution crashes
    sanitized = sanitized.replace(/font-weight\s*:\s*[^'";}]+;?/gi, '');
    sanitized = sanitized.replace(/font-weight\s*=\s*["'][^"']*["']/gi, '');

    // Remove font-style styles and attributes to avoid react-pdf font-resolution crashes
    sanitized = sanitized.replace(/font-style\s*:\s*[^'";}]+;?/gi, '');
    sanitized = sanitized.replace(/font-style\s*=\s*["'][^"']*["']/gi, '');
    
    const newBase64 = encodeBase64Utf8(sanitized);
    return `data:image/svg+xml;base64,${newBase64}`;
  } catch (e) {
    console.error("Error sanitizing SVG font family:", e);
    return url;
  }
};

export const QuestionBankPDFDocument = ({
  questions,
  config,
}: {
  questions: Question[];
  config: PrintConfig;
}) => {
  const renderQuestion = (
    q: Question,
    displayIndex: number
  ) => (
    <View key={q.id} style={styles.questionBox} wrap={false}>
      <View style={styles.questionHeader}>
        <Text style={styles.questionNum}>
          {displayIndex}.
        </Text>

        <Text style={styles.questionText}>
          {q.question}
        </Text>
      </View>

      {q.imageUrl && (
        <Image
          src={sanitizeSvgUrl(q.imageUrl)}
          style={styles.diagramImage}
        />
      )}

      {(q.type === "multiple_choice" || q.type === "diagram_mcq") &&
        q.options &&
        q.options.length > 0 && (
          <View style={styles.optionsGrid}>
            {q.options.map((opt, optIdx) => (
              <View
                key={optIdx}
                style={styles.optionRow}
              >
                <Text style={styles.optionLetter}>
                  {String.fromCharCode(65 + optIdx)}.
                </Text>

                <Text style={styles.optionText}>
                  {opt}
                </Text>
              </View>
            ))}
          </View>
        )}

      {q.type === "true_false" && (
        <View style={styles.optionsGrid}>
          {["True", "False"].map((opt, optIdx) => (
            <View
              key={optIdx}
              style={styles.optionRow}
            >
              <Text style={styles.optionLetter}>
                {String.fromCharCode(65 + optIdx)}.
              </Text>

              <Text style={styles.optionText}>
                {opt}
              </Text>
            </View>
          ))}
        </View>
      )}

      {config.includeAnswers && (
        <View style={styles.answerSection}>
          <Text style={styles.answerText}>
            ✔ Correct Answer: {q.correctAnswer}
          </Text>

          {q.explanation && (
            <View>
              <Text style={styles.explanationLabel}>
                Explanation
              </Text>

              <Text style={styles.explanationText}>
                {q.explanation}
              </Text>
            </View>
          )}
        </View>
      )}
    </View>
  );

  return (
    <Document>
      <Page size="A4" style={styles.page} wrap>

        <Image
          src={LOGO_PDF_SRC}
          fixed
          style={{
            position: "absolute",
            top: 250,
            left: 127,
            width: 340,
            height: 340,
            opacity: 0.1,
          }}
        />
        {/* CONTENT */}
        <View style={styles.contentWrapper}>
          {config.schoolName && (
            <Text style={styles.schoolHeader}>
              {config.schoolName}
            </Text>
          )}

          <View style={styles.topGrid}>
            {/* LEFT */}
            <View style={styles.gridColLeft}>
              <View style={styles.metaBlock}>
                <Text style={styles.metaLabel}>
                  Date
                </Text>

                <Text style={styles.metaValue}>
                  {config.date}
                </Text>
              </View>

              <View style={styles.metaBlock}>
                <Text style={styles.metaLabel}>
                  Day
                </Text>

                <Text style={styles.metaValue}>
                  {config.day}
                </Text>
              </View>
            </View>

            {/* CENTER */}
            <View style={styles.gridColCenter}>
              <Text style={styles.assessmentTitle}>
                {config.assessmentName}
              </Text>

              <Text style={styles.assessmentSub}>
                Position: {config.position}
                {config.department ? ` • ${config.department}` : ""}
              </Text>
            </View>

            {/* RIGHT */}
            <View style={styles.gridColRight}>
              <View style={styles.metaBlock}>
                <Text style={styles.metaLabel}>
                  Classification
                </Text>

                <Text style={styles.metaValue}>
                  {config.classification}
                </Text>
              </View>

              <View style={styles.metaBlock}>
                <Text style={styles.metaLabel}>
                  Duration
                </Text>

                <Text style={styles.metaValue}>
                  {config.duration}
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.instructionBlock}>
            <Text style={styles.instructionText}>
              Instructions: Read all questions
              carefully. Choose the most
              appropriate option or write your
              answers neatly in the spaces
              provided.
            </Text>
          </View>

          <View style={styles.questionsList}>
            {questions.map((q, idx) =>
              renderQuestion(q, idx + 1)
            )}
          </View>

          {config.generatedBy &&
            config.generatedBy.trim() !== "" && (
              <View style={styles.signatureBox}>
                <Text style={styles.signatureText}>
                  Generated By:{" "}
                  {config.generatedBy.trim()}
                </Text>
              </View>
            )}
        </View>

        {/* FOOTER */}
        <View style={styles.pageFooter} fixed>
          <Text>
            Achariya Recruitment Portal
          </Text>

          <Text
            render={({ pageNumber, totalPages }) =>
              `Page ${pageNumber} of ${totalPages}`
            }
          />
        </View>
      </Page>
    </Document>
  );
};

export default QuestionBankPDFDocument;