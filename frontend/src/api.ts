import type {
  NearbyRequest,
  NearbyResponse,
  PublicConfig,
  SearchRequest,
  SearchResponse,
} from "./types";

const GENERIC = "Something went wrong. Please try again.";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function errorMessage(response: Response, invalid: string): Promise<string> {
  if (response.status === 422) return invalid;
  try {
    const body = await response.json();
    if (typeof body?.detail === "string") return body.detail;
  } catch {
    // Not JSON; fall through to the generic message.
  }
  return GENERIC;
}

async function post<T>(url: string, body: unknown, invalid: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "Could not reach the server. Check your connection.");
  }
  if (!response.ok) throw new ApiError(response.status, await errorMessage(response, invalid));
  return (await response.json()) as T;
}

export function searchRoute(request: SearchRequest): Promise<SearchResponse> {
  return post("/api/search", request, "Please check the origin and destination.");
}

export function searchNearby(request: NearbyRequest): Promise<NearbyResponse> {
  return post("/api/nearby", request, "Please check the place.");
}

export async function fetchConfig(): Promise<PublicConfig> {
  const response = await fetch("/api/config");
  if (!response.ok) throw new ApiError(response.status, GENERIC);
  return (await response.json()) as PublicConfig;
}
