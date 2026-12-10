import { useState } from "react";
import { highlight, languages } from "prismjs";
import "prismjs/components/prism-python";
import { Check, Copy } from "lucide-react";

function renderInline(text: string, keyPrefix: string) {
  const pieces = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g).filter(Boolean);
  return pieces.map((piece, index) => {
    const key = `${keyPrefix}-${index}`;
    if (piece.startsWith("`") && piece.endsWith("`")) {
      return <code className="cv-tutor-inline-code" key={key}>{piece.slice(1, -1)}</code>;
    }
    if (piece.startsWith("**") && piece.endsWith("**")) {
      return <strong key={key}>{piece.slice(2, -2)}</strong>;
    }
    return <span key={key}>{piece}</span>;
  });
}

function RichText({ text }: { text: string }) {
  const paragraphs = text.split(/\n\s*\n/).filter((item) => item.trim());
  return <div className="cv-tutor-rich-text">
    {paragraphs.map((paragraph, index) => {
      const lines = paragraph.split("\n");
      if (lines.every((line) => /^\s*[-*•]\s+/.test(line))) {
        return <ul key={`list-${index}`}>
          {lines.map((line, lineIndex) => <li key={`item-${lineIndex}`}>{renderInline(line.replace(/^\s*[-*•]\s+/, ""), `li-${index}-${lineIndex}`)}</li>)}
        </ul>;
      }
      if (lines.every((line) => /^\s*\d+[.)]\s+/.test(line))) {
        return <ol key={`ordered-${index}`}>
          {lines.map((line, lineIndex) => <li key={`item-${lineIndex}`}>{renderInline(line.replace(/^\s*\d+[.)]\s+/, ""), `ol-${index}-${lineIndex}`)}</li>)}
        </ol>;
      }
      const headingMatch = paragraph.match(/^#{1,4}\s+(.+)$/);
      if (headingMatch) {
        return <h4 key={`heading-${index}`}>{renderInline(headingMatch[1], `heading-${index}`)}</h4>;
      }
      return <p key={`paragraph-${index}`}>
        {lines.map((line, lineIndex) => <span key={`line-${lineIndex}`}>
          {lineIndex > 0 && <br />}
          {renderInline(line, `text-${index}-${lineIndex}`)}
        </span>)}
      </p>;
    })}
  </div>;
}

function CodeBlock({ code, language }: { code: string; language: string }) {
  const [copied, setCopied] = useState(false);
  const isPython = language === "python" || language === "py" || language === "";
  const highlighted = isPython && languages.python
    ? highlight(code, languages.python, "python")
    : null;

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return <div className="cv-tutor-code-block">
    <div className="cv-tutor-code-toolbar">
      <span>{language || "python"}</span>
      <button type="button" onClick={() => { void copyCode(); }} aria-label="Copy code">
        {copied ? <Check size={13} /> : <Copy size={13} />}
        {copied ? "Copied" : "Copy code"}
      </button>
    </div>
    <pre><code className={isPython ? "language-python" : undefined}>
      {highlighted !== null ? <span dangerouslySetInnerHTML={{ __html: highlighted }} /> : code}
    </code></pre>
  </div>;
}

export default function TutorMessage({ text }: { text: string }) {
  const blocks: Array<{ type: "text"; value: string } | { type: "code"; value: string; language: string }> = [];
  const pattern = /```([a-zA-Z0-9_+.-]*)\s*\n([\s\S]*?)```/g;
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > cursor) blocks.push({ type: "text", value: text.slice(cursor, match.index) });
    blocks.push({ type: "code", language: match[1].toLowerCase(), value: match[2].replace(/\n$/, "") });
    cursor = pattern.lastIndex;
  }
  if (cursor < text.length) blocks.push({ type: "text", value: text.slice(cursor) });
  if (blocks.length === 0) blocks.push({ type: "text", value: text });

  return <div className="cv-tutor-message-content">
    {blocks.map((block, index) => block.type === "code"
      ? <CodeBlock key={`code-${index}`} code={block.value} language={block.language} />
      : <RichText key={`text-${index}`} text={block.value} />)}
  </div>;
}
