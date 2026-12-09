"""Initial OpenTender schema migration."""

from __future__ import annotations

from pathlib import Path

from alembic import op

revision = "0001_initial_schema"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    schema_path = Path(__file__).resolve().parents[2] / "app" / "db" / "postgres_schema.sql"
    sql_text = schema_path.read_text(encoding="utf-8")
    for stmt in [s.strip() for s in sql_text.split(";") if s.strip()]:
        op.execute(stmt)


def downgrade() -> None:
    op.execute("DROP MATERIALIZED VIEW IF EXISTS mv_annual_summary")
    for table in [
        "anomaly_records",
        "data_quality_reports",
        "award_suppliers",
        "awards",
        "tenders",
        "import_jobs",
        "suppliers",
        "buyers",
        "procurement_categories",
    ]:
        op.execute(f"DROP TABLE IF EXISTS {table} CASCADE")
