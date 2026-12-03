"use client";

import { Button } from "./Button";
import type { FormError } from "./Form";
import { SUMMARY_FROM } from "./form-focus";

// The branch listen-focus only, round 3 (Q-183), never merged: a candidate
// to hear beside FormErrors in Form.tsx, which is today's shape and is not
// touched. Round 2 heard two things that each worked on one device
// (Michael, December 2, 2026): on the iPhone an entry that is a button
// spoke where every link was silent, and on the Mac only a move made by
// the browser read the field whole on a first press. Here the two are
// joined. Each entry is a button, the one Button, named by the problem's
// words, and its press makes the browser's own jump: it replaces the
// address with the page's own address and the field's id as its fragment,
// as FormErrorsReplaceJump.tsx does. A replace that changes only the
// fragment is a fragment navigation, so the browser moves focus itself,
// and the current history entry is replaced, so Back is no longer.
// Nothing here calls focus. A button in place of a link would depart from
// Primer's links, so it is heard only to learn whether the two together
// speak on both devices. Everything else is FormErrors', line for line.

type Props = {
  id: string;
  heading: string;
  errors: readonly FormError[];
  failure: string | null;
  from?: number;
};

export function FormErrorsButtonJump({
  id,
  heading,
  errors,
  failure,
  from = SUMMARY_FROM,
}: Props) {
  if (failure === null && errors.length < from) return null;
  return (
    <div className="rounded border-2 border-foreground p-4">
      <h2 id={id} tabIndex={-1} className="text-lg font-bold">
        {heading}
      </h2>
      {failure ? <p className="mt-2">{failure}</p> : null}
      {errors.length > 0 ? (
        <ul className="mt-2 flex flex-col gap-2">
          {errors.map((error, index) => (
            <li key={`${index}-${error.id}`}>
              <Button
                onPress={() => {
                  if (!document.getElementById(error.id)) return;
                  const address = new URL(window.location.href);
                  address.hash = error.id;
                  window.location.replace(address.href);
                }}
              >
                {error.message}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
