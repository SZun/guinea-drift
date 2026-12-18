import { classHighlighter, highlightTree } from "@lezer/highlight";
import { parser } from "@lezer/python";
import { useMemo, useRef, type ReactNode } from "react";

function highlight(code: string) {
  const parts: ReactNode[] = [];
  let cursor = 0;
  highlightTree(parser.parse(code), classHighlighter, (from, to, classes) => {
    parts.push(code.slice(cursor, from));
    parts.push(
      <span className={classes} key={from}>
        {code.slice(from, to)}
      </span>,
    );
    cursor = to;
  });
  parts.push(code.slice(cursor));
  return parts;
}

export default function PythonEditor({
  code,
  readOnly,
  edit,
}: {
  code: string;
  readOnly: boolean;
  edit: (code: string) => void;
}) {
  const colors = useRef<HTMLPreElement>(null);
  const tokens = useMemo(() => highlight(code), [code]);
  return (
    <>
      <label htmlFor="python-code">Python code</label>
      <div className="python-editor">
        <pre aria-hidden="true" ref={colors}>
          <code>{tokens}</code>
          {code.endsWith("\n") && "\n"}
        </pre>
        <textarea
          id="python-code"
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          wrap="off"
          value={code}
          readOnly={readOnly}
          onChange={(event) => edit(event.target.value)}
          onScroll={(event) => {
            const { scrollTop, scrollLeft } = event.currentTarget;
            colors.current?.scrollTo(scrollLeft, scrollTop);
          }}
        />
      </div>
    </>
  );
}
