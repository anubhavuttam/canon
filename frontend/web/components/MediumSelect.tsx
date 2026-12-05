"use client";

import { useState } from "react";
import { MEDIA_COLORS, MEDIA_ICONS, MEDIA_PLURALS, MEDIA_TYPES, type MediaType } from "@canon/core";
import { Chevron, Select, type SelectOption } from "./Select";

type Value = MediaType | "";
const OPTIONS: SelectOption[] = [
  { value: "", label: "All mediums", short: "All", icon: MEDIA_ICONS.all },
  ...MEDIA_TYPES.map((m) => ({ value: m, label: MEDIA_PLURALS[m], icon: MEDIA_ICONS[m], color: MEDIA_COLORS[m] })),
];

/**
 * The header search's medium picker: canon's dropdown inside the search pill. The choice goes to the search
 * form through a hidden input, the same `medium` field the old <select> sent.
 */
export function MediumSelect({ defaultValue = "" }: { defaultValue?: Value }) {
  const [value, setValue] = useState<string>(defaultValue);
  return (
    <Select
      name="medium"
      label="Medium"
      value={value}
      onChange={setValue}
      options={OPTIONS}
      className="-mx-3 -my-1 flex shrink-0 flex-col rounded-full px-3 py-1 hover:bg-ink/[.04] has-[:focus-visible]:bg-ink/[.06] data-[open=true]:bg-ink/[.06]"
      labelClassName="text-xs font-bold"
      buttonClassName="flex min-w-[6.25rem] items-center justify-between gap-2 py-0.5 text-sm outline-none sm:min-w-[7.25rem]"
      listClassName="right-0 top-[calc(100%+14px)] w-64 origin-top-right"
      renderValue={(o, open) => (
        <>
          <span className={`flex items-center gap-1.5 ${o?.value ? "text-ink" : "text-muted"}`}>
            {o?.color && <span aria-hidden="true" className="h-2 w-2 rounded-[3px]" style={{ background: o.color }} />}
            {o?.short ?? o?.label}
          </span>
          <Chevron open={open} />
        </>
      )}
    />
  );
}
