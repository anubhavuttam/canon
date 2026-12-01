"""Upsert into the Postgres `staging` schema only.

Promotion into product tables is owned by backend/db and runs in one transaction,
writing a `catalogue.updated` outbox event. Never create or alter product tables here.
"""
