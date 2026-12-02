import { fileURLToPath } from "node:url";
import { defineMain } from "@storybook/nextjs-vite/node";

// Storybook for the primitives in src/ui, and nothing else (D-250, D-251).
// A story is a primitive alone on a page, opened at its own address
// (iframe.html with the story's id), so it can be heard with a screen
// reader before a screen depends on it.

// The address is public, and it is a tool, not the product: no search
// engine should list it.
const robots = '<meta name="robots" content="noindex" />';

export default defineMain({
  stories: ["../stories/**/*.stories.tsx"],
  addons: [],
  framework: {
    name: "@storybook/nextjs-vite",
    options: {
      // Storybook reads the Next config beside this file, and the env files
      // of this folder, where there are none. It never loads the app's
      // next.config.ts, whose menu origin rule (D-88) is for the app's own
      // builds, and never loads .env.local.
      nextConfigPath: fileURLToPath(
        new URL("./next.config.ts", import.meta.url),
      ),
    },
  },
  core: {
    disableTelemetry: true,
    disableWhatsNewNotifications: true,
  },
  // No docs page reads the components' types, so nothing parses them.
  typescript: { reactDocgen: false },
  // The product's own tag (D-103): Chrome follows the phone's text size
  // only on a page that asks.
  previewHead: (head) =>
    `${head}\n<meta name="text-scale" content="scale" />\n${robots}`,
  managerHead: (head) => `${head}\n${robots}`,
});
