from datetime import date
from enum import StrEnum
from typing import Self

from pydantic import BaseModel, Field, field_validator, model_validator


class ScheduleStatus(StrEnum):
    NOT_STARTED = "not_started"
    IN_PROGRESS = "in_progress"
    DONE = "done"


class ScheduleBudgetRef(BaseModel):
    budget_item_id: int
    name: str = Field(max_length=200)


class ScheduleTrade(BaseModel):
    id: int
    phase_id: int
    name: str = Field(max_length=200)
    sort_order: int
    planned_start: date
    planned_end: date
    actual_start: date | None = None
    actual_end: date | None = None
    status: ScheduleStatus
    budget_links: list[ScheduleBudgetRef] = Field(default_factory=list)


class SchedulePhase(BaseModel):
    id: int
    name: str = Field(max_length=200)
    sort_order: int
    planned_start: date
    planned_end: date
    actual_start: date | None = None
    actual_end: date | None = None
    status: ScheduleStatus
    budget_links: list[ScheduleBudgetRef] = Field(default_factory=list)
    trades: list[ScheduleTrade] = Field(default_factory=list)


class Schedule(BaseModel):
    phases: list[SchedulePhase] = Field(default_factory=list)


def _check_schedule_dates(
    *,
    planned_start: date,
    planned_end: date,
    actual_start: date | None,
    actual_end: date | None,
) -> None:
    if planned_end < planned_start:
        raise ValueError("planned end is before planned start")
    if actual_start is not None and actual_end is not None and actual_end < actual_start:
        raise ValueError("actual end is before actual start")


class NewSchedulePhase(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    planned_start: date
    planned_end: date
    status: ScheduleStatus = ScheduleStatus.NOT_STARTED
    sort_order: int | None = Field(default=None, ge=0)
    actual_start: date | None = None
    actual_end: date | None = None

    @field_validator("name", mode="before")
    @classmethod
    def strip_name(cls, value: object) -> str:
        return str(value).strip()

    @model_validator(mode="after")
    def check_dates(self) -> Self:
        _check_schedule_dates(
            planned_start=self.planned_start,
            planned_end=self.planned_end,
            actual_start=self.actual_start,
            actual_end=self.actual_end,
        )
        return self


class NewScheduleTrade(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    planned_start: date
    planned_end: date
    status: ScheduleStatus = ScheduleStatus.NOT_STARTED
    sort_order: int | None = Field(default=None, ge=0)
    actual_start: date | None = None
    actual_end: date | None = None

    @field_validator("name", mode="before")
    @classmethod
    def strip_name(cls, value: object) -> str:
        return str(value).strip()

    @model_validator(mode="after")
    def check_dates(self) -> Self:
        _check_schedule_dates(
            planned_start=self.planned_start,
            planned_end=self.planned_end,
            actual_start=self.actual_start,
            actual_end=self.actual_end,
        )
        return self


class SchedulePhaseUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    planned_start: date | None = None
    planned_end: date | None = None
    status: ScheduleStatus | None = None
    sort_order: int | None = Field(default=None, ge=0)
    actual_start: date | None = None
    actual_end: date | None = None

    @field_validator("name", mode="before")
    @classmethod
    def strip_optional_name(cls, value: object | None) -> str | None:
        if value is None:
            return None
        return str(value).strip()


class ScheduleTradeUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    planned_start: date | None = None
    planned_end: date | None = None
    status: ScheduleStatus | None = None
    sort_order: int | None = Field(default=None, ge=0)
    actual_start: date | None = None
    actual_end: date | None = None

    @field_validator("name", mode="before")
    @classmethod
    def strip_optional_name(cls, value: object | None) -> str | None:
        if value is None:
            return None
        return str(value).strip()
