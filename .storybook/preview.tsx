import type { Decorator, Preview } from "@storybook/nextjs-vite";
import { type ReactNode, useEffect } from "react";
import { NavigationGuardProvider } from "../src/ui/NavigationGuard";
import { NavigationStatusProvider } from "../src/ui/NavigationStatus";
// The app's own sheet, with the tokens, the focus ring, and both color
// schemes. Tailwind is told not to read the stories or this folder
// (app/globals.css), so this sheet is the product's and nothing more: a
// class that only a story uses makes no rule. Stories and this frame style
// themselves with classes the product already has.
import "../app/globals.css";

// A story's page (D-251). It is fair to a screen reader: Storybook's own
// page sets the language, and this frame gives it one main and one h1 that
// names the story, and sets the title to the same words. The root layout
// is not here, so there is no skip link, no focus reset, and no route
// announcer; those are heard on the real preview.
//
// What a primitive needs around it comes from here, never from the app's
// layout: the two providers PageFrame gives an owner page, with src/ui's
// own code. Next's router comes from the framework. A link in a story is
// the framework's stand-in for next/link, a plain anchor whose press goes
// nowhere, so a link's name, its current mark, and its landmark are heard
// here, and a press is not.

// Where the primitive sits on the page, as the product places it: in main
// after the h1, in main before the h1 (a flash), or before main (the
// restaurant's nav). A story names its place in its parameters.
type Place = "after-heading" | "before-heading" | "before-main";

// The h1's id. A flash's Dismiss sends focus here, as it sends it to a
// page's h1 in the product, so the Banner stories name the same id.
const HEADING_ID = "story-heading";

function isPlace(value: unknown): value is Place {
  return (
    value === "after-heading" ||
    value === "before-heading" ||
    value === "before-main"
  );
}

function StoryPage({
  title,
  place,
  children,
}: {
  title: string;
  place: Place;
  children: ReactNode;
}) {
  useEffect(() => {
    document.title = title;
  }, [title]);
  return (
    <NavigationStatusProvider>
      <NavigationGuardProvider>
        {place === "before-main" ? children : null}
        <main id="main" className="mx-auto max-w-menu px-4 py-8">
          {place === "before-heading" ? children : null}
          <h1 id={HEADING_ID} tabIndex={-1} className="text-3xl font-bold">
            {title}
          </h1>
          {place === "after-heading" ? (
            <div className="mt-6">{children}</div>
          ) : null}
        </main>
      </NavigationGuardProvider>
    </NavigationStatusProvider>
  );
}

const frame: Decorator = (Story, context) => {
  const place: unknown = context.parameters.place;
  return (
    <StoryPage
      title={`${context.title}: ${context.name}`}
      place={isPlace(place) ? place : "after-heading"}
    >
      <Story />
    </StoryPage>
  );
};

// The body's classes, as the root layout sets them.
if (typeof document !== "undefined") {
  document.body.classList.add(
    "min-h-screen",
    "bg-background",
    "text-foreground",
  );
}

const preview: Preview = {
  parameters: {
    // Storybook adds no margin of its own; the frame's main has the
    // product's.
    layout: "fullscreen",
    nextjs: { appDirectory: true },
  },
  decorators: [frame],
};

export default preview;
