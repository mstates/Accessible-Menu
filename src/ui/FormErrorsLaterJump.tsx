"use client";

import type { FormError } from "./Form";
import { SUMMARY_FROM } from "./form-focus";

// The branch listen-focus only, round 3 (Q-183), never merged: a candidate
// to hear beside FormErrors in Form.tsx, which is today's shape and is not
// touched. Round 2 heard two things that each worked on one device
// (Michael, December 2, 2026): on the iPhone a link whose focus waited
// about 700 ms spoke where no wait and 100 ms were silent, and on the Mac
// only a move made by the browser read the field whole on a first press.
// Here the two are joined, and the entry stays a link, as Primer has it.
// The press stops the browser's jump, and after afterMs the jump is made
// after all: the address is replaced with the page's own address and the
// field's id as its fragment, as FormErrorsReplaceJump.tsx does. A replace
// that changes only the fragment is a fragment navigation, so the browser
// moves focus itself, and the current history entry is replaced, so Back
// is no longer. Nothing here calls focus; the one thing of ours is the
// wait. The address is built when the wait ends, from the page's own.
// Everything else is FormErrors', line for line.

type Props = {
  id: string;
  heading: string;
  errors: readonly FormError[];
  failure: string | null;
  from?: number;
  afterMs: number;
};

export function FormErrorsLaterJump({
  id,
  heading,
  errors,
  failure,
  from = SUMMARY_FROM,
  afterMs,
}: Props) {
  if (failure === null && errors.length < from) return null;
  return (
    <div className="rounded border-2 border-foreground p-4">
      <h2 id={id} tabIndex={-1} className="text-lg font-bold">
        {heading}
      </h2>
      {failure ? <p className="mt-2">{failure}</p> : null}
      {errors.length > 0 ? (
        <ul className="mt-2 list-disc pl-5">
          {errors.map((error, index) => (
            <li key={`${index}-${error.id}`}>
              <a
                href={`#${error.id}`}
                className="text-link underline"
                onClick={(event) => {
                  if (!document.getElementById(error.id)) return;
                  event.preventDefault();
                  window.setTimeout(() => {
                    const address = new URL(window.location.href);
                    address.hash = error.id;
                    window.location.replace(address.href);
                  }, afterMs);
                }}
              >
                {error.message}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
