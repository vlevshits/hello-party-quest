import React from "react";
import { cn } from "@/lib/utils";

const HTML_TAG_PATTERN = /<\/?[a-z][\s\S]*>/i;

const TAG_NORMALIZATION: Record<string, string> = {
  B: "strong",
  STRONG: "strong",
  I: "em",
  EM: "em",
  U: "u",
  BR: "br",
  P: "p",
  DIV: "p",
  UL: "ul",
  OL: "ol",
  LI: "li",
};

const BLOCK_BOUNDARY_TAGS = new Set(["BR", "P", "DIV", "LI", "UL", "OL"]);
const SKIPPED_SUBTREE_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "SVG", "IFRAME", "OBJECT"]);

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapePlainTextToHtml(text: string): string {
  return escapeHtmlText(text).replace(/\n/g, "<br>");
}

function parseHtmlDocument(html: string): Document | null {
  if (typeof DOMParser === "undefined") return null;
  return new DOMParser().parseFromString(html, "text/html");
}

function serializeSanitizedNode(node: Node): string {
  if (node.nodeType === 3) {
    return escapeHtmlText(node.textContent ?? "");
  }
  if (node.nodeType !== 1) return "";
  const el = node as Element;
  const rawTag = el.tagName.toUpperCase();
  if (SKIPPED_SUBTREE_TAGS.has(rawTag)) return "";

  const normalizedTag = TAG_NORMALIZATION[rawTag];
  if (normalizedTag === "br") {
    return "<br>";
  }

  let childrenHtml = "";
  for (let childIdx = 0; childIdx < node.childNodes.length; childIdx += 1) {
    const child = node.childNodes[childIdx];
    if (child) {
      childrenHtml += serializeSanitizedNode(child);
    }
  }

  if (!normalizedTag) {
    return childrenHtml;
  }

  if (!childrenHtml && normalizedTag !== "p") {
    return "";
  }

  return `<${normalizedTag}>${childrenHtml}</${normalizedTag}>`;
}

function collectPlainText(node: Node, chunks: string[]): void {
  if (node.nodeType === 3) {
    if (node.textContent) {
      chunks.push(node.textContent);
    }
    return;
  }
  if (node.nodeType !== 1) return;
  const tag = (node as Element).tagName.toUpperCase();
  if (SKIPPED_SUBTREE_TAGS.has(tag)) return;

  for (let childIdx = 0; childIdx < node.childNodes.length; childIdx += 1) {
    const child = node.childNodes[childIdx];
    if (child) collectPlainText(child, chunks);
  }
  if (BLOCK_BOUNDARY_TAGS.has(tag)) {
    chunks.push(" ");
  }
}

/**
 * Strips formatting tags from rich text for compact single-line previews and tooltips.
 */
export function stripRichText(raw: string): string {
  if (!raw) return "";
  if (!HTML_TAG_PATTERN.test(raw)) {
    return raw.replace(/\s+/g, " ").trim();
  }
  const doc = parseHtmlDocument(raw);
  if (!doc) {
    return raw.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  }
  const chunks: string[] = [];
  collectPlainText(doc.body, chunks);
  return chunks.join("").replace(/\s+/g, " ").trim();
}

export function isRichTextEmpty(raw: string | null | undefined): boolean {
  if (!raw) return true;
  return stripRichText(raw).length === 0;
}

/**
 * Sanitizes rich text HTML down to a strict tag allowlist with zero attributes.
 * Plain-text inputs (without HTML markup) are preserved cleanly.
 */
export function sanitizeRichText(raw: string): string {
  if (!raw) return "";
  if (!HTML_TAG_PATTERN.test(raw)) {
    return raw.trim();
  }
  if (isRichTextEmpty(raw)) return "";

  const doc = parseHtmlDocument(raw);
  if (!doc) {
    return stripRichText(raw);
  }

  let html = "";
  for (let childIdx = 0; childIdx < doc.body.childNodes.length; childIdx += 1) {
    const child = doc.body.childNodes[childIdx];
    if (child) html += serializeSanitizedNode(child);
  }
  return html.trim();
}

/**
 * Converts plain text or sanitized HTML into safe editable HTML for contentEditable.
 */
export function toEditableRichHtml(raw: string): string {
  if (!raw) return "";
  if (!HTML_TAG_PATTERN.test(raw)) {
    return escapePlainTextToHtml(raw);
  }
  return sanitizeRichText(raw);
}

function renderNodeToReact(node: Node, nodeKey: string): React.ReactNode {
  if (node.nodeType === 3) {
    return node.textContent;
  }
  if (node.nodeType !== 1) return null;

  const rawTag = (node as Element).tagName.toUpperCase();
  if (SKIPPED_SUBTREE_TAGS.has(rawTag)) return null;

  const normalizedTag = TAG_NORMALIZATION[rawTag];
  if (normalizedTag === "br") {
    return <br key={nodeKey} />;
  }

  const children: React.ReactNode[] = [];
  for (let childIdx = 0; childIdx < node.childNodes.length; childIdx += 1) {
    const child = node.childNodes[childIdx];
    if (child) {
      const rendered = renderNodeToReact(child, `${nodeKey}-${childIdx}`);
      if (rendered !== null && rendered !== undefined) {
        children.push(rendered);
      }
    }
  }

  switch (normalizedTag) {
    case "strong":
      return (
        <strong key={nodeKey} className="font-bold text-foreground">
          {children}
        </strong>
      );
    case "em":
      return (
        <em key={nodeKey} className="italic">
          {children}
        </em>
      );
    case "u":
      return (
        <u key={nodeKey} className="underline underline-offset-4">
          {children}
        </u>
      );
    case "p":
      return (
        <p key={nodeKey} className="min-h-[1em]">
          {children}
        </p>
      );
    case "ul":
      return (
        <ul key={nodeKey} className="list-disc pl-5 space-y-1 text-left inline-block">
          {children}
        </ul>
      );
    case "ol":
      return (
        <ol key={nodeKey} className="list-decimal pl-5 space-y-1 text-left inline-block">
          {children}
        </ol>
      );
    case "li":
      return <li key={nodeKey}>{children}</li>;
    default:
      return <React.Fragment key={nodeKey}>{children}</React.Fragment>;
  }
}

export interface FormattedTextProps {
  text: string | null | undefined;
  className?: string;
}

/**
 * Safely renders plain text or sanitized RTE HTML as native React elements (zero dangerouslySetInnerHTML).
 */
export function FormattedText({ text, className }: FormattedTextProps) {
  if (!text || isRichTextEmpty(text)) return null;

  if (!HTML_TAG_PATTERN.test(text)) {
    return <div className={cn("whitespace-pre-line", className)}>{text}</div>;
  }

  const sanitized = sanitizeRichText(text);
  const doc = parseHtmlDocument(sanitized);
  if (!doc) {
    return <div className={cn("whitespace-pre-line", className)}>{stripRichText(text)}</div>;
  }

  const nodes: React.ReactNode[] = [];
  for (let childIdx = 0; childIdx < doc.body.childNodes.length; childIdx += 1) {
    const child = doc.body.childNodes[childIdx];
    if (child) {
      nodes.push(renderNodeToReact(child, `rt-${childIdx}`));
    }
  }

  return <div className={cn("space-y-1.5", className)}>{nodes}</div>;
}
