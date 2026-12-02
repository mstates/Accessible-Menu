"use client";

import type { FormError } from "./Form";
import { SUMMARY_FROM } from "./form-focus";

// The branch listen-focus only, round 2 (Q-183), never merged: a candidate
// to hear beside FormErrors in Form.tsx, which is today's shape and is not
// touched. On the Mac only the browser's own jump read the field whole on
// a first press (Michael, December 2, 2026), and its cost was the field's
// id left in the address with one more history entry a press. Here the
// press replaces the address with the page's own address and the field's
// id as its fragment. A replace that changes only the fragment is still a
// fragment navigation, so the browser does its own move, the scroll and
// the focus a plain in-page link gets, and the current history entry is
// replaced, so Back is no longer. history.replaceState would not do: it
// changes the address and moves nothing. The address is built from the
// page's own, so a base element never matters. Everything else is
// FormErrors', line for line.

type Props = {
  id: string;
  heading: string;
  errors: readonly FormError[];
  failure: string | null;
  from?: number;
};

export function FormErrorsReplaceJump({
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
        <ul className="mt-2 list-disc pl-5">
          {errors.map((error, index) => (
            <li key={`${index}-${error.id}`}>
              <a
                href={`#${error.id}`}
                className="text-link underline"
                onClick={(event) => {
                  if (!document.getElementById(error.id)) return;
                  event.preventDefault();
                  const address = new URL(window.location.href);
                  address.hash = error.id;
                  window.location.replace(address.href);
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
