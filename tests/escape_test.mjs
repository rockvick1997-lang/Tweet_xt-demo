/* Escaping check for js/dom.js in this static build — plain Node, no dependencies.
   Run from the site folder: node tests/escape_test.mjs */

import { esc } from "../js/dom.js";

const cases = [
  {
    name: "img onerror payload",
    input: '<img src=x onerror=alert(1)>',
    expected: "&lt;img src=x onerror=alert(1)&gt;",
  },
  {
    name: "attribute breakout + script",
    input: '"><script>alert(1)</script>',
    expected: "&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;",
  },
  {
    name: "ampersands and quotes",
    input: `Tom & Jerry's "best" <b>`,
    expected: "Tom &amp; Jerry&#39;s &quot;best&quot; &lt;b&gt;",
  },
  {
    name: "svg onload payload",
    input: "<svg/onload=alert(document.cookie)>",
    expected: "&lt;svg/onload=alert(document.cookie)&gt;",
  },
  {
    name: "null and undefined",
    input: null,
    expected: "",
  },
];

let failures = 0;
for (const test of cases) {
  const actual = esc(test.input);
  const pass = actual === test.expected;
  if (!pass) failures += 1;
  console.log(`${pass ? "PASS" : "FAIL"}  ${test.name}`);
  console.log(`      in:  ${JSON.stringify(test.input)}`);
  console.log(`      out: ${JSON.stringify(actual)}`);
  if (!pass) console.log(`      expected: ${JSON.stringify(test.expected)}`);
}

const payload = '<img src=x onerror=alert(1)>';
const escaped = esc(payload);
const noTags = !escaped.includes("<") && !escaped.includes(">");
console.log(`\n${noTags ? "PASS" : "FAIL"}  escaped payload contains no angle brackets`);
console.log(`      ${escaped}`);

if (failures || !noTags) {
  console.log(`\n${failures + (noTags ? 0 : 1)} failure(s)`);
  process.exit(1);
}
console.log(`\nAll ${cases.length + 1} checks passed.`);
