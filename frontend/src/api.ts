import type { PublicConfig, SearchRequest, SearchResponse } from "./types";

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

async function errorMessage(response: Response): Promise<string> {
  if (response.status === 422) return "Please check the origin and destination.";
  try {
    const body = await response.json();
    if (typeof body?.detail === "string") return body.detail;
  } catch {
    // Not JSON; fall through to the generic message.
  }
  return GENERIC;
}

export async function searchRoute(request: SearchRequest): Promise<SearchResponse> {
  let response: Response;
  try {
    response = await fetch("/api/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
    });
  } catch {
    throw new ApiError(0, "Could not reach the server. Check your connection.");
  }
  if (!response.ok) throw new ApiError(response.status, await errorMessage(response));
  return (await response.json()) as SearchResponse;
}

export async function fetchConfig(): Promise<PublicConfig> {
  const response = await fetch("/api/config");
  if (!response.ok) throw new ApiError(response.status, GENERIC);
  return (await response.json()) as PublicConfig;
}
