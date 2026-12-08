import { Fragment, type ReactNode } from 'react';

/** Renders the small Markdown subset used in the OpenAPI descriptions: `code`, **bold** and [links](url). */
function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /`([^`]+)`|\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1] !== undefined) out.push(<code key={m.index}>{m[1]}</code>);
    else if (m[2] !== undefined) out.push(<strong key={m.index}>{m[2]}</strong>);
    else out.push(<a key={m.index} href={m[4]} rel="noopener">{m[3]}</a>);
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export default function Markdown({ text, as = 'p' }: { text?: string; as?: 'p' | 'span' }) {
  if (!text) return null;
  if (as === 'span') return <>{inline(text)}</>;
  return (
    <>
      {text.split(/\n\s*\n/).map((para, i) => (
        <Fragment key={i}><p>{inline(para.trim())}</p></Fragment>
      ))}
    </>
  );
}
