from pydantic import BaseModel, Field, AwareDatetime, ConfigDict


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
