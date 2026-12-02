"use client";

import { Button } from "./Button";
import type { FormError } from "./Form";
import { SUMMARY_FROM } from "./form-focus";

// The branch listen-focus only, round 2 (Q-183), never merged: a candidate
// to hear beside FormErrors in Form.tsx, which is today's shape and is not
// touched. On the iPhone every link shape was silent, whenever it moved
// focus (Michael, December 2, 2026), while a Save button's focus on a
// field is said there. So here each entry is a button, the one Button,
// named by the problem's words, and its press focuses the field. This
// would depart from Primer's links, so it is heard only to learn whether a
// button speaks where a link does not. Everything else is FormErrors',
// line for line.

type Props = {
  id: string;
  heading: string;
  errors: readonly FormError[];
  failure: string | null;
  from?: number;
};

export function FormErrorsButtons({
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
                onPress={() => document.getElementById(error.id)?.focus()}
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
