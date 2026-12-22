export interface SearchFilters {
  min_rating: number;
  open_now: boolean;
}

export interface SearchRequest {
  origin: string;
  destination: string;
  filters: SearchFilters;
}

export type RadiusKm = 2 | 5 | 10;

export interface NearbyRequest {
  location: string;
  radius_km: RadiusKm;
  filters: SearchFilters;
}

export interface Area {
  center: { latitude: number; longitude: number };
  radius_km: number;
}

export interface NearbyResponse extends Area {
  places: Place[];
  attribution: string;
}

export interface Route {
  encoded_polyline: string;
  distance_meters: number;
  duration_seconds: number;
}

export interface Place {
  id: string;
  name: string;
  rating: number | null;
  user_rating_count: number | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  google_maps_uri: string | null;
  open_now: boolean | null;
  price_level: string | null;
  score: number | null;
  along_route_km: number | null;
  distance_km: number | null;
  reason: string | null;
}

export interface SearchResponse {
  route: Route;
  places: Place[];
  attribution: string;
}

export interface PublicConfig {
  maps_browser_key: string;
  maps_map_id: string;
}
