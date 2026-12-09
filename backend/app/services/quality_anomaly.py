"""Data quality scoring and statistical anomaly detection engine."""

from __future__ import annotations

import json
import math
from typing import Any, Dict, List, Optional

import numpy as np

from app.core.database import DatabaseManager

QUALITY_FORMULA_EXPLANATION = (
    "Data Quality Score (0-100) = 100 * [0.50 * (Valid Records / Total Records) + "
    "0.25 * (1 - Missing Value Rate) + 0.15 * (1 - Duplicate Rate) + "
    "0.10 * (1 - Structural Error Rate)]. Invalid records are preserved and flagged "
    "with quality_flags rather than silently deleted."
)


def compute_and_store_quality_report(
    db_mgr: DatabaseManager,
    import_job_id: Optional[int],
    stats: Dict[str, Any],
) -> Dict[str, Any]:
    """Compute data quality metrics from ETL stats + database integrity checks and persist report."""
    total = max(int(stats.get("total_rows", 0)), 0)
    valid = int(stats.get("valid_rows", 0))
    invalid = int(stats.get("invalid_rows", 0))
    duplicates = int(stats.get("duplicate_rows", 0))
    missing_cells = int(stats.get("missing_cells", 0))
    total_checked_cells = max(int(stats.get("total_checked_cells", max(total * 6, 1))), 1)

    invalid_dates = int(stats.get("invalid_dates", 0))
    invalid_numeric = int(stats.get("invalid_numeric", 0))
    inconsistent_cats = int(stats.get("inconsistent_categories", 0))
    empty_buyer = int(stats.get("empty_buyer", 0))
    empty_supplier = int(stats.get("empty_supplier", 0))
    invalid_currency = int(stats.get("invalid_currency", 0))
    dup_identifiers = int(stats.get("duplicate_identifiers", duplicates))
    broken_rel = int(stats.get("broken_relationships", 0))

    missing_pct = round((missing_cells / total_checked_cells) * 100, 2) if total > 0 else 0.0
    dup_pct = round((duplicates / total) * 100, 2) if total > 0 else 0.0

    if total == 0:
        score = 0.0
    else:
        valid_ratio = valid / total
        missing_rate = min(missing_cells / total_checked_cells, 1.0)
        dup_rate = min(duplicates / total, 1.0)
        err_rate = min(
            (invalid_dates + invalid_numeric + invalid_currency + broken_rel) / max(total * 4, 1),
            1.0,
        )
        score = round(
            max(
                0.0,
                min(
                    100.0,
                    100.0
                    * (
                        0.50 * valid_ratio
                        + 0.25 * (1.0 - missing_rate)
                        + 0.15 * (1.0 - dup_rate)
                        + 0.10 * (1.0 - err_rate)
                    ),
                ),
            ),
            2,
        )

    breakdown = {
        "missing_values_by_field": stats.get("missing_by_field", {}),
        "invalid_dates": invalid_dates,
        "invalid_numeric": invalid_numeric,
        "inconsistent_categories": inconsistent_cats,
        "empty_buyer": empty_buyer,
        "empty_supplier": empty_supplier,
        "invalid_currency": invalid_currency,
        "duplicate_identifiers": dup_identifiers,
        "broken_relationships": broken_rel,
    }

    with db_mgr.transaction() as db:
        db.execute(
            """
            INSERT INTO data_quality_reports (
                import_job_id, total_records, valid_records, invalid_records,
                missing_values_count, missing_values_pct, duplicate_records_count, duplicate_pct,
                invalid_dates_count, invalid_numeric_count, inconsistent_categories_count,
                empty_buyer_count, empty_supplier_count, invalid_currency_count,
                duplicate_identifier_count, broken_relationship_count,
                quality_score, formula_explanation, issue_breakdown
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                import_job_id,
                total,
                valid,
                invalid,
                missing_cells,
                missing_pct,
                duplicates,
                dup_pct,
                invalid_dates,
                invalid_numeric,
                inconsistent_cats,
                empty_buyer,
                empty_supplier,
                invalid_currency,
                dup_identifiers,
                broken_rel,
                score,
                QUALITY_FORMULA_EXPLANATION,
                json.dumps(breakdown),
            ),
        )

    return {
        "total_records": total,
        "valid_records": valid,
        "invalid_records": invalid,
        "missing_values_pct": missing_pct,
        "duplicate_pct": dup_pct,
        "quality_score": score,
    }


def run_statistical_anomaly_detection(
    db_mgr: DatabaseManager,
    import_job_id: Optional[int] = None,
    max_records_per_rule: int = 500,
) -> int:
    """
    Detect statistical anomalies across awards, tenders, buyers, and suppliers.
    Uses IQR, Z-Score (on log-transformed values), 99th Percentile, and Frequency Analysis.
    Anomalies are indicators for further review, NOT proof of corruption or fraud.
    """
    detected: List[tuple] = []

    with db_mgr.connection() as db:
        currencies_rows = db.fetchall(
            "SELECT DISTINCT currency FROM awards WHERE award_value IS NOT NULL AND award_value > 0"
        )
        currencies = [r["currency"] for r in currencies_rows]

        for curr in currencies:
            rows = db.fetchall(
                """
                SELECT a.award_uid, a.award_value, t.ocid, t.estimated_value
                FROM awards a
                JOIN tenders t ON t.id = a.tender_pk
                WHERE a.currency = ? AND a.award_value IS NOT NULL AND a.award_value > 0
                """,
                (curr,),
            )
            if len(rows) < 10:
                continue

            values = np.array([float(r["award_value"]) for r in rows], dtype=np.float64)
            q1, q3 = np.percentile(values, [25, 75])
            iqr = q3 - q1
            iqr_med_fence = q3 + 1.5 * iqr
            iqr_high_fence = q3 + 3.0 * iqr
            p99 = float(np.percentile(values, 99))

            log_vals = np.log1p(values)
            mean_log = float(np.mean(log_vals))
            std_log = float(np.std(log_vals))

            # 1. Extreme Award Value (IQR & P99) & Unusual Procurement Value (Z-Score)
            iqr_count = 0
            z_count = 0
            for idx, r in enumerate(rows):
                val = float(r["award_value"])
                uid = r["award_uid"]

                if val > iqr_high_fence and iqr_count < max_records_per_rule:
                    iqr_count += 1
                    detected.append(
                        (
                            uid,
                            "award",
                            "Extreme Award Value",
                            f"{curr} {val:,.2f}",
                            round(val, 2),
                            "IQR + 99th Percentile",
                            f">{curr} {iqr_high_fence:,.2f} (Q3+3*IQR) & P99={curr} {p99:,.2f}",
                            "High" if val >= p99 else "Medium",
                            "Pending Review",
                            f"Award value exceeds 3x IQR upper fence for {curr} awards; flagged for verification.",
                            import_job_id,
                        )
                    )
                elif val > iqr_med_fence and val >= p99 and iqr_count < max_records_per_rule:
                    iqr_count += 1
                    detected.append(
                        (
                            uid,
                            "award",
                            "Extreme Award Value",
                            f"{curr} {val:,.2f}",
                            round(val, 2),
                            "Percentile (P99)",
                            f">= P99 ({curr} {p99:,.2f})",
                            "Medium",
                            "Pending Review",
                            f"Award falls in top 1% of {curr} awards.",
                            import_job_id,
                        )
                    )

                if std_log > 1e-9 and z_count < max_records_per_rule:
                    z = (math.log1p(val) - mean_log) / std_log
                    if z > 3.0:
                        z_count += 1
                        detected.append(
                            (
                                uid,
                                "award",
                                "Unusual Procurement Value",
                                f"Z={z:.2f} ({curr} {val:,.2f})",
                                round(val, 2),
                                "Z-Score (log1p)",
                                "Z > 3.0",
                                "High" if z > 4.0 else "Medium",
                                "Pending Review",
                                f"Log-transformed award value Z-score ({z:.2f}) deviates >3 SD from {curr} mean.",
                                import_job_id,
                            )
                        )

                # Award exceeding estimated value by >25%
                est = r.get("estimated_value")
                if est is not None and float(est) > 0:
                    ratio = val / float(est)
                    if ratio > 1.25 and z_count < max_records_per_rule:
                        z_count += 1
                        detected.append(
                            (
                                uid,
                                "award",
                                "Unusual Procurement Value",
                                f"{ratio * 100:.1f}% of estimate ({curr} {val:,.2f} vs {float(est):,.2f})",
                                round(val, 2),
                                "Ratio Analysis",
                                "Award / Estimate > 125%",
                                "High" if ratio > 2.0 else "Medium",
                                "Pending Review",
                                "Award value exceeds tender estimated value by more than 25%.",
                                import_job_id,
                            )
                        )

        # 3. Duplicate Award patterns (same buyer + title + value + date)
        dup_rows = db.fetchall(
            """
            SELECT MIN(a.award_uid) AS sample_uid, t.buyer_id, a.title, a.award_value, a.currency, a.award_date, COUNT(*) AS cnt
            FROM awards a
            JOIN tenders t ON t.id = a.tender_pk
            WHERE a.award_value IS NOT NULL AND a.title IS NOT NULL AND a.title != ''
            GROUP BY t.buyer_id, a.title, a.award_value, a.currency, a.award_date
            HAVING COUNT(*) > 1
            LIMIT ?
            """,
            (max_records_per_rule,),
        )
        for d in dup_rows:
            detected.append(
                (
                    d["sample_uid"],
                    "award",
                    "Duplicate Award",
                    f"{d['cnt']} matching awards ({d['currency']} {float(d['award_value']):,.2f})",
                    float(d["award_value"]),
                    "Frequency Analysis",
                    "Count > 1 for (buyer, title, value, date)",
                    "High" if int(d["cnt"]) >= 3 else "Medium",
                    "Pending Review",
                    "Multiple award records share identical buyer, title, date, and value; check for duplicate source rows or split lots.",
                    import_job_id,
                )
            )

        # 4. Supplier Concentration (>=40% of a buyer's awards when buyer has >=5 awards)
        conc_rows = db.fetchall(
            """
            WITH buyer_totals AS (
                SELECT t.buyer_id, COUNT(DISTINCT a.id) AS total_awards
                FROM awards a
                JOIN tenders t ON t.id = a.tender_pk
                WHERE t.buyer_id IS NOT NULL
                GROUP BY t.buyer_id
                HAVING COUNT(DISTINCT a.id) >= 5
            ),
            pair_counts AS (
                SELECT t.buyer_id, asup.supplier_id, COUNT(DISTINCT a.id) AS sup_awards
                FROM awards a
                JOIN tenders t ON t.id = a.tender_pk
                JOIN award_suppliers asup ON asup.award_pk = a.id
                WHERE t.buyer_id IS NOT NULL
                GROUP BY t.buyer_id, asup.supplier_id
            )
            SELECT b.name AS buyer_name, s.name AS supplier_name, s.supplier_key,
                   pc.sup_awards, bt.total_awards,
                   (CAST(pc.sup_awards AS REAL) / bt.total_awards) AS share
            FROM pair_counts pc
            JOIN buyer_totals bt ON bt.buyer_id = pc.buyer_id
            JOIN buyers b ON b.id = pc.buyer_id
            JOIN suppliers s ON s.id = pc.supplier_id
            WHERE (CAST(pc.sup_awards AS REAL) / bt.total_awards) >= 0.40
            ORDER BY share DESC
            LIMIT ?
            """,
            (max_records_per_rule,),
        )
        for c in conc_rows:
            share_pct = float(c["share"]) * 100.0
            detected.append(
                (
                    c["supplier_key"],
                    "supplier",
                    "Supplier Concentration",
                    f"{share_pct:.1f}% ({c['sup_awards']}/{c['total_awards']} awards) at {c['buyer_name']}",
                    round(share_pct, 2),
                    "Frequency Analysis",
                    "Supplier Share >= 40% (min 5 buyer awards)",
                    "High" if share_pct >= 65.0 else "Medium",
                    "Pending Review",
                    f"Supplier '{c['supplier_name']}' won {share_pct:.1f}% of awards for '{c['buyer_name']}'.",
                    import_job_id,
                )
            )

        # 5. Missing Information on High-Value / Complete records
        missing_rows = db.fetchall(
            """
            SELECT t.ocid, t.estimated_value, t.currency
            FROM tenders t
            WHERE (t.buyer_id IS NULL OR t.publication_date IS NULL)
            LIMIT ?
            """,
            (min(max_records_per_rule, 200),),
        )
        for m in missing_rows:
            detected.append(
                (
                    m["ocid"],
                    "tender",
                    "Missing Information",
                    "Missing buyer or publication_date",
                    float(m["estimated_value"]) if m["estimated_value"] is not None else None,
                    "Rule Check",
                    "Required fields non-null",
                    "Low",
                    "Pending Review",
                    "Tender record lacks buyer attribution or publication date.",
                    import_job_id,
                )
            )

        # 6. Unusual Data Patterns (non-positive values on complete awards)
        weird_rows = db.fetchall(
            """
            SELECT a.award_uid, a.award_value, a.currency
            FROM awards a
            WHERE a.award_value IS NOT NULL AND a.award_value <= 0
            LIMIT ?
            """,
            (min(max_records_per_rule, 200),),
        )
        for w in weird_rows:
            detected.append(
                (
                    w["award_uid"],
                    "award",
                    "Unusual Data Pattern",
                    f"{w['currency']} {float(w['award_value']):,.2f}",
                    float(w["award_value"]),
                    "Rule Check",
                    "award_value > 0",
                    "Medium",
                    "Pending Review",
                    "Award has zero or negative monetary value.",
                    import_job_id,
                )
            )

    with db_mgr.transaction() as db:
        db.execute("DELETE FROM anomaly_records WHERE review_status = 'Pending Review'")
        if detected:
            db.executemany(
                """
                INSERT INTO anomaly_records (
                    record_id, entity_type, anomaly_type, observed_value, numeric_value,
                    detection_method, threshold, severity, review_status, explanation, import_job_id
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                detected,
            )
    return len(detected)
