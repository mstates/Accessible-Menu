"use client";

import type { Copy } from "@/copy";
import { fill } from "@/copy/fill";
import {
  FLASH_SHAPES,
  RESET_SHAPES,
  useFlashRecordText,
  useFlashShape,
  useResetShape,
  writeFlashShape,
  writeResetShape,
  type FocusRecord,
} from "@/core/a11y/listen";
import { AreaHeading } from "@/ui/AreaHeading";
import { Radio, RadioGroup } from "@/ui/RadioGroup";

type Strings = Copy["listen"];

// The record as it was stored, or nothing when there is none or it does
// not parse.
function parse(text: string | null): FocusRecord | null {
  if (text === null) return null;
  try {
    return JSON.parse(text) as FocusRecord;
  } catch {
    return null;
  }
}

// The two choices of the branch listen-focus, each a radio group, so a
// screen reader says which shape is on before a line is heard, and the
// record of the last flash's load. A choice is saved as it is made: this
// page is a tool of the branch, not an owner's form.
export function ListenSettings({ strings }: { strings: Strings }) {
  const reset = useResetShape();
  const flash = useFlashShape();
  const record = parse(useFlashRecordText());
  const resetWords = {
    today: strings.reset.today,
    named: strings.reset.named,
    "named-late": strings.reset.namedLate,
    titled: strings.reset.titled,
  };
  const flashWords = {
    today: strings.flash.today,
    kept: strings.flash.kept,
  };

  return (
    <div className="mt-6 flex flex-col gap-6">
      <RadioGroup
        label={strings.reset.label}
        value={reset}
        onChange={(value) => {
          const shape = RESET_SHAPES.find((known) => known === value);
          if (shape) writeResetShape(shape);
        }}
      >
        {RESET_SHAPES.map((shape) => (
          <Radio key={shape} value={shape}>
            {resetWords[shape]}
          </Radio>
        ))}
      </RadioGroup>
      <RadioGroup
        label={strings.flash.label}
        value={flash}
        onChange={(value) => {
          const shape = FLASH_SHAPES.find((known) => known === value);
          if (shape) writeFlashShape(shape);
        }}
      >
        {FLASH_SHAPES.map((shape) => (
          <Radio key={shape} value={shape}>
            {flashWords[shape]}
          </Radio>
        ))}
      </RadioGroup>
      <div>
        <AreaHeading>{strings.record.heading}</AreaHeading>
        {record === null ? (
          <p className="mt-2">{strings.record.none}</p>
        ) : (
          <>
            <p className="mt-2">
              {fill(strings.record.page, { path: record.path })}
            </p>
            <p className="mt-2">
              {fill(strings.record.shape, { shape: flashWords[record.shape] })}
            </p>
            <p className="mt-2">
              {fill(strings.record.tab, {
                visibility: record.visibility,
                focused: record.focused
                  ? strings.record.yes
                  : strings.record.no,
              })}
            </p>
            <ol className="mt-2 list-decimal pl-5">
              {record.entries.map((entry, index) => (
                <li key={index}>
                  {fill(strings.record[entry.kind], {
                    ms: entry.ms,
                    target: entry.target,
                  })}
                </li>
              ))}
            </ol>
          </>
        )}
      </div>
    </div>
  );
}
