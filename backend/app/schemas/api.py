"""Pydantic response and request schemas for OpenTender Analytics API."""

from __future__ import annotations

from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    status: str
    app_name: str
    engine: str
    version: str
    dataset_status: str
    total_tenders: int
    total_awards: int
    fallback_reason: Optional[str] = None


class FilterOptions(BaseModel):
    years: List[int] = Field(default_factory=list)
    categories: List[str] = Field(default_factory=list)
    statuses: List[str] = Field(default_factory=list)
    currencies: List[str] = Field(default_factory=list)


class OverviewKPIs(BaseModel):
    total_tender_processes: int
    total_awards: int
    total_buyers: int
    total_suppliers: int
    total_award_value: float
    primary_currency: str
    completed_tender_percentage: float
    currency_breakdown: List[Dict[str, Any]] = Field(default_factory=list)


class OverviewResponse(BaseModel):
    dataset_status: str
    kpis: OverviewKPIs
    annual_tender_trends: List[Dict[str, Any]]
    annual_award_value: List[Dict[str, Any]]
    status_distribution: List[Dict[str, Any]]
    category_distribution: List[Dict[str, Any]]
    top_buyers: List[Dict[str, Any]]
    top_suppliers: List[Dict[str, Any]]
    award_value_distribution: List[Dict[str, Any]]
    recent_tenders: List[Dict[str, Any]]
    filter_options: FilterOptions


class PaginatedResponse(BaseModel):
    dataset_status: str
    items: List[Dict[str, Any]]
    total: int
    page: int
    page_size: int
    total_pages: int


class AnomalyReviewUpdate(BaseModel):
    review_status: str = Field(..., pattern="^(Pending Review|Under Investigation|Explained|Dismissed)$")
