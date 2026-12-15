const { readFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const { Lexer, Marked } = require(process.argv[2] ?? "marked");

const folder = join(__dirname, "projects");
const markdown = readFileSync(join(folder, "benzovoz-arcade.md"), "utf8");
const parser = new Marked({
  renderer: {
    heading(token) {
      const marker = token.text.match(/ \{#([a-z][a-z0-9-]*)\}$/);
      if (!marker) return false;
      const label = this.parser.parseInline(Lexer.lexInline(token.text.slice(0, marker.index)));
      return `<h${token.depth} id="${marker[1]}">${label}</h${token.depth}>\n`;
    },
  },
});
const body = parser.parse(markdown);
const page = `<!doctype html>
<!-- Generated from benzovoz-arcade.md by render-case.cjs. -->
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Проект «Бензовоз» · Роман Венский</title>
  <link rel="stylesheet" href="../sketches.css">
  <link rel="stylesheet" href="../case-nav.css">
  <link rel="stylesheet" href="../truck-cursor.css?v=mobile-2">
  <script defer src="../assets/benzovoz-atlas.js"></script>
  <script defer src="../truck-cursor.js?v=mobile-3"></script>
</head>
<body>
  <header class="toolbar"><a class="truck-brand" href="../index.html"><span class="truck-dock" aria-hidden="true"><span class="truck-sprite"></span></span><span>← К портфолио</span></a></header>
  <main class="frame" id="main">
    <article class="case-draft">
${body}    </article>
  </main>
</body>
</html>
`;
writeFileSync(join(folder, "benzovoz-preview.html"), page);
