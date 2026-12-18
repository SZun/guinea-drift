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

    second_lon: float | None = Field(default=None, ge=-180, le=180)
    second_lat: float | None = Field(default=None, ge=-90, le=90)
    release_every_h: int = Field(default=0, ge=0, le=48)
    mass_kg: float = Field(default=100, gt=0, le=1e9)

    mortality_h: float = Field(default=0, ge=0, le=1)
    settle_start_h: int = Field(default=4, ge=0, le=48)
    lifetime_h: int = Field(default=24, ge=1, le=48)
    settle_probability: float = Field(default=0.5, ge=0, le=1)
    habitat_lon: float = Field(default=0.1, ge=-180, le=180)
    habitat_lat: float = Field(default=5.25, ge=-90, le=90)
    habitat_radius_km: float = Field(default=8, gt=0, le=100)

    members: int = Field(default=3, ge=3, le=9)
    current_range: float = Field(default=0.2, ge=0, le=1)

    @model_validator(mode="after")
    def validate_scenario(self) -> Self:
        if self.windage and (self.mode != "debris" or self.depth_m):
            raise ValueError("Windage is only available for surface debris")
        if (self.second_lon is None) != (self.second_lat is None):
            raise ValueError("Provide both coordinates for the second source")
        cohorts = len(range(0, self.hours, self.release_every_h or self.hours))
        sources = 1 if self.second_lon is None else 2
        members = self.members if self.mode == "ensemble" else 1
        if self.count < cohorts * sources * members:
            raise ValueError(
                "Include at least one marker per source, release hour and member"
            )
        return self

    @field_validator("start")
    @classmethod
    def normalize_start(cls, start: datetime) -> datetime:
        try:
            return start.astimezone(UTC)
        except OverflowError as exc:
            raise ValueError("Start is outside the UTC date range") from exc
