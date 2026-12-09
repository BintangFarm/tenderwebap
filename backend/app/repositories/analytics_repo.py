"""Query repository for OpenTender analytics, preventing join multiplication & currency mixing."""

from __future__ import annotations

import json
import math
import time
from typing import Any, Dict, List, Optional, Tuple

import numpy as np

from app.core.database import DatabaseManager, db_manager


def _build_tender_filters(
    year: Optional[int] = None,
    category: Optional[str] = None,
    status: Optional[str] = None,
    buyer_id: Optional[int] = None,
    buyer_query: Optional[str] = None,
    supplier_id: Optional[int] = None,
    supplier_query: Optional[str] = None,
    currency: Optional[str] = None,
    search: Optional[str] = None,
    min_value: Optional[float] = None,
    max_value: Optional[float] = None,
) -> Tuple[str, List[Any], bool]:
    """Build parameterized WHERE clauses for tenders without duplicating rows."""
    clauses: List[str] = []
    params: List[Any] = []
    needs_category_join = False

    if year is not None:
        clauses.append("t.fiscal_year = ?")
        params.append(year)
    if category:
        needs_category_join = True
        clauses.append("(LOWER(c.code) = LOWER(?) OR LOWER(c.label) = LOWER(?))")
        params.extend([category, category])
    if status:
        clauses.append("LOWER(t.status) = LOWER(?)")
        params.append(status)
    if buyer_id is not None:
        clauses.append("t.buyer_id = ?")
        params.append(buyer_id)
    if buyer_query:
        clauses.append("EXISTS (SELECT 1 FROM buyers bq WHERE bq.id = t.buyer_id AND LOWER(bq.name) LIKE LOWER(?))")
        params.append(f"%{buyer_query.strip()}%")
    if supplier_id is not None:
        clauses.append(
            """EXISTS (
                SELECT 1 FROM awards sa
                JOIN award_suppliers sas ON sas.award_pk = sa.id
                WHERE sa.tender_pk = t.id AND sas.supplier_id = ?
            )"""
        )
        params.append(supplier_id)
    if supplier_query:
        clauses.append(
            """EXISTS (
                SELECT 1 FROM awards sa
                JOIN award_suppliers sas ON sas.award_pk = sa.id
                JOIN suppliers ss ON ss.id = sas.supplier_id
                WHERE sa.tender_pk = t.id AND LOWER(ss.name) LIKE LOWER(?)
            )"""
        )
        params.append(f"%{supplier_query.strip()}%")
    if currency:
        clauses.append("UPPER(t.currency) = UPPER(?)")
        params.append(currency)
    if min_value is not None:
        clauses.append("t.estimated_value >= ?")
        params.append(min_value)
    if max_value is not None:
        clauses.append("t.estimated_value <= ?")
        params.append(max_value)
    if search:
        q = f"%{search.strip()}%"
        clauses.append(
            "(LOWER(t.ocid) LIKE LOWER(?) OR LOWER(COALESCE(t.tender_id, '')) LIKE LOWER(?) OR LOWER(t.title) LIKE LOWER(?))"
        )
        params.extend([q, q, q])

    where_sql = ("WHERE " + " AND ".join(clauses)) if clauses else ""
    return where_sql, params, needs_category_join


def get_dataset_status(mgr: DatabaseManager = db_manager) -> Dict[str, Any]:
    with mgr.connection() as db:
        t_row = db.fetchone("SELECT COUNT(*) AS cnt FROM tenders")
        a_row = db.fetchone("SELECT COUNT(*) AS cnt FROM awards")
    total_tenders = int(t_row["cnt"]) if t_row else 0
    total_awards = int(a_row["cnt"]) if a_row else 0
    return {
        "dataset_status": "ready" if total_tenders > 0 else "not_loaded",
        "total_tenders": total_tenders,
        "total_awards": total_awards,
    }


def get_filter_options(mgr: DatabaseManager = db_manager) -> Dict[str, Any]:
    with mgr.connection() as db:
        years = [
            int(r["fiscal_year"])
            for r in db.fetchall(
                "SELECT DISTINCT fiscal_year FROM tenders WHERE fiscal_year IS NOT NULL ORDER BY fiscal_year DESC"
            )
        ]
        categories = [
            r["label"]
            for r in db.fetchall(
                """
                SELECT DISTINCT c.label
                FROM tenders t
                JOIN procurement_categories c ON c.id = t.category_id
                ORDER BY c.label
                """
            )
        ]
        statuses = [
            r["status"]
            for r in db.fetchall(
                "SELECT DISTINCT status FROM tenders WHERE status IS NOT NULL ORDER BY status"
            )
        ]
        currencies = [
            r["currency"]
            for r in db.fetchall(
                "SELECT DISTINCT currency FROM tenders WHERE currency IS NOT NULL ORDER BY currency"
            )
        ]
    return {
        "years": years,
        "categories": categories,
        "statuses": statuses,
        "currencies": currencies or ["IDR"],
    }


def get_overview_data(
    year: Optional[int] = None,
    category: Optional[str] = None,
    status: Optional[str] = None,
    buyer_id: Optional[int] = None,
    buyer_query: Optional[str] = None,
    supplier_id: Optional[int] = None,
    supplier_query: Optional[str] = None,
    currency: Optional[str] = None,
    mgr: DatabaseManager = db_manager,
) -> Dict[str, Any]:
    status_info = get_dataset_status(mgr)
    filter_opts = get_filter_options(mgr)

    if status_info["dataset_status"] == "not_loaded":
        return {
            "dataset_status": "not_loaded",
            "kpis": {
                "total_tender_processes": 0,
                "total_awards": 0,
                "total_buyers": 0,
                "total_suppliers": 0,
                "total_award_value": 0.0,
                "primary_currency": currency or "IDR",
                "completed_tender_percentage": 0.0,
                "currency_breakdown": [],
            },
            "annual_tender_trends": [],
            "annual_award_value": [],
            "status_distribution": [],
            "category_distribution": [],
            "top_buyers": [],
            "top_suppliers": [],
            "award_value_distribution": [],
            "recent_tenders": [],
            "filter_options": filter_opts,
        }

    where_sql, params, _ = _build_tender_filters(
        year=year,
        category=category,
        status=status,
        buyer_id=buyer_id,
        buyer_query=buyer_query,
        supplier_id=supplier_id,
        supplier_query=supplier_query,
        currency=currency,
    )

    with mgr.connection() as db:
        # 1. KPIs from filtered tenders (never joined directly to award_suppliers!)
        kpi_row = db.fetchone(
            f"""
            SELECT
                COUNT(*) AS total_tenders,
                COUNT(DISTINCT t.buyer_id) AS total_buyers,
                SUM(CASE WHEN LOWER(t.status) = 'complete' THEN 1 ELSE 0 END) AS completed_tenders
            FROM tenders t
            LEFT JOIN procurement_categories c ON c.id = t.category_id
            {where_sql}
            """,
            params,
        ) or {"total_tenders": 0, "total_buyers": 0, "completed_tenders": 0}

        total_tenders = int(kpi_row["total_tenders"] or 0)
        total_buyers = int(kpi_row["total_buyers"] or 0)
        completed_cnt = int(kpi_row["completed_tenders"] or 0)
        completed_pct = round((completed_cnt / total_tenders) * 100.0, 2) if total_tenders > 0 else 0.0

        # Currency-grouped award totals (NO cross-currency summing)
        award_curr_rows = db.fetchall(
            f"""
            SELECT
                a.currency,
                COUNT(*) AS award_count,
                COALESCE(SUM(a.award_value), 0) AS total_award_value
            FROM awards a
            JOIN tenders t ON t.id = a.tender_pk
            LEFT JOIN procurement_categories c ON c.id = t.category_id
            {where_sql}
            GROUP BY a.currency
            ORDER BY award_count DESC
            """,
            params,
        )
        total_awards = sum(int(r["award_count"]) for r in award_curr_rows)
        primary_currency = currency or (award_curr_rows[0]["currency"] if award_curr_rows else "IDR")
        primary_award_val = next(
            (float(r["total_award_value"]) for r in award_curr_rows if r["currency"] == primary_currency),
            0.0,
        )

        # Unique suppliers within filtered tenders
        sup_row = db.fetchone(
            f"""
            SELECT COUNT(DISTINCT asup.supplier_id) AS total_suppliers
            FROM award_suppliers asup
            JOIN awards a ON a.id = asup.award_pk
            JOIN tenders t ON t.id = a.tender_pk
            LEFT JOIN procurement_categories c ON c.id = t.category_id
            {where_sql}
            """,
            params,
        )
        total_suppliers = int(sup_row["total_suppliers"]) if sup_row and sup_row["total_suppliers"] else 0

        # 2. Annual Tender Trends
        annual_tender_trends = db.fetchall(
            f"""
            SELECT
                t.fiscal_year AS year,
                COUNT(*) AS tender_count,
                COALESCE(SUM(t.estimated_value), 0) AS estimated_value
            FROM tenders t
            LEFT JOIN procurement_categories c ON c.id = t.category_id
            {where_sql}
            GROUP BY t.fiscal_year
            ORDER BY t.fiscal_year ASC
            """,
            params,
        )

        # 3. Annual Award Value (scoped to primary currency to prevent cross-currency mixing)
        curr_filter_clause = (where_sql + " AND a.currency = ?") if where_sql else "WHERE a.currency = ?"
        annual_award_value = db.fetchall(
            f"""
            SELECT
                COALESCE(a.fiscal_year, t.fiscal_year) AS year,
                COUNT(*) AS award_count,
                COALESCE(SUM(a.award_value), 0) AS award_value,
                a.currency
            FROM awards a
            JOIN tenders t ON t.id = a.tender_pk
            LEFT JOIN procurement_categories c ON c.id = t.category_id
            {curr_filter_clause}
            GROUP BY COALESCE(a.fiscal_year, t.fiscal_year), a.currency
            ORDER BY year ASC
            """,
            params + [primary_currency],
        )

        # 4. Status Distribution
        status_distribution = db.fetchall(
            f"""
            SELECT t.status, COUNT(*) AS count
            FROM tenders t
            LEFT JOIN procurement_categories c ON c.id = t.category_id
            {where_sql}
            GROUP BY t.status
            ORDER BY count DESC
            """,
            params,
        )

        # 5. Category Distribution
        category_distribution = db.fetchall(
            f"""
            SELECT COALESCE(c.label, 'Unspecified') AS category, COUNT(*) AS count
            FROM tenders t
            LEFT JOIN procurement_categories c ON c.id = t.category_id
            {where_sql}
            GROUP BY COALESCE(c.label, 'Unspecified')
            ORDER BY count DESC
            """,
            params,
        )

        # 6. Top 10 Buyers (aggregated without award_suppliers multiplication)
        top_buyers = db.fetchall(
            f"""
            WITH filtered_tenders AS (
                SELECT t.id, t.buyer_id, t.estimated_value
                FROM tenders t
                LEFT JOIN procurement_categories c ON c.id = t.category_id
                {where_sql}
            ),
            buyer_awards AS (
                SELECT ft.buyer_id, COUNT(a.id) AS award_count, COALESCE(SUM(a.award_value), 0) AS total_award_value
                FROM filtered_tenders ft
                LEFT JOIN awards a ON a.tender_pk = ft.id AND a.currency = ?
                GROUP BY ft.buyer_id
            )
            SELECT
                b.id AS buyer_id,
                b.name AS buyer_name,
                COUNT(ft.id) AS tender_count,
                COALESCE(ba.award_count, 0) AS award_count,
                COALESCE(ba.total_award_value, 0) AS total_award_value
            FROM filtered_tenders ft
            JOIN buyers b ON b.id = ft.buyer_id
            LEFT JOIN buyer_awards ba ON ba.buyer_id = ft.buyer_id
            GROUP BY b.id, b.name, ba.award_count, ba.total_award_value
            ORDER BY total_award_value DESC, tender_count DESC
            LIMIT 10
            """,
            params + [primary_currency],
        )

        # 7. Top 10 Suppliers (using allocated_share so multi-supplier awards don't double-count)
        top_suppliers = db.fetchall(
            f"""
            SELECT
                s.id AS supplier_id,
                s.name AS supplier_name,
                s.legal_form,
                COUNT(DISTINCT a.id) AS award_count,
                COALESCE(SUM(a.award_value * COALESCE(asup.allocated_share, 1.0)), 0) AS allocated_award_value,
                COALESCE(SUM(a.award_value), 0) AS gross_award_value
            FROM award_suppliers asup
            JOIN suppliers s ON s.id = asup.supplier_id
            JOIN awards a ON a.id = asup.award_pk
            JOIN tenders t ON t.id = a.tender_pk
            LEFT JOIN procurement_categories c ON c.id = t.category_id
            {curr_filter_clause}
            GROUP BY s.id, s.name, s.legal_form
            ORDER BY allocated_award_value DESC, award_count DESC
            LIMIT 10
            """,
            params + [primary_currency],
        )

        # 8. Award Value Distribution (Histogram buckets)
        val_rows = db.fetchall(
            f"""
            SELECT a.award_value
            FROM awards a
            JOIN tenders t ON t.id = a.tender_pk
            LEFT JOIN procurement_categories c ON c.id = t.category_id
            {curr_filter_clause} AND a.award_value IS NOT NULL AND a.award_value > 0
            LIMIT 250000
            """,
            params + [primary_currency],
        )
        histogram = _compute_value_histogram([float(r["award_value"]) for r in val_rows], primary_currency)

        # 9. Recent Tender Records (latest 10, joined cleanly with tender-level award sum)
        recent_tenders = db.fetchall(
            f"""
            SELECT
                t.id,
                t.ocid,
                t.tender_id,
                t.title,
                COALESCE(b.name, 'Unknown') AS buyer_name,
                COALESCE(c.label, 'Unspecified') AS category,
                t.status,
                t.publication_date,
                t.estimated_value,
                t.currency,
                (SELECT COALESCE(SUM(a.award_value), 0) FROM awards a WHERE a.tender_pk = t.id) AS award_value
            FROM tenders t
            LEFT JOIN buyers b ON b.id = t.buyer_id
            LEFT JOIN procurement_categories c ON c.id = t.category_id
            {where_sql}
            ORDER BY t.publication_date DESC, t.id DESC
            LIMIT 10
            """,
            params,
        )

    return {
        "dataset_status": "ready",
        "kpis": {
            "total_tender_processes": total_tenders,
            "total_awards": total_awards,
            "total_buyers": total_buyers,
            "total_suppliers": total_suppliers,
            "total_award_value": round(primary_award_val, 2),
            "primary_currency": primary_currency,
            "completed_tender_percentage": completed_pct,
            "currency_breakdown": award_curr_rows,
        },
        "annual_tender_trends": annual_tender_trends,
        "annual_award_value": annual_award_value,
        "status_distribution": status_distribution,
        "category_distribution": category_distribution,
        "top_buyers": top_buyers,
        "top_suppliers": top_suppliers,
        "award_value_distribution": histogram,
        "recent_tenders": recent_tenders,
        "filter_options": filter_opts,
    }


def _compute_value_histogram(values: List[float], currency: str) -> List[Dict[str, Any]]:
    """Compute intuitive monetary distribution buckets without sending raw rows to browser."""
    if not values:
        return []
    # Meaningful procurement tiers for IDR vs other currencies
    if currency == "IDR":
        edges = [
            (0, 50_000_000, "< 50M"),
            (50_000_000, 200_000_000, "50M - 200M"),
            (200_000_000, 1_000_000_000, "200M - 1B"),
            (1_000_000_000, 5_000_000_000, "1B - 5B"),
            (5_000_000_000, 25_000_000_000, "5B - 25B"),
            (25_000_000_000, float("inf"), "> 25B"),
        ]
        arr = np.array(values, dtype=np.float64)
        buckets = []
        for low, high, label in edges:
            cnt = int(np.sum((arr >= low) & (arr < high)))
            buckets.append({"bucket": label, "count": cnt, "currency": currency})
        return buckets

    arr = np.log10(np.maximum(np.array(values, dtype=np.float64), 1.0))
    counts, bin_edges = np.histogram(arr, bins=6)
    buckets = []
    for i, cnt in enumerate(counts):
        lo = 10 ** bin_edges[i]
        hi = 10 ** bin_edges[i + 1]
        buckets.append({"bucket": f"{lo:,.0f} - {hi:,.0f}", "count": int(cnt), "currency": currency})
    return buckets


def list_tenders(
    page: int = 1,
    page_size: int = 25,
    sort_by: str = "publication_date",
    sort_dir: str = "desc",
    year: Optional[int] = None,
    category: Optional[str] = None,
    status: Optional[str] = None,
    buyer_id: Optional[int] = None,
    buyer_query: Optional[str] = None,
    search: Optional[str] = None,
    ocid: Optional[str] = None,
    tender_id: Optional[str] = None,
    title: Optional[str] = None,
    min_value: Optional[float] = None,
    max_value: Optional[float] = None,
    mgr: DatabaseManager = db_manager,
) -> Dict[str, Any]:
    status_info = get_dataset_status(mgr)
    page_size = min(max(page_size, 1), 100)
    page = max(page, 1)

    sort_map = {
        "ocid": "t.ocid",
        "title": "t.title",
        "buyer_name": "buyer_name",
        "category": "category",
        "status": "t.status",
        "publication_date": "t.publication_date",
        "estimated_value": "t.estimated_value",
        "award_value": "award_value",
    }
    sort_col = sort_map.get(sort_by, "t.publication_date")
    order_dir = "ASC" if sort_dir.lower() == "asc" else "DESC"

    where_sql, params, _ = _build_tender_filters(
        year=year,
        category=category,
        status=status,
        buyer_id=buyer_id,
        buyer_query=buyer_query,
        search=search,
        min_value=min_value,
        max_value=max_value,
    )
    extra_clauses: List[str] = []
    if ocid:
        extra_clauses.append("LOWER(t.ocid) LIKE LOWER(?)")
        params.append(f"%{ocid.strip()}%")
    if tender_id:
        extra_clauses.append("LOWER(COALESCE(t.tender_id, '')) LIKE LOWER(?)")
        params.append(f"%{tender_id.strip()}%")
    if title:
        extra_clauses.append("LOWER(t.title) LIKE LOWER(?)")
        params.append(f"%{title.strip()}%")
    if extra_clauses:
        where_sql = (where_sql + " AND " if where_sql else "WHERE ") + " AND ".join(extra_clauses)

    offset = (page - 1) * page_size

    with mgr.connection() as db:
        cnt_row = db.fetchone(
            f"""
            SELECT COUNT(*) AS cnt
            FROM tenders t
            LEFT JOIN procurement_categories c ON c.id = t.category_id
            {where_sql}
            """,
            params,
        )
        total = int(cnt_row["cnt"]) if cnt_row else 0
        rows = db.fetchall(
            f"""
            SELECT
                t.id,
                t.ocid,
                t.tender_id,
                t.title,
                t.buyer_id,
                COALESCE(b.name, 'Unknown') AS buyer_name,
                COALESCE(c.label, 'Unspecified') AS category,
                t.status,
                t.procurement_method,
                t.publication_date,
                t.fiscal_year,
                t.estimated_value,
                t.budget_amount,
                t.currency,
                t.is_valid,
                (SELECT COALESCE(SUM(a.award_value), 0) FROM awards a WHERE a.tender_pk = t.id) AS award_value
            FROM tenders t
            LEFT JOIN buyers b ON b.id = t.buyer_id
            LEFT JOIN procurement_categories c ON c.id = t.category_id
            {where_sql}
            ORDER BY {sort_col} {order_dir}, t.id DESC
            LIMIT ? OFFSET ?
            """,
            params + [page_size, offset],
        )

    total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1
    return {
        "dataset_status": status_info["dataset_status"],
        "items": rows,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
    }


def get_tender_detail(tender_identifier: str, mgr: DatabaseManager = db_manager) -> Optional[Dict[str, Any]]:
    with mgr.connection() as db:
        if tender_identifier.isdigit():
            tender = db.fetchone(
                """
                SELECT
                    t.*, b.name AS buyer_name, b.normalized_name AS buyer_normalized_name,
                    b.external_id AS buyer_external_id,
                    COALESCE(c.label, 'Unspecified') AS category
                FROM tenders t
                LEFT JOIN buyers b ON b.id = t.buyer_id
                LEFT JOIN procurement_categories c ON c.id = t.category_id
                WHERE t.id = ?
                """,
                (int(tender_identifier),),
            )
        else:
            tender = db.fetchone(
                """
                SELECT
                    t.*, b.name AS buyer_name, b.normalized_name AS buyer_normalized_name,
                    b.external_id AS buyer_external_id,
                    COALESCE(c.label, 'Unspecified') AS category
                FROM tenders t
                LEFT JOIN buyers b ON b.id = t.buyer_id
                LEFT JOIN procurement_categories c ON c.id = t.category_id
                WHERE t.ocid = ?
                """,
                (tender_identifier,),
            )
        if not tender:
            return None

        awards = db.fetchall(
            """
            SELECT a.*
            FROM awards a
            WHERE a.tender_pk = ?
            ORDER BY a.award_date DESC, a.id ASC
            """,
            (tender["id"],),
        )
        for awd in awards:
            awd["suppliers"] = db.fetchall(
                """
                SELECT s.id, s.name, s.normalized_name, s.legal_form, asup.allocated_share
                FROM award_suppliers asup
                JOIN suppliers s ON s.id = asup.supplier_id
                WHERE asup.award_pk = ?
                """,
                (awd["id"],),
            )

        anomalies = db.fetchall(
            """
            SELECT id, anomaly_type, observed_value, detection_method, threshold, severity, review_status, explanation
            FROM anomaly_records
            WHERE record_id = ? OR record_id LIKE ?
            """,
            (tender["ocid"], f"{tender['ocid']}::%"),
        )
        tender["awards"] = awards
        tender["anomalies"] = anomalies
        return tender


def list_buyers(
    page: int = 1,
    page_size: int = 25,
    search: Optional[str] = None,
    sort_by: str = "total_award_value",
    sort_dir: str = "desc",
    year: Optional[int] = None,
    mgr: DatabaseManager = db_manager,
) -> Dict[str, Any]:
    status_info = get_dataset_status(mgr)
    page_size = min(max(page_size, 1), 100)
    page = max(page, 1)
    offset = (page - 1) * page_size

    sort_map = {
        "name": "b.name",
        "tender_count": "tender_count",
        "award_count": "award_count",
        "total_estimated_value": "total_estimated_value",
        "total_award_value": "total_award_value",
    }
    sort_col = sort_map.get(sort_by, "total_award_value")
    order_dir = "ASC" if sort_dir.lower() == "asc" else "DESC"

    where_b = "WHERE LOWER(b.name) LIKE LOWER(?)" if search else ""
    b_params = [f"%{search.strip()}%"] if search else []
    yr_filter = "AND t.fiscal_year = ?" if year is not None else ""
    yr_params = [year] if year is not None else []

    with mgr.connection() as db:
        cnt_row = db.fetchone(f"SELECT COUNT(*) AS cnt FROM buyers b {where_b}", b_params)
        total = int(cnt_row["cnt"]) if cnt_row else 0
        rows = db.fetchall(
            f"""
            WITH tender_agg AS (
                SELECT
                    t.buyer_id,
                    COUNT(*) AS tender_count,
                    COALESCE(SUM(t.estimated_value), 0) AS total_estimated_value,
                    COALESCE(SUM(t.budget_amount), 0) AS total_budget_amount
                FROM tenders t
                WHERE t.buyer_id IS NOT NULL {yr_filter}
                GROUP BY t.buyer_id
            ),
            award_agg AS (
                SELECT
                    t.buyer_id,
                    COUNT(a.id) AS award_count,
                    COALESCE(SUM(a.award_value), 0) AS total_award_value
                FROM awards a
                JOIN tenders t ON t.id = a.tender_pk
                WHERE t.buyer_id IS NOT NULL {yr_filter}
                GROUP BY t.buyer_id
            )
            SELECT
                b.id,
                b.name,
                b.normalized_name,
                b.external_id,
                COALESCE(ta.tender_count, 0) AS tender_count,
                COALESCE(aa.award_count, 0) AS award_count,
                COALESCE(ta.total_estimated_value, 0) AS total_estimated_value,
                COALESCE(ta.total_budget_amount, 0) AS total_budget_amount,
                COALESCE(aa.total_award_value, 0) AS total_award_value
            FROM buyers b
            LEFT JOIN tender_agg ta ON ta.buyer_id = b.id
            LEFT JOIN award_agg aa ON aa.buyer_id = b.id
            {where_b}
            ORDER BY {sort_col} {order_dir}, b.id ASC
            LIMIT ? OFFSET ?
            """,
            yr_params + yr_params + b_params + [page_size, offset],
        )

    return {
        "dataset_status": status_info["dataset_status"],
        "items": rows,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, math.ceil(total / page_size)) if total > 0 else 1,
    }


def get_buyer_detail(buyer_id: int, mgr: DatabaseManager = db_manager) -> Optional[Dict[str, Any]]:
    with mgr.connection() as db:
        buyer = db.fetchone("SELECT * FROM buyers WHERE id = ?", (buyer_id,))
        if not buyer:
            return None
        summary = db.fetchone(
            """
            SELECT
                COUNT(*) AS tender_count,
                COALESCE(SUM(estimated_value), 0) AS total_estimated_value,
                COALESCE(SUM(budget_amount), 0) AS total_budget_amount
            FROM tenders WHERE buyer_id = ?
            """,
            (buyer_id,),
        )
        awd_summary = db.fetchone(
            """
            SELECT
                COUNT(a.id) AS award_count,
                COALESCE(SUM(a.award_value), 0) AS total_award_value
            FROM awards a
            JOIN tenders t ON t.id = a.tender_pk
            WHERE t.buyer_id = ?
            """,
            (buyer_id,),
        )
        annual_trends = db.fetchall(
            """
            SELECT
                t.fiscal_year AS year,
                COUNT(DISTINCT t.id) AS tender_count,
                COALESCE(SUM(t.estimated_value), 0) AS estimated_value
            FROM tenders t
            WHERE t.buyer_id = ?
            GROUP BY t.fiscal_year
            ORDER BY t.fiscal_year ASC
            """,
            (buyer_id,),
        )
        categories = db.fetchall(
            """
            SELECT COALESCE(c.label, 'Unspecified') AS category, COUNT(*) AS count
            FROM tenders t
            LEFT JOIN procurement_categories c ON c.id = t.category_id
            WHERE t.buyer_id = ?
            GROUP BY COALESCE(c.label, 'Unspecified')
            ORDER BY count DESC
            """,
            (buyer_id,),
        )
        top_suppliers = db.fetchall(
            """
            SELECT
                s.id AS supplier_id,
                s.name AS supplier_name,
                COUNT(DISTINCT a.id) AS award_count,
                COALESCE(SUM(a.award_value * COALESCE(asup.allocated_share, 1.0)), 0) AS award_value
            FROM awards a
            JOIN tenders t ON t.id = a.tender_pk
            JOIN award_suppliers asup ON asup.award_pk = a.id
            JOIN suppliers s ON s.id = asup.supplier_id
            WHERE t.buyer_id = ?
            GROUP BY s.id, s.name
            ORDER BY award_value DESC
            LIMIT 10
            """,
            (buyer_id,),
        )
    return {
        "buyer": buyer,
        "summary": {**(summary or {}), **(awd_summary or {})},
        "annual_trends": annual_trends,
        "categories": categories,
        "top_suppliers": top_suppliers,
    }


def list_suppliers(
    page: int = 1,
    page_size: int = 25,
    search: Optional[str] = None,
    sort_by: str = "allocated_award_value",
    sort_dir: str = "desc",
    mgr: DatabaseManager = db_manager,
) -> Dict[str, Any]:
    status_info = get_dataset_status(mgr)
    page_size = min(max(page_size, 1), 100)
    page = max(page, 1)
    offset = (page - 1) * page_size

    sort_map = {
        "name": "s.name",
        "legal_form": "s.legal_form",
        "award_count": "award_count",
        "buyer_count": "buyer_count",
        "allocated_award_value": "allocated_award_value",
        "gross_award_value": "gross_award_value",
    }
    sort_col = sort_map.get(sort_by, "allocated_award_value")
    order_dir = "ASC" if sort_dir.lower() == "asc" else "DESC"

    where_s = "WHERE LOWER(s.name) LIKE LOWER(?) OR LOWER(s.normalized_name) LIKE LOWER(?)" if search else ""
    s_params = [f"%{search.strip()}%", f"%{search.strip()}%"] if search else []

    with mgr.connection() as db:
        cnt_row = db.fetchone(f"SELECT COUNT(*) AS cnt FROM suppliers s {where_s}", s_params)
        total = int(cnt_row["cnt"]) if cnt_row else 0
        rows = db.fetchall(
            f"""
            SELECT
                s.id,
                s.name,
                s.normalized_name,
                s.legal_form,
                s.external_id,
                COUNT(DISTINCT a.id) AS award_count,
                COUNT(DISTINCT t.buyer_id) AS buyer_count,
                COALESCE(SUM(a.award_value * COALESCE(asup.allocated_share, 1.0)), 0) AS allocated_award_value,
                COALESCE(SUM(a.award_value), 0) AS gross_award_value
            FROM suppliers s
            LEFT JOIN award_suppliers asup ON asup.supplier_id = s.id
            LEFT JOIN awards a ON a.id = asup.award_pk
            LEFT JOIN tenders t ON t.id = a.tender_pk
            {where_s}
            GROUP BY s.id, s.name, s.normalized_name, s.legal_form, s.external_id
            ORDER BY {sort_col} {order_dir}, s.id ASC
            LIMIT ? OFFSET ?
            """,
            s_params + [page_size, offset],
        )

    return {
        "dataset_status": status_info["dataset_status"],
        "items": rows,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, math.ceil(total / page_size)) if total > 0 else 1,
    }


def get_supplier_detail(supplier_id: int, mgr: DatabaseManager = db_manager) -> Optional[Dict[str, Any]]:
    with mgr.connection() as db:
        supplier = db.fetchone("SELECT * FROM suppliers WHERE id = ?", (supplier_id,))
        if not supplier:
            return None
        summary = db.fetchone(
            """
            SELECT
                COUNT(DISTINCT a.id) AS award_count,
                COUNT(DISTINCT t.buyer_id) AS related_buyer_count,
                COALESCE(SUM(a.award_value * COALESCE(asup.allocated_share, 1.0)), 0) AS allocated_award_value,
                COALESCE(SUM(a.award_value), 0) AS gross_award_value
            FROM award_suppliers asup
            JOIN awards a ON a.id = asup.award_pk
            JOIN tenders t ON t.id = a.tender_pk
            WHERE asup.supplier_id = ?
            """,
            (supplier_id,),
        )
        trends = db.fetchall(
            """
            SELECT
                COALESCE(a.fiscal_year, t.fiscal_year) AS year,
                COUNT(DISTINCT a.id) AS award_count,
                COALESCE(SUM(a.award_value * COALESCE(asup.allocated_share, 1.0)), 0) AS award_value
            FROM award_suppliers asup
            JOIN awards a ON a.id = asup.award_pk
            JOIN tenders t ON t.id = a.tender_pk
            WHERE asup.supplier_id = ?
            GROUP BY COALESCE(a.fiscal_year, t.fiscal_year)
            ORDER BY year ASC
            """,
            (supplier_id,),
        )
        related_buyers = db.fetchall(
            """
            SELECT
                b.id AS buyer_id,
                b.name AS buyer_name,
                COUNT(DISTINCT a.id) AS award_count,
                COALESCE(SUM(a.award_value * COALESCE(asup.allocated_share, 1.0)), 0) AS award_value
            FROM award_suppliers asup
            JOIN awards a ON a.id = asup.award_pk
            JOIN tenders t ON t.id = a.tender_pk
            JOIN buyers b ON b.id = t.buyer_id
            WHERE asup.supplier_id = ?
            GROUP BY b.id, b.name
            ORDER BY award_value DESC
            LIMIT 15
            """,
            (supplier_id,),
        )
        recent_awards = db.fetchall(
            """
            SELECT
                a.id, a.award_uid, a.award_date, a.award_value, a.currency,
                t.ocid, t.title AS tender_title, b.name AS buyer_name
            FROM award_suppliers asup
            JOIN awards a ON a.id = asup.award_pk
            JOIN tenders t ON t.id = a.tender_pk
            LEFT JOIN buyers b ON b.id = t.buyer_id
            WHERE asup.supplier_id = ?
            ORDER BY a.award_date DESC, a.id DESC
            LIMIT 20
            """,
            (supplier_id,),
        )
    return {
        "supplier": supplier,
        "summary": summary or {},
        "trends": trends,
        "related_buyers": related_buyers,
        "recent_awards": recent_awards,
    }


def list_awards(
    page: int = 1,
    page_size: int = 25,
    year: Optional[int] = None,
    currency: Optional[str] = None,
    search: Optional[str] = None,
    mgr: DatabaseManager = db_manager,
) -> Dict[str, Any]:
    status_info = get_dataset_status(mgr)
    page_size = min(max(page_size, 1), 100)
    page = max(page, 1)
    offset = (page - 1) * page_size

    clauses: List[str] = []
    params: List[Any] = []
    if year is not None:
        clauses.append("COALESCE(a.fiscal_year, t.fiscal_year) = ?")
        params.append(year)
    if currency:
        clauses.append("UPPER(a.currency) = UPPER(?)")
        params.append(currency)
    if search:
        q = f"%{search.strip()}%"
        clauses.append("(LOWER(a.award_uid) LIKE LOWER(?) OR LOWER(t.ocid) LIKE LOWER(?) OR LOWER(COALESCE(a.title, t.title)) LIKE LOWER(?))")
        params.extend([q, q, q])
    where_sql = ("WHERE " + " AND ".join(clauses)) if clauses else ""

    with mgr.connection() as db:
        cnt = db.fetchone(
            f"SELECT COUNT(*) AS cnt FROM awards a JOIN tenders t ON t.id = a.tender_pk {where_sql}",
            params,
        )
        total = int(cnt["cnt"]) if cnt else 0
        rows = db.fetchall(
            f"""
            SELECT
                a.id, a.award_uid, a.award_id, a.award_date, a.award_value, a.currency, a.supplier_count,
                t.ocid, t.title AS tender_title, b.name AS buyer_name,
                COALESCE(c.label, 'Unspecified') AS category
            FROM awards a
            JOIN tenders t ON t.id = a.tender_pk
            LEFT JOIN buyers b ON b.id = t.buyer_id
            LEFT JOIN procurement_categories c ON c.id = t.category_id
            {where_sql}
            ORDER BY a.award_date DESC, a.id DESC
            LIMIT ? OFFSET ?
            """,
            params + [page_size, offset],
        )

    return {
        "dataset_status": status_info["dataset_status"],
        "items": rows,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, math.ceil(total / page_size)) if total > 0 else 1,
    }


def get_award_analytics(
    year: Optional[int] = None,
    category: Optional[str] = None,
    currency: Optional[str] = None,
    mgr: DatabaseManager = db_manager,
) -> Dict[str, Any]:
    status_info = get_dataset_status(mgr)
    if status_info["dataset_status"] == "not_loaded":
        return {"dataset_status": "not_loaded", "summary": {}, "currency_breakdown": [], "annual": [], "by_category": [], "by_buyer": [], "by_supplier": [], "histogram": []}

    where_sql, params, _ = _build_tender_filters(year=year, category=category, currency=currency)
    with mgr.connection() as db:
        curr_rows = db.fetchall(
            f"""
            SELECT a.currency, COUNT(*) AS award_count, COALESCE(SUM(a.award_value), 0) AS total_award_value
            FROM awards a
            JOIN tenders t ON t.id = a.tender_pk
            LEFT JOIN procurement_categories c ON c.id = t.category_id
            {where_sql}
            GROUP BY a.currency
            ORDER BY award_count DESC
            """,
            params,
        )
        primary_curr = currency or (curr_rows[0]["currency"] if curr_rows else "IDR")
        curr_clause = (where_sql + " AND a.currency = ?") if where_sql else "WHERE a.currency = ?"

        vals_rows = db.fetchall(
            f"""
            SELECT a.award_value
            FROM awards a
            JOIN tenders t ON t.id = a.tender_pk
            LEFT JOIN procurement_categories c ON c.id = t.category_id
            {curr_clause} AND a.award_value IS NOT NULL
            """,
            params + [primary_curr],
        )
        vals = [float(r["award_value"]) for r in vals_rows]
        if vals:
            arr = np.array(vals, dtype=np.float64)
            summary = {
                "currency": primary_curr,
                "award_count": len(vals),
                "total_award_value": round(float(np.sum(arr)), 2),
                "average_award_value": round(float(np.mean(arr)), 2),
                "median_award_value": round(float(np.median(arr)), 2),
                "min_award_value": round(float(np.min(arr)), 2),
                "max_award_value": round(float(np.max(arr)), 2),
            }
        else:
            summary = {
                "currency": primary_curr,
                "award_count": 0,
                "total_award_value": 0.0,
                "average_award_value": 0.0,
                "median_award_value": 0.0,
                "min_award_value": 0.0,
                "max_award_value": 0.0,
            }

        annual = db.fetchall(
            f"""
            SELECT COALESCE(a.fiscal_year, t.fiscal_year) AS year, COUNT(*) AS award_count,
                   COALESCE(SUM(a.award_value), 0) AS total_award_value
            FROM awards a
            JOIN tenders t ON t.id = a.tender_pk
            LEFT JOIN procurement_categories c ON c.id = t.category_id
            {curr_clause}
            GROUP BY COALESCE(a.fiscal_year, t.fiscal_year)
            ORDER BY year ASC
            """,
            params + [primary_curr],
        )
        by_category = db.fetchall(
            f"""
            SELECT COALESCE(c.label, 'Unspecified') AS category, COUNT(*) AS award_count,
                   COALESCE(SUM(a.award_value), 0) AS total_award_value
            FROM awards a
            JOIN tenders t ON t.id = a.tender_pk
            LEFT JOIN procurement_categories c ON c.id = t.category_id
            {curr_clause}
            GROUP BY COALESCE(c.label, 'Unspecified')
            ORDER BY total_award_value DESC
            """,
            params + [primary_curr],
        )
        by_buyer = db.fetchall(
            f"""
            SELECT b.id AS buyer_id, b.name AS buyer_name, COUNT(*) AS award_count,
                   COALESCE(SUM(a.award_value), 0) AS total_award_value
            FROM awards a
            JOIN tenders t ON t.id = a.tender_pk
            JOIN buyers b ON b.id = t.buyer_id
            LEFT JOIN procurement_categories c ON c.id = t.category_id
            {curr_clause}
            GROUP BY b.id, b.name
            ORDER BY total_award_value DESC
            LIMIT 15
            """,
            params + [primary_curr],
        )
        by_supplier = db.fetchall(
            f"""
            SELECT s.id AS supplier_id, s.name AS supplier_name, COUNT(DISTINCT a.id) AS award_count,
                   COALESCE(SUM(a.award_value * COALESCE(asup.allocated_share, 1.0)), 0) AS allocated_award_value,
                   COALESCE(SUM(a.award_value), 0) AS gross_award_value
            FROM award_suppliers asup
            JOIN suppliers s ON s.id = asup.supplier_id
            JOIN awards a ON a.id = asup.award_pk
            JOIN tenders t ON t.id = a.tender_pk
            LEFT JOIN procurement_categories c ON c.id = t.category_id
            {curr_clause}
            GROUP BY s.id, s.name
            ORDER BY allocated_award_value DESC
            LIMIT 15
            """,
            params + [primary_curr],
        )

    return {
        "dataset_status": "ready",
        "summary": summary,
        "currency_breakdown": curr_rows,
        "annual": annual,
        "by_category": by_category,
        "by_buyer": by_buyer,
        "by_supplier": by_supplier,
        "histogram": _compute_value_histogram([v for v in vals if v > 0], primary_curr),
    }


def get_budget_analytics(
    year: Optional[int] = None,
    category: Optional[str] = None,
    currency: Optional[str] = None,
    mgr: DatabaseManager = db_manager,
) -> Dict[str, Any]:
    """Compare Estimated Tender Value vs Budget Amount vs Award Value without mixing definitions."""
    status_info = get_dataset_status(mgr)
    if status_info["dataset_status"] == "not_loaded":
        return {"dataset_status": "not_loaded", "summary": {}, "by_year": [], "by_category": [], "by_buyer": []}

    target_curr = currency or "IDR"
    where_sql, params, _ = _build_tender_filters(year=year, category=category, currency=target_curr)

    with mgr.connection() as db:
        # Tender-level estimates and budgets aggregated separately from award sums
        sum_row = db.fetchone(
            f"""
            WITH filtered_tenders AS (
                SELECT t.id, t.estimated_value, t.budget_amount
                FROM tenders t
                LEFT JOIN procurement_categories c ON c.id = t.category_id
                {where_sql}
            ),
            tender_awards AS (
                SELECT ft.id AS tender_pk, COALESCE(SUM(a.award_value), 0) AS award_value
                FROM filtered_tenders ft
                LEFT JOIN awards a ON a.tender_pk = ft.id AND a.currency = ?
                GROUP BY ft.id
            )
            SELECT
                COUNT(*) AS tender_count,
                COALESCE(SUM(ft.estimated_value), 0) AS total_estimated_value,
                COALESCE(SUM(ft.budget_amount), 0) AS total_budget_amount,
                COALESCE(SUM(ta.award_value), 0) AS total_award_value
            FROM filtered_tenders ft
            LEFT JOIN tender_awards ta ON ta.tender_pk = ft.id
            """,
            params + [target_curr],
        ) or {}

        est = float(sum_row.get("total_estimated_value") or 0)
        bgt = float(sum_row.get("total_budget_amount") or 0)
        awd = float(sum_row.get("total_award_value") or 0)

        diff_awd_est = awd - est
        pct_awd_est = round((diff_awd_est / est) * 100.0, 2) if est > 0 else 0.0
        diff_awd_bgt = awd - bgt
        pct_awd_bgt = round((diff_awd_bgt / bgt) * 100.0, 2) if bgt > 0 else 0.0

        by_year = db.fetchall(
            f"""
            WITH filtered_tenders AS (
                SELECT t.id, t.fiscal_year, t.estimated_value, t.budget_amount
                FROM tenders t
                LEFT JOIN procurement_categories c ON c.id = t.category_id
                {where_sql}
            ),
            tender_awards AS (
                SELECT ft.id AS tender_pk, COALESCE(SUM(a.award_value), 0) AS award_value
                FROM filtered_tenders ft
                LEFT JOIN awards a ON a.tender_pk = ft.id AND a.currency = ?
                GROUP BY ft.id
            )
            SELECT
                ft.fiscal_year AS year,
                COALESCE(SUM(ft.estimated_value), 0) AS estimated_value,
                COALESCE(SUM(ft.budget_amount), 0) AS budget_amount,
                COALESCE(SUM(ta.award_value), 0) AS award_value
            FROM filtered_tenders ft
            LEFT JOIN tender_awards ta ON ta.tender_pk = ft.id
            GROUP BY ft.fiscal_year
            ORDER BY ft.fiscal_year ASC
            """,
            params + [target_curr],
        )

        by_category = db.fetchall(
            f"""
            WITH filtered_tenders AS (
                SELECT t.id, COALESCE(c.label, 'Unspecified') AS category, t.estimated_value, t.budget_amount
                FROM tenders t
                LEFT JOIN procurement_categories c ON c.id = t.category_id
                {where_sql}
            ),
            tender_awards AS (
                SELECT ft.id AS tender_pk, COALESCE(SUM(a.award_value), 0) AS award_value
                FROM filtered_tenders ft
                LEFT JOIN awards a ON a.tender_pk = ft.id AND a.currency = ?
                GROUP BY ft.id
            )
            SELECT
                ft.category,
                COALESCE(SUM(ft.estimated_value), 0) AS estimated_value,
                COALESCE(SUM(ft.budget_amount), 0) AS budget_amount,
                COALESCE(SUM(ta.award_value), 0) AS award_value
            FROM filtered_tenders ft
            LEFT JOIN tender_awards ta ON ta.tender_pk = ft.id
            GROUP BY ft.category
            ORDER BY estimated_value DESC
            """,
            params + [target_curr],
        )

        by_buyer = db.fetchall(
            f"""
            WITH filtered_tenders AS (
                SELECT t.id, t.buyer_id, t.estimated_value, t.budget_amount
                FROM tenders t
                LEFT JOIN procurement_categories c ON c.id = t.category_id
                {where_sql}
            ),
            tender_awards AS (
                SELECT ft.id AS tender_pk, COALESCE(SUM(a.award_value), 0) AS award_value
                FROM filtered_tenders ft
                LEFT JOIN awards a ON a.tender_pk = ft.id AND a.currency = ?
                GROUP BY ft.id
            )
            SELECT
                b.id AS buyer_id,
                b.name AS buyer_name,
                COALESCE(SUM(ft.estimated_value), 0) AS estimated_value,
                COALESCE(SUM(ft.budget_amount), 0) AS budget_amount,
                COALESCE(SUM(ta.award_value), 0) AS award_value
            FROM filtered_tenders ft
            JOIN buyers b ON b.id = ft.buyer_id
            LEFT JOIN tender_awards ta ON ta.tender_pk = ft.id
            GROUP BY b.id, b.name
            ORDER BY estimated_value DESC
            LIMIT 15
            """,
            params + [target_curr],
        )

    for grp in (by_year, by_category, by_buyer):
        for row in grp:
            r_est = float(row["estimated_value"] or 0)
            r_awd = float(row["award_value"] or 0)
            row["variance_vs_estimated"] = round(r_awd - r_est, 2)
            row["variance_pct_vs_estimated"] = round(((r_awd - r_est) / r_est) * 100.0, 2) if r_est > 0 else 0.0

    return {
        "dataset_status": "ready",
        "summary": {
            "currency": target_curr,
            "tender_count": int(sum_row.get("tender_count") or 0),
            "total_estimated_value": round(est, 2),
            "total_budget_amount": round(bgt, 2),
            "total_award_value": round(awd, 2),
            "variance_award_vs_estimated": round(diff_awd_est, 2),
            "variance_pct_vs_estimated": pct_awd_est,
            "variance_award_vs_budget": round(diff_awd_bgt, 2),
            "variance_pct_vs_budget": pct_awd_bgt,
        },
        "by_year": by_year,
        "by_category": by_category,
        "by_buyer": by_buyer,
    }


def get_data_quality(mgr: DatabaseManager = db_manager) -> Dict[str, Any]:
    status_info = get_dataset_status(mgr)
    with mgr.connection() as db:
        latest = db.fetchone("SELECT * FROM data_quality_reports ORDER BY id DESC LIMIT 1")
        history = db.fetchall(
            """
            SELECT r.id, r.total_records, r.valid_records, r.invalid_records,
                   r.quality_score, r.missing_values_pct, r.duplicate_pct, r.created_at,
                   j.filename
            FROM data_quality_reports r
            LEFT JOIN import_jobs j ON j.id = r.import_job_id
            ORDER BY r.id DESC
            LIMIT 10
            """
        )
        flagged_samples = db.fetchall(
            """
            SELECT ocid, title, status, publication_date, estimated_value, currency, quality_flags
            FROM tenders
            WHERE is_valid = 0 OR quality_flags IS NOT NULL
            ORDER BY id DESC
            LIMIT 25
            """
        )
    if latest and latest.get("issue_breakdown"):
        try:
            latest["issue_breakdown"] = json.loads(latest["issue_breakdown"])
        except Exception:
            pass
    return {
        "dataset_status": status_info["dataset_status"],
        "latest_report": latest,
        "history": history,
        "flagged_samples": flagged_samples,
    }


def list_anomalies(
    page: int = 1,
    page_size: int = 25,
    severity: Optional[str] = None,
    anomaly_type: Optional[str] = None,
    review_status: Optional[str] = None,
    mgr: DatabaseManager = db_manager,
) -> Dict[str, Any]:
    status_info = get_dataset_status(mgr)
    page_size = min(max(page_size, 1), 100)
    page = max(page, 1)
    offset = (page - 1) * page_size

    clauses: List[str] = []
    params: List[Any] = []
    if severity:
        clauses.append("LOWER(severity) = LOWER(?)")
        params.append(severity)
    if anomaly_type:
        clauses.append("LOWER(anomaly_type) = LOWER(?)")
        params.append(anomaly_type)
    if review_status:
        clauses.append("LOWER(review_status) = LOWER(?)")
        params.append(review_status)
    where_sql = ("WHERE " + " AND ".join(clauses)) if clauses else ""

    with mgr.connection() as db:
        cnt = db.fetchone(f"SELECT COUNT(*) AS cnt FROM anomaly_records {where_sql}", params)
        total = int(cnt["cnt"]) if cnt else 0
        items = db.fetchall(
            f"""
            SELECT * FROM anomaly_records
            {where_sql}
            ORDER BY CASE severity WHEN 'High' THEN 1 WHEN 'Medium' THEN 2 ELSE 3 END, id DESC
            LIMIT ? OFFSET ?
            """,
            params + [page_size, offset],
        )
        summary_by_severity = db.fetchall(
            "SELECT severity, COUNT(*) AS count FROM anomaly_records GROUP BY severity"
        )
        summary_by_type = db.fetchall(
            "SELECT anomaly_type, COUNT(*) AS count FROM anomaly_records GROUP BY anomaly_type ORDER BY count DESC"
        )

    return {
        "dataset_status": status_info["dataset_status"],
        "disclaimer": "Statistical anomalies indicate records recommended for further audit review and are NOT proof of corruption or fraud.",
        "summary_by_severity": summary_by_severity,
        "summary_by_type": summary_by_type,
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, math.ceil(total / page_size)) if total > 0 else 1,
    }


def update_anomaly_status(anomaly_id: int, review_status: str, mgr: DatabaseManager = db_manager) -> Optional[Dict[str, Any]]:
    with mgr.transaction() as db:
        db.execute("UPDATE anomaly_records SET review_status = ? WHERE id = ?", (review_status, anomaly_id))
        return db.fetchone("SELECT * FROM anomaly_records WHERE id = ?", (anomaly_id,))


def list_imports(mgr: DatabaseManager = db_manager) -> List[Dict[str, Any]]:
    with mgr.connection() as db:
        rows = db.fetchall("SELECT * FROM import_jobs ORDER BY id DESC LIMIT 50")
    for r in rows:
        for field in ("detected_columns", "column_mapping"):
            if r.get(field):
                try:
                    r[field] = json.loads(r[field])
                except Exception:
                    pass
    return rows


def get_import_job(job_uuid: str, mgr: DatabaseManager = db_manager) -> Optional[Dict[str, Any]]:
    with mgr.connection() as db:
        row = db.fetchone("SELECT * FROM import_jobs WHERE job_uuid = ?", (job_uuid,))
    if not row:
        return None
    for field in ("detected_columns", "column_mapping"):
        if row.get(field):
            try:
                row[field] = json.loads(row[field])
            except Exception:
                pass
    return row
