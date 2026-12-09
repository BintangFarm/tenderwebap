"""FastAPI v1 REST API endpoints for OpenTender Analytics Platform."""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any, Dict, List, Optional

import psutil
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status

from app.core.config import settings
from app.core.database import db_manager
from app.core.security import (
    detect_archive_format,
    require_admin_access,
    sanitize_upload_filename,
)
from app.repositories import analytics_repo
from app.schemas.api import AnomalyReviewUpdate, HealthResponse
from app.services.etl import (
    create_import_job,
    inspect_dataset_preview,
    submit_etl_job,
)

router = APIRouter(prefix=settings.api_v1_prefix)


@router.get("/health", response_model=HealthResponse, tags=["System"])
def health_check() -> Dict[str, Any]:
    info = db_manager.engine_info()
    ds = analytics_repo.get_dataset_status()
    return {
        "status": "ok",
        "app_name": settings.app_name,
        "engine": info["engine"],
        "version": info["version"],
        "dataset_status": ds["dataset_status"],
        "total_tenders": ds["total_tenders"],
        "total_awards": ds["total_awards"],
        "fallback_reason": info.get("fallback_reason"),
    }


@router.get("/settings/status", tags=["System"])
def system_status() -> Dict[str, Any]:
    info = db_manager.engine_info()
    ds = analytics_repo.get_dataset_status()
    proc = psutil.Process(os.getpid())
    mem_mb = round(proc.memory_info().rss / (1024 * 1024), 2)
    cpu_pct = psutil.cpu_percent(interval=0.05)

    sample_explain = db_manager.explain_query(
        """
        SELECT t.id, t.ocid, t.title, t.status, t.publication_date, t.estimated_value
        FROM tenders t
        WHERE t.fiscal_year = ?
        ORDER BY t.publication_date DESC
        LIMIT 25
        """,
        (2024,),
    )

    raw_files = [
        {
            "filename": p.name,
            "size_bytes": p.stat().st_size,
        }
        for p in sorted(settings.raw_dir.glob("*"))
        if p.is_file()
    ]
    processed_files = [
        {
            "filename": p.name,
            "size_bytes": p.stat().st_size,
        }
        for p in sorted(settings.processed_dir.glob("*"))
        if p.is_file()
    ]

    return {
        "database": info,
        "dataset": ds,
        "telemetry": {
            "process_ram_mb": mem_mb,
            "system_cpu_percent": cpu_pct,
            "etl_chunk_size": settings.etl_chunk_size,
            "max_upload_size_mb": settings.max_upload_size_bytes // (1024 * 1024),
        },
        "query_plan_sample": sample_explain,
        "storage": {
            "raw_files": raw_files,
            "processed_files": processed_files,
        },
    }


@router.get("/overview", tags=["Analytics"])
def get_overview(
    year: Optional[int] = Query(default=None),
    category: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    buyer_id: Optional[int] = Query(default=None),
    buyer: Optional[str] = Query(default=None),
    supplier_id: Optional[int] = Query(default=None),
    supplier: Optional[str] = Query(default=None),
    currency: Optional[str] = Query(default=None),
) -> Dict[str, Any]:
    return analytics_repo.get_overview_data(
        year=year,
        category=category,
        status=status_filter,
        buyer_id=buyer_id,
        buyer_query=buyer,
        supplier_id=supplier_id,
        supplier_query=supplier,
        currency=currency,
    )


@router.get("/tenders", tags=["Tenders"])
def get_tenders(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    sort_by: str = Query(default="publication_date"),
    sort_dir: str = Query(default="desc"),
    year: Optional[int] = Query(default=None),
    category: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    buyer_id: Optional[int] = Query(default=None),
    buyer: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    ocid: Optional[str] = Query(default=None),
    tender_id: Optional[str] = Query(default=None),
    title: Optional[str] = Query(default=None),
    min_value: Optional[float] = Query(default=None),
    max_value: Optional[float] = Query(default=None),
) -> Dict[str, Any]:
    return analytics_repo.list_tenders(
        page=page,
        page_size=page_size,
        sort_by=sort_by,
        sort_dir=sort_dir,
        year=year,
        category=category,
        status=status_filter,
        buyer_id=buyer_id,
        buyer_query=buyer,
        search=search,
        ocid=ocid,
        tender_id=tender_id,
        title=title,
        min_value=min_value,
        max_value=max_value,
    )


@router.get("/tenders/{tender_ref}", tags=["Tenders"])
def get_tender_by_id(tender_ref: str) -> Dict[str, Any]:
    detail = analytics_repo.get_tender_detail(tender_ref)
    if not detail:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tender not found")
    return detail


@router.get("/buyers", tags=["Buyers"])
def get_buyers(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    search: Optional[str] = Query(default=None),
    sort_by: str = Query(default="total_award_value"),
    sort_dir: str = Query(default="desc"),
    year: Optional[int] = Query(default=None),
) -> Dict[str, Any]:
    return analytics_repo.list_buyers(
        page=page,
        page_size=page_size,
        search=search,
        sort_by=sort_by,
        sort_dir=sort_dir,
        year=year,
    )


@router.get("/buyers/compare", tags=["Buyers"])
def compare_buyers(ids: str = Query(..., description="Comma-separated buyer IDs")) -> Dict[str, Any]:
    try:
        buyer_ids = [int(x.strip()) for x in ids.split(",") if x.strip()][:5]
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid buyer IDs") from exc
    results: List[Dict[str, Any]] = []
    for bid in buyer_ids:
        detail = analytics_repo.get_buyer_detail(bid)
        if detail:
            results.append(detail)
    return {"items": results}


@router.get("/buyers/{buyer_id}", tags=["Buyers"])
def get_buyer_by_id(buyer_id: int) -> Dict[str, Any]:
    detail = analytics_repo.get_buyer_detail(buyer_id)
    if not detail:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Buyer not found")
    return detail


@router.get("/suppliers", tags=["Suppliers"])
def get_suppliers(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    search: Optional[str] = Query(default=None),
    sort_by: str = Query(default="allocated_award_value"),
    sort_dir: str = Query(default="desc"),
) -> Dict[str, Any]:
    return analytics_repo.list_suppliers(
        page=page,
        page_size=page_size,
        search=search,
        sort_by=sort_by,
        sort_dir=sort_dir,
    )


@router.get("/suppliers/{supplier_id}", tags=["Suppliers"])
def get_supplier_by_id(supplier_id: int) -> Dict[str, Any]:
    detail = analytics_repo.get_supplier_detail(supplier_id)
    if not detail:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Supplier not found")
    return detail


@router.get("/awards", tags=["Awards"])
def get_awards(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    year: Optional[int] = Query(default=None),
    currency: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
) -> Dict[str, Any]:
    return analytics_repo.list_awards(
        page=page,
        page_size=page_size,
        year=year,
        currency=currency,
        search=search,
    )


@router.get("/analytics/trends", tags=["Analytics"])
def analytics_trends(
    year: Optional[int] = Query(default=None),
    category: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    currency: Optional[str] = Query(default=None),
) -> Dict[str, Any]:
    ov = analytics_repo.get_overview_data(
        year=year,
        category=category,
        status=status_filter,
        currency=currency,
    )
    return {
        "dataset_status": ov["dataset_status"],
        "annual_tender_trends": ov["annual_tender_trends"],
        "annual_award_value": ov["annual_award_value"],
    }


@router.get("/analytics/categories", tags=["Analytics"])
def analytics_categories(
    year: Optional[int] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    currency: Optional[str] = Query(default=None),
) -> Dict[str, Any]:
    ov = analytics_repo.get_overview_data(year=year, status=status_filter, currency=currency)
    awd = analytics_repo.get_award_analytics(year=year, currency=currency)
    return {
        "dataset_status": ov["dataset_status"],
        "category_distribution": ov["category_distribution"],
        "status_distribution": ov["status_distribution"],
        "awards_by_category": awd.get("by_category", []),
    }


@router.get("/analytics/awards", tags=["Analytics"])
def analytics_awards(
    year: Optional[int] = Query(default=None),
    category: Optional[str] = Query(default=None),
    currency: Optional[str] = Query(default=None),
) -> Dict[str, Any]:
    return analytics_repo.get_award_analytics(year=year, category=category, currency=currency)


@router.get("/analytics/buyers", tags=["Analytics"])
def analytics_buyers(
    year: Optional[int] = Query(default=None),
    sort_by: str = Query(default="total_award_value"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    search: Optional[str] = Query(default=None),
) -> Dict[str, Any]:
    by_val = analytics_repo.list_buyers(page=1, page_size=10, sort_by="total_award_value", year=year)
    by_cnt = analytics_repo.list_buyers(page=1, page_size=10, sort_by="tender_count", year=year)
    table = analytics_repo.list_buyers(
        page=page, page_size=page_size, sort_by=sort_by, year=year, search=search
    )
    return {
        "dataset_status": table["dataset_status"],
        "total_buyers": table["total"],
        "top_by_value": by_val["items"],
        "top_by_count": by_cnt["items"],
        "table": table,
    }


@router.get("/analytics/suppliers", tags=["Analytics"])
def analytics_suppliers(
    sort_by: str = Query(default="allocated_award_value"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    search: Optional[str] = Query(default=None),
) -> Dict[str, Any]:
    top_suppliers = analytics_repo.list_suppliers(
        page=1, page_size=10, sort_by="allocated_award_value"
    )
    table = analytics_repo.list_suppliers(
        page=page, page_size=page_size, sort_by=sort_by, search=search
    )
    with db_manager.connection() as db:
        tot_awd_row = db.fetchone("SELECT COUNT(*) AS cnt FROM awards")
        tot_awd = int(tot_awd_row["cnt"]) if tot_awd_row else 0
    top5_awards = sum(int(s.get("award_count") or 0) for s in top_suppliers["items"][:5])
    concentration_top5_pct = round((top5_awards / tot_awd) * 100.0, 2) if tot_awd > 0 else 0.0

    return {
        "dataset_status": table["dataset_status"],
        "total_unique_suppliers": table["total"],
        "top5_award_share_pct": concentration_top5_pct,
        "top_suppliers": top_suppliers["items"],
        "table": table,
    }


@router.get("/analytics/budget", tags=["Analytics"])
def analytics_budget(
    year: Optional[int] = Query(default=None),
    category: Optional[str] = Query(default=None),
    currency: Optional[str] = Query(default=None),
) -> Dict[str, Any]:
    return analytics_repo.get_budget_analytics(year=year, category=category, currency=currency)


@router.get("/data-quality", tags=["Data Quality"])
def data_quality() -> Dict[str, Any]:
    return analytics_repo.get_data_quality()


@router.get("/anomalies", tags=["Anomaly Monitoring"])
def get_anomalies(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    severity: Optional[str] = Query(default=None),
    anomaly_type: Optional[str] = Query(default=None),
    review_status: Optional[str] = Query(default=None),
) -> Dict[str, Any]:
    return analytics_repo.list_anomalies(
        page=page,
        page_size=page_size,
        severity=severity,
        anomaly_type=anomaly_type,
        review_status=review_status,
    )


@router.patch("/anomalies/{anomaly_id}", tags=["Anomaly Monitoring"], dependencies=[Depends(require_admin_access)])
def update_anomaly_review(anomaly_id: int, payload: AnomalyReviewUpdate) -> Dict[str, Any]:
    updated = analytics_repo.update_anomaly_status(anomaly_id, payload.review_status)
    if not updated:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Anomaly record not found")
    return updated


@router.get("/imports", tags=["Data Management"])
def list_import_jobs() -> Dict[str, Any]:
    return {"items": analytics_repo.list_imports()}


@router.post("/imports/preview", tags=["Data Management"], dependencies=[Depends(require_admin_access)])
async def preview_dataset_upload(file: UploadFile = File(...)) -> Dict[str, Any]:
    if not file.filename:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Filename is required")
    safe_name = sanitize_upload_filename(file.filename)
    target = settings.raw_dir / f"preview_{safe_name}"

    written = 0
    with open(target, "wb") as out:
        while True:
            chunk = await file.read(1024 * 1024)
            if not chunk:
                break
            written += len(chunk)
            if written > settings.max_upload_size_bytes:
                out.close()
                target.unlink(missing_ok=True)
                raise HTTPException(
                    status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                    detail="Uploaded file exceeds MAX_UPLOAD_SIZE_MB limit",
                )
            out.write(chunk)

    try:
        preview = inspect_dataset_preview(target, preview_rows=20)
        preview["saved_raw_path"] = target.name
        preview["file_size_bytes"] = written
        return preview
    except Exception as exc:
        target.unlink(missing_ok=True)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Failed to inspect dataset: {exc}",
        ) from exc


@router.post(
    "/imports",
    status_code=status.HTTP_202_ACCEPTED,
    tags=["Data Management"],
    dependencies=[Depends(require_admin_access)],
)
async def start_dataset_import(
    file: Optional[UploadFile] = File(default=None),
    raw_filename: Optional[str] = Form(default=None),
    column_mapping_json: Optional[str] = Form(default=None),
) -> Dict[str, Any]:
    """Accept uploaded dataset or existing file in data/raw/ and start background ETL job."""
    target_path: Optional[Path] = None
    safe_name: str = ""
    file_size = 0

    if file is not None and file.filename:
        safe_name = sanitize_upload_filename(file.filename)
        target_path = settings.raw_dir / safe_name
        with open(target_path, "wb") as out:
            while True:
                chunk = await file.read(1024 * 1024)
                if not chunk:
                    break
                file_size += len(chunk)
                if file_size > settings.max_upload_size_bytes:
                    out.close()
                    target_path.unlink(missing_ok=True)
                    raise HTTPException(
                        status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                        detail="Uploaded file exceeds MAX_UPLOAD_SIZE_MB limit",
                    )
                out.write(chunk)
    elif raw_filename:
        safe_name = sanitize_upload_filename(raw_filename)
        candidate = (settings.raw_dir / safe_name).resolve()
        if not str(candidate).startswith(str(settings.raw_dir.resolve())) or not candidate.exists():
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Raw file not found in data/raw")
        target_path = candidate
        file_size = candidate.stat().st_size
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide either a multipart file upload or raw_filename from data/raw.",
        )

    fmt = detect_archive_format(safe_name)
    preview = inspect_dataset_preview(target_path, preview_rows=10)
    mapping = preview["suggested_mapping"]
    if column_mapping_json:
        try:
            custom_map = json.loads(column_mapping_json)
            if isinstance(custom_map, dict):
                mapping.update(custom_map)
        except json.JSONDecodeError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid column_mapping_json") from exc

    job = create_import_job(
        db_mgr=db_manager,
        filename=safe_name,
        file_size_bytes=file_size,
        file_format=fmt,
        detected_columns=preview["columns"],
        column_mapping=mapping,
    )
    submit_etl_job(job["job_uuid"], target_path, mapping)
    return job


@router.get("/imports/{job_id}", tags=["Data Management"])
def get_import_status(job_id: str) -> Dict[str, Any]:
    job = analytics_repo.get_import_job(job_id)
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Import job not found")
    return job
