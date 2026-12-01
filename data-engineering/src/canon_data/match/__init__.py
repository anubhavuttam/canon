"""Link records for the same work across sources, most confident first.

1. Same Wikidata item (exact)
2. Shared external ID stored on the Wikidata item (exact)
3. Fuzzy title (RapidFuzz) + same media type + release year +/-1; grey-zone scores go to editor review
"""
