import { expect, it } from "vitest";
import { extractHeadingsAndInjectIds, findActiveHeading } from "./headings";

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

it("decodes entities once and leaves no tags in the text", () => {
  const texts = (html: string) =>
    extractHeadingsAndInjectIds(html).headings.map((heading) => heading.text);
  expect(texts("<h2>Escape &amp;lt; &amp; &lt;T&gt; &#39;a&#x27;</h2>")).toEqual([
    "Escape &lt; & <T> 'a'",
  ]);
  expect(texts("<h2>Hi <b class='x'>there</b> <script</h2>")).toEqual([
    "Hi there script",
  ]);
});

it("highlights the section a link lands on, not a subsection below it", () => {
  const headings = [
    { id: "crud", top: -400, landing: 180 },
    { id: "read", top: 180.4, landing: 180 },
    { id: "get-all", top: 240, landing: 180 },
  ];
  const active = (atPageEnd: boolean, hash: string) =>
    findActiveHeading(headings, { atPageEnd, hash });
  expect(active(false, "read")).toBe("read");
  expect(active(true, "get-all")).toBe("get-all");
  expect(active(true, "crud")).toBe("read");
});
