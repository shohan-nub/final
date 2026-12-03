import { mcpServerDescription, mcpServerName, mcpServerVersion } from "@/lib/public-agent-data";
import { siteOrigin } from "@/app/site-origin.mjs";

const card = {
  $schema: "https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json",
  name: mcpServerName,
  version: mcpServerVersion,
  description: mcpServerDescription,
  title: "SparkLab public information",
  websiteUrl: siteOrigin,
  remotes: [{
    type: "streamable-http",
    url: `${siteOrigin}/mcp`,
    supportedProtocolVersions: ["2025-11-25"],
  }],
};

const body = JSON.stringify(card, null, 2);
const etag = '"sparklab-public-mcp-1.0.0"';
const headers = {
  "Content-Type": "application/mcp-server-card+json; charset=utf-8",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET",
  "Access-Control-Allow-Headers": "Content-Type, If-None-Match",
  "Access-Control-Expose-Headers": "ETag",
  "Cache-Control": "public, max-age=3600",
  ETag: etag,
};

export function GET(request: Request) {
  if (request.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });
  return new Response(body, { headers });
}

export function OPTIONS() { return new Response(null, { status: 204, headers }); }
