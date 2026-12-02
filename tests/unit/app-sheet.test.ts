import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// The app's sheet reads nothing from the stories (D-251). Tailwind finds
// class names by reading every file under the repository's root, dot
// folders included, and the diner page carries the sheet inside its HTML,
// so a class used only in a story would reach every diner. Three lines in
// app/globals.css keep the stories, Storybook's own folder, and its build
// out of what Tailwind reads.
//
// This runs the real sheet through the same PostCSS plugin the build uses.
// Each of the two folders holds one file with one class no product file
// uses, a canary. The class is read out of those files here and never
// written in this file, since Tailwind reads tests too. The control makes
// the guard prove itself on every run: the same sheet without the three
// lines must hold both classes, or this test could no longer go red.

const root = fileURLToPath(new URL("../../", import.meta.url));
const globalsPath = join(root, "app/globals.css");
const globals = readFileSync(globalsPath, "utf8");

const require = createRequire(import.meta.url);
// postcss as the Tailwind plugin itself resolves it, so no package is
// declared for this test and hoisting cannot hand it another copy.
const tailwindPath = require.resolve("@tailwindcss/postcss");
const tailwind = require(tailwindPath) as (options?: object) => unknown;
const postcss = createRequire(tailwindPath)("postcss") as (
  plugins: unknown[],
) => {
  process: (css: string, options: { from: string }) => Promise<{ css: string }>;
};

async function sheet(css: string): Promise<string> {
  const result = await postcss([tailwind()]).process(css, {
    from: globalsPath,
  });
  return result.css;
}

const excluded = ["../stories", "../.storybook", "../storybook-static"];
const lines = excluded.map((path) => `@source not "${path}";`);

// The length a canary's rule sets, which no product rule sets.
function canary(file: string): string {
  const text = readFileSync(join(root, file), "utf8");
  const value = /"[a-z]+-\[(\d+\.\d+px)\]"/.exec(text)?.[1];
  if (!value) throw new Error(`${file} holds no canary class`);
  return value;
}

const canaries = [
  canary("stories/sheet-canary.ts"),
  canary(".storybook/sheet-canary.ts"),
];

describe("the app's sheet reads nothing from the stories (D-251)", () => {
  it("names the three folders in app/globals.css", () => {
    for (const line of lines) expect(globals).toContain(line);
  });

  it("keeps Storybook's build out of git, so no tool that follows .gitignore reads it", () => {
    const ignored = readFileSync(join(root, ".gitignore"), "utf8").split("\n");
    expect(ignored).toContain("/storybook-static/");
  });

  it("has two canaries that differ", () => {
    expect(new Set(canaries).size).toBe(2);
  });

  it("holds no class that only the stories or Storybook's folder use", async () => {
    const css = await sheet(globals);
    // The pipeline ran: the sheet holds the product's own rules.
    expect(css).toContain(":focus-visible");
    expect(css.length).toBeGreaterThan(10_000);
    for (const value of canaries) expect(css).not.toContain(value);
  });

  it("would hold them without the three lines, so this guard can still go red", async () => {
    const without = lines.reduce((css, line) => css.replace(line, ""), globals);
    expect(without).not.toBe(globals);
    const css = await sheet(without);
    for (const value of canaries) expect(css).toContain(value);
  });
});
