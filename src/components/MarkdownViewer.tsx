import type { ReactNode } from 'react';

interface MarkdownViewerProps {
  markdown: string;
}

function renderInline(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  let remaining = text;
  let key = 0;

  while (remaining.length > 0) {
    // Bold **text**
    const boldMatch = remaining.match(/\*\*(.+?)\*\*/);
    // Inline code `code`
    const codeMatch = remaining.match(/`([^`]+)`/);
    // Markdown link [label](url)
    const linkMatch = remaining.match(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/);

    const candidates = [
      boldMatch ? { type: 'bold', index: boldMatch.index ?? 0, match: boldMatch } : null,
      codeMatch ? { type: 'code', index: codeMatch.index ?? 0, match: codeMatch } : null,
      linkMatch ? { type: 'link', index: linkMatch.index ?? 0, match: linkMatch } : null,
    ].filter((c): c is NonNullable<typeof c> => c !== null);

    if (candidates.length === 0) {
      parts.push(remaining);
      break;
    }

    candidates.sort((a, b) => a.index - b.index);
    const earliest = candidates[0];

    if (earliest.index > 0) {
      parts.push(remaining.slice(0, earliest.index));
    }

    if (earliest.type === 'bold') {
      parts.push(
        <strong key={`b-${key++}`} className="font-semibold text-[#111318]">
          {earliest.match[1]}
        </strong>
      );
    } else if (earliest.type === 'code') {
      parts.push(
        <code
          key={`c-${key++}`}
          className="font-mono text-[12px] px-1.5 py-0.5 rounded bg-[#F2F4F7] text-[#111318]"
        >
          {earliest.match[1]}
        </code>
      );
    } else if (earliest.type === 'link') {
      parts.push(
        <a
          key={`l-${key++}`}
          href={earliest.match[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#1D4ED8] underline decoration-[#1D4ED8]/35 underline-offset-2 hover:decoration-[#1D4ED8]"
        >
          {earliest.match[1]}
        </a>
      );
    }

    remaining = remaining.slice(earliest.index + earliest.match[0].length);
  }

  return parts;
}

export function MarkdownViewer({ markdown }: MarkdownViewerProps) {
  const lines = markdown.split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      i++;
      continue;
    }

    if (line.trim() === '---') {
      blocks.push(<hr key={`hr-${i}`} className="my-7 border-[#EAECF0]" />);
      i++;
      continue;
    }

    // Headings
    if (line.startsWith('# ')) {
      blocks.push(
        <h1
          key={`h1-${i}`}
          className="font-display text-2xl md:text-[26px] font-bold tracking-tight text-[#111318] mb-3"
        >
          {renderInline(line.slice(2))}
        </h1>
      );
      i++;
      continue;
    }

    if (line.startsWith('## ')) {
      blocks.push(
        <h2
          key={`h2-${i}`}
          className="font-display text-lg md:text-xl font-semibold tracking-tight text-[#111318] mt-7 mb-3"
        >
          {renderInline(line.slice(3))}
        </h2>
      );
      i++;
      continue;
    }

    if (line.startsWith('### ')) {
      blocks.push(
        <h3
          key={`h3-${i}`}
          className="font-display text-[15px] font-semibold text-[#111318] mt-5 mb-2"
        >
          {renderInline(line.slice(4))}
        </h3>
      );
      i++;
      continue;
    }

    // Blockquote
    if (line.startsWith('> ')) {
      blocks.push(
        <blockquote
          key={`bq-${i}`}
          className="my-4 px-4 py-3 rounded-lg bg-[#F8F9FB] border border-[#E4E7EC] text-sm text-[#475467]"
        >
          {renderInline(line.slice(2))}
        </blockquote>
      );
      i++;
      continue;
    }

    // Table
    if (line.trim().startsWith('|') && i + 1 < lines.length && lines[i + 1].includes('---')) {
      const headerCells = line
        .split('|')
        .map((c) => c.trim())
        .filter(Boolean);
      i += 2;
      const bodyRows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        const rowCells = lines[i]
          .split('|')
          .map((c) => c.trim())
          .filter(Boolean);
        bodyRows.push(rowCells);
        i++;
      }
      blocks.push(
        <div key={`tbl-${i}`} className="my-4 overflow-x-auto border border-[#E4E7EC] rounded-lg">
          <table className="w-full text-left text-sm border-collapse">
            <thead className="bg-[#F8F9FB] border-b border-[#E4E7EC] text-xs font-medium text-[#475467]">
              <tr>
                {headerCells.map((h, idx) => (
                  <th key={idx} className="px-4 py-2.5 whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAECF0]">
              {bodyRows.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-[#F8F9FB]/70">
                  {row.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className={`px-4 py-2.5 text-[#344054] ${
                        cIdx === 2 || cIdx === 3 ? 'font-mono text-xs tabular-nums whitespace-nowrap' : ''
                      }`}
                    >
                      {renderInline(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Unordered list
    if (line.trim().startsWith('- ')) {
      const items: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('- ')) {
        items.push(lines[i].trim().slice(2));
        i++;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="my-2.5 space-y-1.5 text-sm leading-relaxed text-[#344054] list-disc pl-5">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\d+\.\s/.test(line.trim())) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s/, ''));
        i++;
      }
      blocks.push(
        <ol key={`ol-${i}`} className="my-2.5 space-y-1.5 text-sm leading-relaxed text-[#344054] list-decimal pl-5">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ol>
      );
      continue;
    }

    // Paragraph
    blocks.push(
      <p key={`p-${i}`} className="my-2.5 text-sm leading-relaxed text-[#344054]">
        {renderInline(line)}
      </p>
    );
    i++;
  }

  return <div>{blocks}</div>;
}
