import Link from "next/link";
import { MEDIA_PLURALS, MEDIA_TYPES, type MediaType } from "@canon/core";
import { MediumIcon } from "./ui";

/** Icon row for filtering by medium. `href` builds the link for each medium (undefined = All). */
export function MediumNav({
  active,
  href,
  label = "Filter by medium",
  only,
}: {
  active?: MediaType;
  href: (medium?: MediaType) => string;
  label?: string;
  /** Limit to these media (e.g. the ones a page has). */
  only?: MediaType[];
}) {
  const items: (MediaType | undefined)[] = [undefined, ...MEDIA_TYPES.filter((m) => !only || only.includes(m))];
  return (
    <nav aria-label={label} className="border-b border-line">
      <div className="mx-auto flex max-w-[1120px] gap-8 overflow-x-auto px-6 pt-3.5">
        {items.map((m) => {
          const on = m === active;
          return (
            <Link
              key={m ?? "all"}
              href={href(m)}
              scroll={false}
              aria-current={on ? "page" : undefined}
              className={`flex min-w-11 flex-col items-center gap-1.5 whitespace-nowrap border-b-2 pb-3 text-xs font-semibold no-underline ${
                on ? "border-ink text-ink" : "border-transparent text-muted hover:border-line-strong hover:text-ink"
              }`}
            >
              <MediumIcon type={m ?? "all"} />
              <span>{m ? MEDIA_PLURALS[m] : "All"}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
