import { readFileSync } from "node:fs";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const color = /#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})\b|\b(?:rgba?|hsla?|oklch)\([^)]*\)/i;

function designProperty(name: string) {
  const key = name.replaceAll("-", "").toLowerCase();
  return /^(?:border|outline|background)/.test(key)
    || /(?:color|shadow)$/.test(key)
    || /^(?:font|fontsize|fontweight|fill|stroke|ring)$/.test(key)
    || /^(?:padding|margin)?(?:left|right)$/.test(key);
}

function forbiddenClass(token: string) {
  // Colons inside arbitrary variants and values aren't variant separators.
  const property = token.match(/(?:^|:)!?\[([\w-]+):[^\]]+\]!?$/)?.[1];
  if (property && designProperty(property)) return true;
  const base = token.replace(/\[[^\]]*\]|\([^)]*\)/g, "[]")
    .replace(/^.*:/, "").replace(/^!|!$/g, "").replace(/^-/, "");
  if (/^text-(?:start|end|center|justify|wrap|nowrap|balance|pretty|ellipsis|clip)$/.test(base)) {
    return false;
  }
  return /^(?:ml|mr|pl|pr|left|right)-/.test(base)
    || /^(?:bg|text|font|accent|caret|decoration|fill|stroke|placeholder|from|via|to)-/.test(base)
    || /^(?:border|divide|rounded|outline|(?:inset-|drop-)?shadow|(?:inset-)?ring)(?:-|$)/.test(base)
    || color.test(token);
}

function violations(file: string, code: string) {
  const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true);
  const errors = new Set<string>();
  function report(offset: number, value: string) {
    const { line } = source.getLineAndCharacterOfPosition(offset);
    errors.add(file + ":" + (line + 1) + " " + value);
  }
  function classes(text: string, start: number) {
    for (const match of text.matchAll(/\S+/g)) {
      if (forbiddenClass(match[0])) report(start + match.index, match[0]);
    }
  }
  function css(text: string, start: number) {
    const clean = text.replace(/\/\*[^]*?\*\//g, comment => " ".repeat(comment.length));
    for (const match of clean.matchAll(/@apply\s+([^;{}]+)/g)) {
      classes(match[1], start + match.index + match[0].length - match[1].length);
    }
    for (const match of clean.matchAll(/([\w-]+)\s*:\s*([^;{}]+)/g)) {
      if (designProperty(match[1]) || color.test(match[2])) report(start + match.index, match[0]);
    }
  }
  if (file.endsWith(".css")) {
    css(code, 0);
    return [...errors];
  }

  // Resolve local constants in their own scope without loading dependencies.
  const options = { noLib: true, noResolve: true, allowJs: true };
  const host = ts.createCompilerHost(options);
  host.getSourceFile = name => name === file ? source : undefined;
  const checker = ts.createProgram([file], options, host).getTypeChecker();
  const seen = { className: new Set<ts.Node>(), style: new Set<ts.Node>() };
  function inspect(node: ts.Node, kind: keyof typeof seen) {
    if (seen[kind].has(node)) return;
    seen[kind].add(node);
    const next = (child: ts.Node) => inspect(child, kind);

    if (ts.isStringLiteralLike(node) || ts.isTemplateLiteralToken(node)) {
      if (kind === "className") {
        const text = ts.isStringLiteral(node) ? node.text : node.rawText ?? node.text;
        classes(text, node.getStart() + 1);
      } else if (color.test(node.text)) report(node.getStart(), node.text);
    } else if (ts.isIdentifier(node) || ts.isPropertyAccessExpression(node)) {
      const decl = checker.getSymbolAtLocation(node)?.valueDeclaration;
      if (decl && (ts.isVariableDeclaration(decl) || ts.isPropertyAssignment(decl)) && decl.initializer) {
        next(decl.initializer);
      }
    } else if (ts.isConditionalExpression(node)) {
      next(node.whenTrue);
      next(node.whenFalse);
    } else if (ts.isBinaryExpression(node)) {
      const op = node.operatorToken.getText();
      if (op === "||" || op === "??" || op === "+") next(node.left);
      if (op === "&&" || op === "||" || op === "??" || op === "+") next(node.right);
    } else if (ts.isPropertyAssignment(node) || ts.isShorthandPropertyAssignment(node)) {
      const key = ts.isComputedPropertyName(node.name) ? node.name.expression : node.name;
      const name = key.getText().replace(/^["']|["']$/g, "");
      if (kind === "className") classes(name, key.getStart());
      else if (designProperty(name)) report(key.getStart(), name);
      else if (ts.isPropertyAssignment(node)) next(node.initializer);
    } else if (ts.isCallExpression(node)) {
      if (ts.isPropertyAccessExpression(node.expression)) next(node.expression.expression);
      node.arguments.forEach(next);
    } else {
      ts.forEachChild(node, next);
    }
  }

  // Only interpret utility words in class expressions, never in labels or copy.
  function visit(node: ts.Node) {
    if (ts.isJsxAttribute(node) || ts.isPropertyAssignment(node) || ts.isVariableDeclaration(node)) {
      const name = node.name.getText().replace(/^["']|["']$/g, "");
      if (node.initializer && (name === "className" || name === "class" || name === "style")) {
        inspect(node.initializer, name === "style" ? "style" : "className");
      }
    } else if (ts.isCallExpression(node) && /^(?:clsx|classnames|classNames|cn|cx|twMerge)$/.test(node.expression.getText())) {
      inspect(node, "className");
    } else if (ts.isStringLiteralLike(node) && color.exec(node.text)?.[0] === node.text.trim()) {
      report(node.getStart(), node.text);
    } else if (ts.isJsxElement(node) && node.openingElement.tagName.getText() === "style") {
      css(node.getText(), node.getStart());
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return [...errors];
}

describe("design guard", () => {
  it("allows layout, logical directions, ordinary words and comments", () => {
    const code = [
      'const words = { en: "A rounded border with a shadow", ar: "حدود" };',
      '// className="font-bold"',
      'const name = "shadow";',
      '<div className={clsx("grid ms-4 pe-2 md:grid-cols-3 text-start", name === "shadow",',
      '  name === "border" ? "text-end" : "text-center", { flex: true })}',
      '  style={{ width: 20, marginInlineStart: 4 }} title="text-red-500">border ring #123</div>',
    ].join("\n");
    expect(violations("sample.tsx", code)).toEqual([]);
  });

  it("reports the original class and line even with variants or arbitrary values", () => {
    const bad = [
      "text-ink", "hover:bg-red-500/50", "text-[length:17px]", "font-semibold",
      "md:border", "border-s-2", "shadow-sm", "rounded", "focus-visible:ring-2!",
      "[&:focus]:!text-sm", "[font-weight:600]", "ml-1", "-mr-1", "pl-0", "pr-[2px]",
      "sm:left-0", "md:-right-1", "text-left", "lg:text-right", "fill-current",
    ];
    const code = '<div className="flex\n' + bad.join("\n") + '" />';
    expect(violations("a.tsx", code)).toEqual(bad.map((name, i) => "a.tsx:" + (i + 2) + " " + name));
    expect(violations("a.tsx", '<div className={`grid\r\nml-3`} />')).toEqual(["a.tsx:2 ml-3"]);
  });

  it("checks conditional classes, object keys, templates and local styles", () => {
    const code = [
      'const base = "text-title";',
      'const extra = { fontSize: 18, marginInline: 4 };',
      '<div className={clsx(base, ok && "rounded-xl", { "bg-good": ok }, `md:pr-4 ${ok ? "shadow" : "flex"}`)}',
      '  style={{ ...extra, color: tone, borderRadius: 4, boxShadow: value, fontWeight: 500 }} />',
    ].join("\n");
    expect(violations("b.tsx", code).sort()).toEqual([
      "b.tsx:1 text-title", "b.tsx:2 fontSize", "b.tsx:3 bg-good", "b.tsx:3 md:pr-4",
      "b.tsx:3 rounded-xl", "b.tsx:3 shadow", "b.tsx:4 borderRadius", "b.tsx:4 boxShadow",
      "b.tsx:4 color", "b.tsx:4 fontWeight",
    ]);
  });

  it("recognizes raw colors and local CSS", () => {
    for (const value of ["#abc", "#ffffff80", "rgb(1 2 3)", "hsl(0, 0%, 50%)", "oklch(80% 0.3 20)"]) {
      expect(violations("c.ts", 'const ink = "' + value + '"')).toEqual(["c.ts:1 " + value]);
    }
    expect(violations("d.css", ".box { @apply grid ring;\n color: var(--ink); }")).toEqual([
      "d.css:1 ring", "d.css:2 color: var(--ink)",
    ]);
  });

  // Reads every source file, which takes longer when the computer is busy.
  it("keeps visual styles in src/ui", { timeout: 30_000 }, () => {
    const files = ts.sys.readDirectory(
      "src", [".ts", ".tsx", ".js", ".jsx", ".mts", ".mjs", ".css"],
      ["app/globals.css"], ["features/**/*", "components/**/*", "app/**/*"],
    );
    expect(files.length).toBeGreaterThan(0);
    const errors = files.flatMap(file => violations(file, readFileSync(file, "utf8")));
    expect(errors, errors.join("\n")).toEqual([]);
  });
});
