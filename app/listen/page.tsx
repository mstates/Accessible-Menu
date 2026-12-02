import type { Metadata } from "next";
import { en } from "@/copy";
import { pageTitle } from "@/copy/title";
import { dashboardPath } from "@/features/owner/paths";
import { PageFrame } from "@/ui/PageFrame";
import { PageLink } from "@/ui/PageLink";
import { ListenSettings } from "./ListenSettings";

// The branch listen-focus only, never merged (D-244's line 2, D-250): the
// page that chooses which candidate a link press (Q-155) and a flash's load
// (Q-185) run, and shows the last flash's focus record. The choice lives in
// this browser's local storage (src/core/a11y/listen.ts), so the page
// itself is the same for everyone and holds nothing of an owner's.
export const metadata: Metadata = {
  title: pageTitle(en, en.listen.title),
  robots: { index: false },
};

export default function ListenPage() {
  return (
    <PageFrame
      siteName={en.site.name}
      homeHref={dashboardPath}
      loadingLabel={en.ui.loading}
    >
      <h1 className="text-3xl font-bold">{en.listen.heading}</h1>
      <p className="mt-2 text-foreground-muted">{en.listen.lead}</p>
      <p className="mt-2">
        <PageLink href={dashboardPath} className="text-link underline">
          {en.listen.toApp}
        </PageLink>
      </p>
      <ListenSettings strings={en.listen} />
    </PageFrame>
  );
}
