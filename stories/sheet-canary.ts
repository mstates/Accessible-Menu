// A canary, read by tests/unit/app-sheet.test.ts and by nothing else. The
// class below is used by no product file. If the app's sheet ever holds its
// rule, Tailwind has read this folder for the app, and that test fails.
// Keep it the only quoted class in this file.
export const sheetCanary = "w-[13.37px]";
