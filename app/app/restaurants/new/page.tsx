import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { en } from "@/copy";
import { pageTitle } from "@/copy/title";
import { placesConfigured } from "@/core/places";
import { createSupabaseServerClient } from "@/core/supabase/server";
import { createRestaurant } from "@/features/owner/actions";
import { dashboardPath } from "@/features/owner/paths";
import { RestaurantForm } from "@/features/owner/RestaurantForm";
import { PageFrame } from "@/ui/PageFrame";
import { PageLink } from "@/ui/PageLink";

export const metadata: Metadata = {
  title: pageTitle(en, en.owner.restaurants.new.title),
};

// The heading, where focus goes when the owner stays on the page after
// the leave question and the link that asked is gone (D-258).
const NEW_HEADING_ID = "new-restaurant-heading";

export default async function NewRestaurantPage() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims.email) redirect("/app/sign-in");
  const strings = en.owner.restaurants;
  return (
    <PageFrame
      siteName={en.site.name}
      homeHref={dashboardPath}
      loadingLabel={en.ui.loading}
    >
      {/* Focusable by code alone. */}
      <h1 id={NEW_HEADING_ID} tabIndex={-1} className="text-3xl font-bold">
        {strings.new.heading}
      </h1>
      <p className="mt-2 text-foreground-muted">{strings.new.lead}</p>
      <p className="mt-2">
        <PageLink href={dashboardPath} className="text-link underline">
          {strings.backToDashboard}
        </PageLink>
      </p>
      <div className="mt-6">
        <RestaurantForm
          copy={en}
          action={createRestaurant}
          mode="create"
          addressFinder={placesConfigured()}
          submitLabel={strings.new.submit}
          headingId={NEW_HEADING_ID}
        />
      </div>
    </PageFrame>
  );
}
