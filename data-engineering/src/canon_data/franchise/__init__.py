"""Build franchises, work relations and order drafts from the matched graph.

Uses Wikidata P144 (based on), P179 (part of the series), P155/P156 (follows / followed by)
and P8345 (media franchise). Produces each franchise's release order, plus a chronological
draft wherever a source provides one (marked unverified until an editor approves it).
"""
