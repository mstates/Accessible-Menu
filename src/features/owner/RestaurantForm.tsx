"use client";

import {
  startTransition,
  useActionState,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { Form } from "react-aria-components";
import type { Copy } from "@/copy";
import { fill } from "@/copy/fill";
import { Announcer } from "@/core/a11y/announcer";
import { noticeCookie } from "@/core/notice";
import type { AddressParts } from "@/core/places";
import type { RestaurantShown } from "@/core/supabase/restaurants";
import {
  DAY_KEYS,
  isOpenAllDay,
  type DayKey,
  type TimeRange,
} from "@/domain/hours";
import { isStateCode, US_STATE_CODES } from "@/domain/regions";
import type { RestaurantDetails } from "@/domain/restaurant";
import { formatTime } from "@/domain/time";
import {
  DEFAULT_TIMEZONE,
  matchTimezone,
  TIMEZONE_IDS,
} from "@/domain/timezones";
import { PREP_NOTE_IDS } from "@/domain/types";
import { Button } from "@/ui/Button";
import { Checkbox, CheckboxGroup } from "@/ui/CheckboxGroup";
import { FormErrors } from "@/ui/Form";
import { Select } from "@/ui/Select";
import { TextField } from "@/ui/TextField";
import { useSummaryFocus } from "@/ui/useSummaryFocus";
import type { RestaurantFormState } from "./actions";
import { AddressFinder } from "./address/AddressFinder";
import { LeaveDialog } from "./editing/LeaveDialog";
import { useUnsaved } from "./editing/useUnsaved";
import {
  allDayFieldName,
  errorsShown,
  hoursFieldName,
  RANGE_INDEXES,
  sentValues,
  SHOWN_FIELD,
  timeFieldLabel,
} from "./form-data";
import { fieldId, restaurantDetailsPath } from "./paths";

type Action = (
  previous: RestaurantFormState,
  formData: FormData,
) => Promise<RestaurantFormState>;

type Props = {
  copy: Copy;
  action: Action;
  defaultValues?: RestaurantDetails;
  // On Details: the twelve columns the save writes, as the server returned
  // them for this load, which the form posts back with the save (D-237).
  // The create form has none.
  shown?: RestaurantShown;
  mode: "create" | "details";
  submitLabel: string;
  // Whether the address finder shows above the address fields (D-83):
  // only when the server holds a Places key.
  addressFinder: boolean;
  // The page's h1, where focus goes when the owner stays on the page and
  // the link that asked is gone (D-258).
  headingId: string;
};

const initial: RestaurantFormState = { status: "idle" };

// The one hint every time field is described by (D-105).
const timeHintId = fieldId("hours.hint");
// The summary's heading, where focus goes after a refused save.
const SUMMARY_ID = "restaurant-form-summary";

// The browser's zone is a client-only value. Reading it through an external
// store keeps the server render on the fallback and lets React re-render
// with the real zone once hydrated, with no effect and no mismatch.
const subscribeToNothing = () => () => {};
const readBrowserZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const readServerZone = () => null;

// The restaurant form, for creation and for details. Server errors come back
// as validationErrors keyed by field name and show in each FieldError; an
// error summary above the fields, the shared one in src/ui/Form, takes
// focus on its heading and links to each one (Q-183). Every
// rule here is also a table constraint; the database is the boundary (D-95).
// The fields sit under four headed sections: Location, Contact, Hours, and
// Allergens, each a fieldset whose legend holds the heading, so the headings
// list reads the page's shape and the legend names every field in it.
export function RestaurantForm({
  copy,
  action,
  defaultValues,
  shown: loaded,
  mode,
  submitLabel,
  addressFinder,
  headingId,
}: Props) {
  const [state, formAction, pending] = useActionState(action, initial);
  const strings = copy.owner.restaurants;
  // What the page showed is fixed when the form mounts, as its fields are
  // (D-237, D-238): a later render of the page, which a renewed session or
  // a landed save can bring, must not put newer values under fields the
  // owner is still looking at, or a Save would name a version the form
  // never showed and write over whatever moved.
  const [held] = useState(() => loaded ?? null);
  const errors = state.status === "invalid" ? state.errors : {};
  const failure = state.status === "error" ? state.message : null;

  // The days whose Open 24 hours box is checked (D-124). A stored day open
  // around the clock loads checked. Held here, the boxes stay as they were
  // through an invalid submit, as typed values do. A checked day's errors
  // leave the summary and the page with its time fields. The Form still gets
  // every error: React Aria clears a field's server error when the owner
  // edits it, and resets that for every field whenever the errors object
  // changes, so a filtered copy would bring back errors already fixed.
  const [allDay, setAllDay] = useState<DayKey[]>(() =>
    DAY_KEYS.filter((day) => isOpenAllDay(defaultValues?.hours?.[day] ?? [])),
  );
  const shown = errorsShown(errors, allDay);
  const hasProblems = Object.keys(shown).length > 0 || failure !== null;

  // The four address parts (D-87), held here so the finder can fill them
  // (D-83) and the owner can change what it filled; the fields post as
  // before, since the submit reads the form. Seeded from the saved row. A
  // pick fills all four, blanks included, and the state only when it is one
  // of ours; the country has no field (D-94).
  const [address, setAddress] = useState(defaultValues?.address ?? "");
  const [city, setCity] = useState(defaultValues?.city ?? "");
  const [region, setRegion] = useState<string | null>(
    defaultValues?.region ?? null,
  );
  const [postalCode, setPostalCode] = useState(defaultValues?.postalCode ?? "");
  function fillAddress(parts: AddressParts) {
    setAddress(parts.street);
    setCity(parts.city);
    setRegion(isStateCode(parts.state) ? parts.state : null);
    setPostalCode(parts.zip);
  }

  // Every refused save focuses the summary's heading, one problem or many
  // (D-179), after the dialog's wait, once the render that shows it is on
  // the page (D-241).
  useSummaryFocus(
    SUMMARY_ID,
    state.status === "invalid" || state.status === "error" ? state : null,
  );

  // A Details save that lands (D-211, Q-141) loads Details again as a new
  // document, which the browser and every screen reader treat as a fresh
  // page, read from the top, its fields mounted from the saved row. The
  // notice goes first, in a cookie for that load (src/core/notice.ts). replace,
  // not reload: a reload restores the scroll position, and the owner, who
  // pressed Save at the bottom, comes back to the top; and the same page
  // adds nothing to the history. The button stays held until the new page
  // arrives, so a second press sends nothing.
  const leaving = state.status === "saved";

  // The form asks before a link leaves with unsaved changes, as a dish's
  // pages do (D-229, D-258), on Details and on Add a restaurant. Its
  // fields hold their own values, so a refused save keeps what was typed,
  // and no render knows what is in them: the answer is read from the form
  // at the press, by the save's own reader, and compared with the reading
  // taken as the form mounted. So every value the save sends counts,
  // whatever changed it, a pick in a Select and the finder's fill
  // included, and a value put back does not. While a save is on its way a
  // link is held with no question; a save that lands leaves with none.
  const formRef = useRef<HTMLFormElement>(null);
  const mounted = useRef<string | null>(null);
  const unsavedNow = useCallback(() => {
    const form = formRef.current;
    if (form === null || mounted.current === null) return false;
    return sentValues(new FormData(form)) !== mounted.current;
  }, []);
  const { asking, keep, leave, departing } = useUnsaved({
    dirty: unsavedNow,
    pending: pending || leaving,
    headingId,
  });

  useEffect(() => {
    if (state.status !== "saved") return;
    const details = restaurantDetailsPath(state.code);
    document.cookie = noticeCookie("details-saved", details);
    departing();
    window.location.replace(details);
  }, [state, departing]);

  // The browser's zone picks the default on the create form when it is one
  // of ours, or shares offsets with one. New York is the server-rendered
  // fallback. The details form always shows the stored zone. A choice the
  // owner makes wins over both.
  const browserZone = useSyncExternalStore(
    subscribeToNothing,
    readBrowserZone,
    readServerZone,
  );
  const [chosenTimezone, setChosenTimezone] = useState<string | null>(null);
  // The stored zone as the form mounted with it, held like the other
  // fields' values, so a later render never changes the zone under the
  // owner. Only the stored zone is held: the browser's match arrives after
  // the first render, and holding the whole choice would keep the create
  // form on the fallback.
  const [storedTimezone] = useState(() => defaultValues?.timezone ?? null);
  const browserMatch =
    mode === "create" && browserZone ? matchTimezone(browserZone) : null;
  const timezone =
    chosenTimezone ?? storedTimezone ?? browserMatch ?? DEFAULT_TIMEZONE;
  // The form as it mounted, read once its fields are on the page. On the
  // create form the browser's zone arrives in a second render right after
  // the first, so the reading is taken again then: the zone the form
  // starts on is never read as a change.
  useEffect(() => {
    if (formRef.current) {
      mounted.current = sentValues(new FormData(formRef.current));
    }
  }, [browserMatch]);

  const states = US_STATE_CODES.map((code) => ({
    id: code,
    label: strings.states[code],
  }));
  const zones = TIMEZONE_IDS.map((id) => ({
    id,
    label: strings.timezones[id],
  }));

  // The action is called from onSubmit rather than through the form's action
  // prop: React resets a form after its action returns, and React Aria
  // fields then fall back to their mount-time defaults, which would wipe
  // everything the owner typed on an invalid submit. The owner form needs
  // JavaScript anyway, since a React Aria Select cannot change without it.
  return (
    <Announcer>
      <Form
        ref={formRef}
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          if (held) data.set(SHOWN_FIELD, JSON.stringify(held));
          startTransition(() => formAction(data));
        }}
        validationBehavior="aria"
        validationErrors={errors}
        className="flex flex-col gap-6"
      >
        {hasProblems ? (
          <FormErrors
            id={SUMMARY_ID}
            heading={strings.errors.summary}
            errors={Object.entries(shown).map(([name, message]) => ({
              id: fieldId(name),
              message,
            }))}
            failure={failure}
            from={1}
          />
        ) : null}

        <p className="text-sm text-foreground-muted">{strings.requiredNote}</p>

        <TextField
          id={fieldId("name")}
          name="name"
          label={strings.fields.name}
          isRequired
          autoComplete="organization"
          defaultValue={defaultValues?.name}
        />

        <Section heading={strings.sections.location}>
          {addressFinder ? (
            <AddressFinder strings={strings.finder} onFill={fillAddress} />
          ) : null}
          <TextField
            id={fieldId("address")}
            name="address"
            label={strings.fields.address}
            isRequired
            autoComplete="street-address"
            value={address}
            onChange={setAddress}
          />
          <TextField
            id={fieldId("city")}
            name="city"
            label={strings.fields.city}
            isRequired
            autoComplete="address-level2"
            value={city}
            onChange={setCity}
          />
          <Select
            name="region"
            triggerId={fieldId("region")}
            label={strings.fields.region}
            placeholder={strings.fields.regionPlaceholder}
            items={states}
            selectedKey={region}
            onSelectionChange={(key) =>
              setRegion(key === null ? null : String(key))
            }
            isRequired
          />
          <TextField
            id={fieldId("postalCode")}
            name="postalCode"
            label={strings.fields.postalCode}
            isRequired
            autoComplete="postal-code"
            inputMode="numeric"
            value={postalCode}
            onChange={setPostalCode}
          />
        </Section>

        <Section heading={strings.sections.contact}>
          <TextField
            id={fieldId("phone")}
            name="phone"
            type="tel"
            label={strings.fields.phone}
            autoComplete="tel"
            defaultValue={defaultValues?.phone ?? undefined}
          />
          <TextField
            id={fieldId("website")}
            name="website"
            label={strings.fields.website}
            description={strings.fields.websiteHint}
            autoComplete="url"
            inputMode="url"
            defaultValue={defaultValues?.website ?? undefined}
          />
        </Section>

        <Section heading={strings.sections.hours}>
          <p className="text-sm text-foreground-muted">
            {strings.fields.hoursHint}
          </p>
          <Select
            name="timezone"
            triggerId={fieldId("timezone")}
            label={strings.fields.timezone}
            items={zones}
            selectedKey={timezone}
            onSelectionChange={(key) => {
              if (key !== null) setChosenTimezone(String(key));
            }}
            isRequired
          />
          <p id={timeHintId} className="text-sm text-foreground-muted">
            {strings.fields.timeHint}
          </p>
          {DAY_KEYS.map((day) => (
            <DayHours
              key={day}
              day={day}
              copy={copy}
              defaultRanges={defaultValues?.hours?.[day] ?? []}
              error={shown[`hours.${day}`]}
              allDay={allDay.includes(day)}
              onAllDayChange={(checked) =>
                setAllDay((days) =>
                  checked ? [...days, day] : days.filter((d) => d !== day),
                )
              }
            />
          ))}
        </Section>

        <Section heading={strings.sections.allergens}>
          <TextField
            id={fieldId("allergenNote")}
            name="allergenNote"
            multiline
            label={strings.fields.allergenNote}
            description={fill(strings.fields.allergenNoteHint, {
              default: copy.allergens.noteDefault,
            })}
            defaultValue={defaultValues?.allergenNote ?? undefined}
          />
          <div id={fieldId("prepNotes")} tabIndex={-1}>
            <CheckboxGroup
              name="prepNotes"
              label={strings.fields.prepNotes}
              description={strings.fields.prepNotesHint}
              defaultValue={defaultValues?.prepNotes ?? []}
            >
              {PREP_NOTE_IDS.map((id) => (
                <Checkbox key={id} value={id}>
                  {copy.allergens.prepNotes[id]}
                </Checkbox>
              ))}
            </CheckboxGroup>
          </div>
          {/* The icons box (D-189), on Details alone: off by default, and
            live with the next read like the note. The wrapper keeps the
            hint under its box inside the fieldset's gap, as the Cooked to
            order box does; the id sits on the input, which its wrapping
            label names (D-188). */}
          {mode === "details" ? (
            <div className="flex flex-col">
              <Checkbox
                id={fieldId("showIcons")}
                name="showIcons"
                defaultSelected={defaultValues?.showIcons ?? false}
                description={strings.fields.showIconsHint}
              >
                {strings.fields.showIcons}
              </Checkbox>
            </div>
          ) : null}
        </Section>

        <div>
          <Button
            type="submit"
            isPending={pending || leaving}
            pendingLabel={copy.ui.pending}
          >
            {submitLabel}
          </Button>
        </div>
      </Form>
      <LeaveDialog
        strings={copy.owner.dish.form.leave}
        isOpen={asking}
        onKeep={keep}
        onLeave={leave}
      />
    </Announcer>
  );
}

type SectionProps = { heading: string; children: ReactNode };

// A headed group of fields. The h2 lives inside the legend, so the heading
// list and the field names both carry the section.
function Section({ heading, children }: SectionProps) {
  return (
    <fieldset className="flex flex-col gap-4">
      <legend className="mb-2">
        <h2 className="text-xl font-bold">{heading}</h2>
      </legend>
      {children}
    </fieldset>
  );
}

type DayProps = {
  day: DayKey;
  copy: Copy;
  defaultRanges: TimeRange[];
  error: string | undefined;
  allDay: boolean;
  onAllDayChange: (checked: boolean) => void;
};

const SIDES = ["open", "close"] as const;

// One day of the hours grid: its Open 24 hours box first, then opens and
// closes, and a second row that is added and removed, never hidden, so a
// range the owner took away can never submit. Checking the box changes only
// what follows it (D-124): the day's times and its second-time controls are
// no longer rendered, focus stays on the box, and nothing is said beyond its
// state. What the fields held is kept when the box is checked, so unchecking
// brings it back and nothing typed is erased (D-125's rule). A day that
// loaded checked comes back blank. Each time is a plain text field (D-105):
// the owner types it, the server reads it, and nothing is reformatted while
// they type. A saved time comes back in one format from formatTime, so the
// owner sees what was understood. Every time field is described by the hint
// above the days while it is valid, and by its problem alone while one
// stands (D-230). Focus follows the add and remove buttons: the state change
// is flushed first so the element to focus is already on the page. A
// day-level error (overlap, a time that opens and closes at the same time)
// is one paragraph, after the box, that the fieldset and every time field of
// that day describe themselves by, and those fields read as invalid while it
// stands. isInvalid is a controlled state in React Aria that would override
// the form's validationErrors, so it is set only with a day error and left
// undefined otherwise. The summary's link for a day-level error lands on
// the box, the day's first field, which carries the day's field id: the
// fieldset itself takes no focus, so VoiceOver on iOS has no group of its
// own to stop on beside the legend (D-188, Q-120).
function DayHours({
  day,
  copy,
  defaultRanges,
  error,
  allDay,
  onAllDayChange,
}: DayProps) {
  const strings = copy.owner.restaurants;
  const label = strings.days[day];
  const [hasSecond, setHasSecond] = useState(defaultRanges.length > 1);
  const [held, setHeld] = useState<Record<string, string>>({});
  const addButtonId = fieldId(`hours.${day}.add`);
  const secondOpenId = fieldId(hoursFieldName(day, 1, "open"));
  const errorId = fieldId(`hours.${day}.error`);
  const describedBy = error ? errorId : undefined;
  const isInvalid = error ? true : undefined;
  const shown = isOpenAllDay(defaultRanges)
    ? []
    : defaultRanges.map((range) => ({
        open: formatTime(range.open, copy.time),
        close: formatTime(range.close, copy.time),
      }));

  function timeValue(index: number, side: keyof TimeRange) {
    return held[hoursFieldName(day, index, side)] ?? shown[index]?.[side];
  }

  function showSecond(show: boolean) {
    flushSync(() => setHasSecond(show));
    document.getElementById(show ? secondOpenId : addButtonId)?.focus();
  }

  // The fields are still on the page when the box is pressed, so their
  // values are read here, before they go.
  function changeAllDay(checked: boolean) {
    if (checked) {
      const values: Record<string, string> = {};
      for (const index of RANGE_INDEXES) {
        for (const side of SIDES) {
          const name = hoursFieldName(day, index, side);
          const input = document.getElementById(fieldId(name));
          if (input instanceof HTMLInputElement) values[name] = input.value;
        }
      }
      setHeld(values);
    }
    onAllDayChange(checked);
  }

  return (
    <fieldset
      aria-describedby={describedBy}
      className="flex flex-col gap-3 rounded border border-border p-3"
    >
      <legend className="px-1 font-semibold">{label}</legend>
      {/* Named by its one label, whose accessible text is one node, "Open
          24 hours on Monday", with the visible words hidden from assistive
          technology inside it, so VoiceOver on iOS folds the label into
          the box (D-193; D-140 and D-142 for Chrome's two readings). */}
      <Checkbox
        id={fieldId(`hours.${day}`)}
        name={allDayFieldName(day)}
        isSelected={allDay}
        onChange={changeAllDay}
        labelSuffix={fill(strings.fields.allDayDay, { day: label })}
      >
        {strings.fields.allDay}
      </Checkbox>
      {allDay ? null : (
        <>
          {error ? (
            <p id={errorId} className="text-sm font-semibold">
              {error}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-4">
            <TextField
              id={fieldId(hoursFieldName(day, 0, "open"))}
              name={hoursFieldName(day, 0, "open")}
              autoComplete="off"
              label={timeFieldLabel(strings.fields, label, 0, "open")}
              defaultValue={timeValue(0, "open")}
              aria-describedby={describedBy}
              hintId={timeHintId}
              isInvalid={isInvalid}
            />
            <TextField
              id={fieldId(hoursFieldName(day, 0, "close"))}
              name={hoursFieldName(day, 0, "close")}
              autoComplete="off"
              label={timeFieldLabel(strings.fields, label, 0, "close")}
              defaultValue={timeValue(0, "close")}
              aria-describedby={describedBy}
              hintId={timeHintId}
              isInvalid={isInvalid}
            />
          </div>
          {hasSecond ? (
            <div className="flex flex-wrap items-end gap-4">
              <TextField
                id={secondOpenId}
                name={hoursFieldName(day, 1, "open")}
                autoComplete="off"
                label={timeFieldLabel(strings.fields, label, 1, "open")}
                defaultValue={timeValue(1, "open")}
                aria-describedby={describedBy}
                hintId={timeHintId}
                isInvalid={isInvalid}
              />
              <TextField
                id={fieldId(hoursFieldName(day, 1, "close"))}
                name={hoursFieldName(day, 1, "close")}
                autoComplete="off"
                label={timeFieldLabel(strings.fields, label, 1, "close")}
                defaultValue={timeValue(1, "close")}
                aria-describedby={describedBy}
                hintId={timeHintId}
                isInvalid={isInvalid}
              />
              <Button onPress={() => showSecond(false)}>
                {fill(strings.fields.removeSecondTime, { day: label })}
              </Button>
            </div>
          ) : (
            <div>
              <Button id={addButtonId} onPress={() => showSecond(true)}>
                {fill(strings.fields.addSecondTime, { day: label })}
              </Button>
            </div>
          )}
        </>
      )}
    </fieldset>
  );
}
