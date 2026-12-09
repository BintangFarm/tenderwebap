"""SQLAlchemy 2.0 ORM definitions for OpenTender Analytics Platform."""

from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from typing import Optional

from sqlalchemy import (
    BigInteger,
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


class ProcurementCategory(Base):
    __tablename__ = "procurement_categories"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    label: Mapped[str] = mapped_column(String(128), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)


class Buyer(Base):
    __tablename__ = "buyers"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    buyer_key: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    external_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    normalized_name: Mapped[str] = mapped_column(Text, nullable=False, index=True)
    level: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.current_timestamp(), nullable=False
    )


class Supplier(Base):
    __tablename__ = "suppliers"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    supplier_key: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    external_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    normalized_name: Mapped[str] = mapped_column(Text, nullable=False, index=True)
    legal_form: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.current_timestamp(), nullable=False
    )


class ImportJob(Base):
    __tablename__ = "import_jobs"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    job_uuid: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    filename: Mapped[str] = mapped_column(Text, nullable=False)
    file_format: Mapped[str] = mapped_column(String(32), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="queued", nullable=False)
    progress_pct: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    stage: Mapped[str] = mapped_column(String(64), default="queued", nullable=False)
    detected_columns: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    column_mapping: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    total_rows: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    valid_rows: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    invalid_rows: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    duplicate_rows: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    inserted_tenders: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    inserted_awards: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    parquet_path: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    error_log: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    started_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.current_timestamp(), nullable=False
    )


class Tender(Base):
    __tablename__ = "tenders"
    __table_args__ = (
        Index("idx_tenders_filter_combo", "fiscal_year", "category_id", "status", "buyer_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    ocid: Mapped[str] = mapped_column(String(128), unique=True, nullable=False)
    tender_id: Mapped[Optional[str]] = mapped_column(String(128), index=True, nullable=True)
    title: Mapped[str] = mapped_column(Text, nullable=False)
    buyer_id: Mapped[Optional[int]] = mapped_column(
        BigInteger, ForeignKey("buyers.id"), index=True, nullable=True
    )
    category_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("procurement_categories.id"), index=True, nullable=True
    )
    status: Mapped[str] = mapped_column(String(64), default="unknown", index=True, nullable=False)
    procurement_method: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    publication_date: Mapped[Optional[date]] = mapped_column(Date, index=True, nullable=True)
    fiscal_year: Mapped[Optional[int]] = mapped_column(Integer, index=True, nullable=True)
    estimated_value: Mapped[Optional[Decimal]] = mapped_column(
        Numeric(20, 2), index=True, nullable=True
    )
    budget_amount: Mapped[Optional[Decimal]] = mapped_column(Numeric(20, 2), nullable=True)
    currency: Mapped[str] = mapped_column(String(10), default="IDR", nullable=False)
    source_import_id: Mapped[Optional[int]] = mapped_column(
        BigInteger, ForeignKey("import_jobs.id"), nullable=True
    )
    is_valid: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    quality_flags: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.current_timestamp(), nullable=False
    )

    awards: Mapped[list["Award"]] = relationship(back_populates="tender", cascade="all, delete-orphan")


class Award(Base):
    __tablename__ = "awards"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    award_uid: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    award_id: Mapped[Optional[str]] = mapped_column(String(128), index=True, nullable=True)
    tender_pk: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("tenders.id", ondelete="CASCADE"), index=True, nullable=False
    )
    title: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    status: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    award_date: Mapped[Optional[date]] = mapped_column(Date, index=True, nullable=True)
    fiscal_year: Mapped[Optional[int]] = mapped_column(Integer, index=True, nullable=True)
    award_value: Mapped[Optional[Decimal]] = mapped_column(
        Numeric(20, 2), index=True, nullable=True
    )
    currency: Mapped[str] = mapped_column(String(10), default="IDR", index=True, nullable=False)
    supplier_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    source_import_id: Mapped[Optional[int]] = mapped_column(
        BigInteger, ForeignKey("import_jobs.id"), nullable=True
    )
    is_valid: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    quality_flags: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.current_timestamp(), nullable=False
    )

    tender: Mapped["Tender"] = relationship(back_populates="awards")


class AwardSupplier(Base):
    __tablename__ = "award_suppliers"
    __table_args__ = (
        UniqueConstraint("award_pk", "supplier_id", name="uq_award_supplier"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    award_pk: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("awards.id", ondelete="CASCADE"), index=True, nullable=False
    )
    supplier_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("suppliers.id", ondelete="CASCADE"), index=True, nullable=False
    )
    allocated_share: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 4), nullable=True)


class DataQualityReport(Base):
    __tablename__ = "data_quality_reports"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    import_job_id: Mapped[Optional[int]] = mapped_column(
        BigInteger, ForeignKey("import_jobs.id"), nullable=True
    )
    total_records: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    valid_records: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    invalid_records: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    missing_values_count: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    missing_values_pct: Mapped[Decimal] = mapped_column(Numeric(6, 2), default=0, nullable=False)
    duplicate_records_count: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    duplicate_pct: Mapped[Decimal] = mapped_column(Numeric(6, 2), default=0, nullable=False)
    invalid_dates_count: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    invalid_numeric_count: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    inconsistent_categories_count: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    empty_buyer_count: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    empty_supplier_count: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    invalid_currency_count: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    duplicate_identifier_count: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    broken_relationship_count: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    quality_score: Mapped[Decimal] = mapped_column(Numeric(6, 2), default=0, nullable=False)
    formula_explanation: Mapped[str] = mapped_column(Text, nullable=False)
    issue_breakdown: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.current_timestamp(), nullable=False
    )


class AnomalyRecord(Base):
    __tablename__ = "anomaly_records"
    __table_args__ = (
        Index("idx_anomalies_severity", "severity", "anomaly_type"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    record_id: Mapped[str] = mapped_column(String(255), index=True, nullable=False)
    entity_type: Mapped[str] = mapped_column(String(32), nullable=False)
    anomaly_type: Mapped[str] = mapped_column(String(64), nullable=False)
    observed_value: Mapped[str] = mapped_column(Text, nullable=False)
    numeric_value: Mapped[Optional[Decimal]] = mapped_column(Numeric(20, 2), nullable=True)
    detection_method: Mapped[str] = mapped_column(String(64), nullable=False)
    threshold: Mapped[str] = mapped_column(Text, nullable=False)
    severity: Mapped[str] = mapped_column(String(16), nullable=False)
    review_status: Mapped[str] = mapped_column(
        String(32), default="Pending Review", nullable=False
    )
    explanation: Mapped[str] = mapped_column(Text, nullable=False)
    import_job_id: Mapped[Optional[int]] = mapped_column(
        BigInteger, ForeignKey("import_jobs.id"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.current_timestamp(), nullable=False
    )
