"""`uv run canon-data build`: build the catalogue bundle from franchises.toml."""

from __future__ import annotations

import argparse
import json
import sys
from datetime import timedelta

from .config import FRANCHISES_FILE, load_env, load_franchises
from .http import FetchError, Fetcher
from .pipeline import GateFailed, run


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="canon-data", description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    build = sub.add_parser("build", help="fetch, clean, match and check; writes data/out/<run_id>/catalogue.json")
    build.add_argument("--only", nargs="*", help="franchise slugs to build (default: all in franchises.toml)")
    build.add_argument("--offline", action="store_true", help="use cached responses only")
    build.add_argument("--refresh", action="store_true", help="ignore the cache and fetch everything again")
    build.add_argument("--accept-drift", action="store_true", help="a person has checked a >20%% change in row counts")
    args = parser.parse_args(argv)

    sys.stdout.reconfigure(encoding="utf-8")  # titles in Japanese and other scripts on Windows consoles
    sys.stderr.reconfigure(encoding="utf-8")
    load_env()
    specs = load_franchises(FRANCHISES_FILE)
    if args.only:
        unknown = set(args.only) - {s.slug for s in specs}
        if unknown:
            parser.error(f"not in franchises.toml: {', '.join(sorted(unknown))}")
        specs = [s for s in specs if s.slug in args.only]

    fetcher = Fetcher(offline=args.offline, max_age=timedelta(0) if args.refresh else timedelta(days=30))
    try:
        bundle, path = run(specs, fetcher, accept_drift=args.accept_drift)
    except GateFailed as e:
        print("\nQuality gate FAILED; nothing to import.", file=sys.stderr)
        for name, result in e.report["checks"].items():
            print(f"  {name}: {result}", file=sys.stderr)
        print(f"Report: {e.path}", file=sys.stderr)
        return 1
    except FetchError as e:
        print(f"\nFetch failed: {e}", file=sys.stderr)
        return 2

    r = bundle.report
    print(f"\n{r['works']} works in {len(bundle.franchises)} franchises, {r['relations']} relations, {r['rejects']} rejects")
    print(f"  by type: {r['worksByType']}")
    print(f"  with cover: {r['withCover']}, with synopsis: {r['withSynopsis']}")
    print(f"  checks: {json.dumps(r['checks'])}")
    print(f"Bundle: {path}\nNext: pnpm db:import (stop pnpm dev first when using the embedded database)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
