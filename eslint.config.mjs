import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import jsxA11y from "eslint-plugin-jsx-a11y";
import prettier from "eslint-config-prettier/flat";

const noItalics = (fix) => `No italics on diner pages (D-39). ${fix}`;

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Rules only. eslint-config-next already registers the jsx-a11y plugin,
    // and registering the same plugin twice is an error.
    files: ["**/*.tsx"],
    rules: jsxA11y.flatConfigs.strict.rules,
  },
  {
    files: ["app/**/*.{ts,tsx}", "src/**/*.{ts,tsx}"],
    ignores: ["src/copy/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "JSXOpeningElement[name.name='em'], JSXOpeningElement[name.name='i']",
          message: noItalics("Use plain text everywhere."),
        },
        {
          // D-182: an allergen sentence, or any line of text, is one plain
          // run, so a screen reader reads it as one stop.
          selector:
            "JSXOpeningElement[name.name='strong'], JSXOpeningElement[name.name='b']",
          message:
            "No element inside a line of text. Weight comes from a class on the line, so a screen reader reads the line as one stop (D-182).",
        },
        {
          selector: "Literal[value=/(^|\\s)italic(\\s|$)/]",
          message: noItalics("Remove the italic utility class."),
        },
        {
          selector: "TemplateElement[value.raw=/(^|\\s)italic(\\s|$)/]",
          message: noItalics("Remove the italic utility class."),
        },
        {
          selector:
            "Property[key.name='fontStyle'], Property[key.value='font-style']",
          message: noItalics("Do not set a font style."),
        },
      ],
    },
  },
  {
    // Module rule 6: user-facing strings live in src/copy. Components hold
    // no literal copy. Punctuation and digits are allowed as JSX text.
    files: ["app/**/*.tsx", "src/**/*.tsx"],
    rules: {
      "react/jsx-no-literals": [
        "error",
        {
          allowedStrings: [
            ".",
            ",",
            ":",
            ";",
            "!",
            "?",
            "(",
            ")",
            "/",
            "|",
            "&",
            "-",
            "·",
            "*",
            "0",
            "1",
            "2",
            "3",
            "4",
            "5",
            "6",
            "7",
            "8",
            "9",
          ],
        },
      ],
    },
  },
  {
    // Storybook covers src/ui alone (D-250, D-251). A story imports a
    // primitive, React, and Storybook, and nothing else: no feature, no
    // core, no copy, and not React Aria itself, whose semantics reach a
    // screen through src/ui (module rule 5). Sample words are written in
    // the story. The rule's regex form, since its glob form cannot say
    // "everything but".
    files: ["stories/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex:
                "^(?!(\\.\\./src/ui/|react$|@storybook/nextjs-vite$|storybook/test$))",
              message:
                "A story imports from ../src/ui, react, @storybook/nextjs-vite, and storybook/test alone (D-251).",
            },
          ],
        },
      ],
    },
  },
  {
    // Storybook's own folder gives a story its page. What a primitive
    // needs around it comes from src/ui, never from a feature, from core,
    // or from the app's layout; the app's sheet is the one file it takes
    // from app.
    files: [".storybook/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex:
                "(^|/)src/(features|core)(/|$)|^@/(features|core)(/|$)|(^|/)app/(?!globals\\.css$)",
              message:
                "Storybook's folder imports nothing from features, core, or app but app/globals.css (D-251).",
            },
          ],
        },
      ],
    },
  },
  prettier,
  globalIgnores([
    "storybook-static/**",
    ".storybook/.next/**",
    ".next/**",
    ".next-local/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "coverage/**",
    "test-results/**",
    "playwright-report/**",
    "blob-report/**",
  ]),
]);

export default eslintConfig;
