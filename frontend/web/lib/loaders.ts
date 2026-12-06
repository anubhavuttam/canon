import { cache } from "react";
import { personalApi } from "./api";

/*
 * Personal API calls are never cached (cache: "no-store"), so Next doesn't dedupe them. A page and
 * its generateMetadata both need the same record; React's cache() makes them share one request
 * per page load instead of asking the API twice.
 */
export const loadWork = cache((slug: string, reviews?: "all") => personalApi.getWork(slug, { reviews }));
export const loadList = cache((id: string) => personalApi.getList(id));
export const loadProfile = cache((username: string) => personalApi.profile(username));
