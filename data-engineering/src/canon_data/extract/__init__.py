"""Download dumps and call APIs within each source's rate limit.

Raw responses are saved untouched to data/raw/<source>/<date>/ together with
source, ID, fetch time and licence. Retries with back-off on HTTP 429.
"""
