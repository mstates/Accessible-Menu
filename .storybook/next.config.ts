import type { NextConfig } from "next";

// Storybook's own Next config (D-251). The framework loads a Next config to
// build stories, and .storybook/main.ts points it here, so the app's
// next.config.ts is never read by a Storybook build. That file refuses a
// production build without MENU_ORIGIN (D-88), a rule for the app alone;
// the stories print no menu link. Nothing in src/ui reads a setting, so
// this holds none.
const nextConfig: NextConfig = {};

export default nextConfig;
