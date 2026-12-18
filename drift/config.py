from datetime import UTC, datetime
from typing import Literal, Self

from pydantic import (
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)


class Run(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    lon: float
    lat: float
    start: AwareDatetime
    hours: int = Field(ge=1, le=48)
    count: int = Field(ge=1, le=10000)
    spread_m: float = Field(ge=0, le=3000)
    kh_m2_s: float = Field(ge=0, le=100)
    seed: int = Field(ge=0, le=2147483647)
    step_s: int = Field(default=300, ge=60, le=600)
    depth_m: float = Field(default=0, ge=0, le=30)
    kz_m2_s: float = Field(default=0, ge=0, le=0.005)

    mode: Literal["rescue", "debris", "larvae", "ensemble"] = "rescue"
    method: Literal["rk4", "euler"] = "rk4"
    current_factor: float = Field(default=1, ge=0, le=2)
    wind_u: float = Field(default=0, ge=-50, le=50)
    wind_v: float = Field(default=0, ge=-50, le=50)
    windage: float = Field(default=0, ge=0, le=0.1)

    @model_validator(mode="after")
    def validate_scenario(self) -> Self:
        if self.windage and (self.mode != "debris" or self.depth_m):
            raise ValueError("Windage is only available for surface debris")
        return self

    @field_validator("start")
    @classmethod
    def normalize_start(cls, start: datetime) -> datetime:
        try:
            return start.astimezone(UTC)
        except OverflowError as exc:
            raise ValueError("Start is outside the UTC date range") from exc
