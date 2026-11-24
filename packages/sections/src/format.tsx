import { Fragment, type ReactNode } from "react";

// The shared dictionary is ICU MessageFormat, but every string used by these
// sections needs only simple `{name}` placeholders (no plural or select).
// A placeholder without a value is left as written, so a gap is visible.
export function fill(template: string, vars: Record<string, string | number> = {}): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match));
}

// Same, but a value may be a node (a link inside a sentence). The sentence
// order stays whatever the translation chose.
export function fillNodes(template: string, vars: Record<string, ReactNode>): ReactNode[] {
  return template.split(/(\{\w+\})/g).map((part, index) => {
    const match = /^\{(\w+)\}$/.exec(part);
    const value = match && match[1] !== undefined && match[1] in vars ? vars[match[1]] : part;
    return <Fragment key={index}>{value}</Fragment>;
  });
}
