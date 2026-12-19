export type CurrentModel = "hycom" | "copernicus" | "rutgers" | "roms";
export type Mode = "rescue" | "debris" | "larvae" | "ensemble";
export interface Run {
  mode?: Mode;
  method?: "rk4" | "euler";
  wind_u?: number;
  wind_v?: number;
  windage?: number;
  mass_kg?: number;
  second_lon?: number | null;
  second_lat?: number | null;
  release_every_h?: number;
  current_factor?: number;
  members?: number;
  current_range?: number;
  mortality_h?: number;
  settle_start_h?: number;
  lifetime_h?: number;
  settle_probability?: number;
  habitat_lon?: number;
  habitat_lat?: number;
  habitat_radius_km?: number;
  lon: number;
  lat: number;
  start: string;
  hours: number;
  count: number;
  spread_m: number;
  kh_m2_s: number;
  seed: number;
  step_s: number;
  depth_m: number;
  kz_m2_s: number;
}

export interface Metadata {
  current_model?: CurrentModel;
  attribution?: string;
  roms_available?: boolean;
  rutgers_available?: boolean;
  engine: string;
  grid_step_deg: [number, number];
  depths_m: number[];
  start: string;
  end: string;
  bounds: number[];
  defaults: Run;
  sha256: string;
  source: string;
}

export interface Frame {
  time: string;
  lon: number[];
  lat: number[];
  depth_m: number[];
  status: string[];
  reference: [number, number];
  reference_distance_m?: number | null;
  reference_status: string;
  stats: {
    lon: number | null;
    lat: number | null;
    rms_m: number | null;
    within_m?: number | null;
    between_m?: number | null;
    variance_e_m2?: number | null;
    variance_n_m2?: number | null;
    covariance_en_m2?: number | null;
    active: number;
    stranded: number;
    missing: number;
    exited: number;
    settled?: number;
    expired?: number;
    unreleased?: number;
  };
  vectors: [number, number, number, number][];
}

export interface Result {
  current_model?: CurrentModel;
  attribution?: string;
  source?: string;
  source_ids?: number[];
  released_hour?: number[];
  member_ids?: number[];
  settlement_ids?: number[];
  habitats?: [number, number, number][];
  weight_per_particle?: number;
  member_factors?: number[];
  sha256?: string;
  engine?: string;
  rejected: number;
  config: Run;
  frames: Frame[];
}
