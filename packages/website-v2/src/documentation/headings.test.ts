import { expect, it } from "vitest";
import { extractHeadingsAndInjectIds } from "./headings";

it("gives repeated headings unique ids and lists levels one to three", () => {
  const { html, headings } = extractHeadingsAndInjectIds(
    '<h2 id="x"><a href="#x">Text</a></h2><h3>Text</h3><h4>Deep</h4>',
  );
  expect(headings).toEqual([
    { id: "text", text: "Text", level: 2 },
    { id: "text-2", text: "Text", level: 3 },
  ]);
  expect(html).toContain('<h2 id="text"><a href="#text">Text</a></h2>');
  expect(html).toContain('<h4 id="deep">');
});

it("keeps the English anchors on translated pages", () => {
  const english = extractHeadingsAndInjectIds(
    "<h1>Settings</h1><h2>Next steps</h2>",
  );
  const french = extractHeadingsAndInjectIds(
    "<h1>Paramètres</h1><h2>Étapes suivantes</h2>",
    english.allHeadings,
  );
  expect(french.headings).toEqual([
    { id: "settings", text: "Paramètres", level: 1 },
    { id: "next-steps", text: "Étapes suivantes", level: 2 },
  ]);
});
