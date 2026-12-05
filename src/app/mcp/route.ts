import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod/v4";
import { getBusinessProfile, getContactInformation, getDevelopmentProcess, mcpServerDescription, mcpServerName, mcpServerVersion, agentPortfolio, publicServiceData } from "@/lib/public-agent-data";
import { getPublicContent } from "@/lib/backend/catalog";

const emptyInput = z.object({}).strict();
const readOnlyAnnotations = { readOnlyHint: true, destructiveHint: false, openWorldHint: false } as const;
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Mcp-Session-Id, Last-Event-ID",
  "Access-Control-Expose-Headers": "Mcp-Session-Id",
  "Cache-Control": "no-store",
};

type Bucket = { start: number; count: number };
const buckets = new Map<string, Bucket>();
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 60;

function requestKey(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "anonymous";
}

function rateLimited(request: Request) {
  const now = Date.now();
  for (const [key, bucket] of buckets) if (now - bucket.start >= RATE_WINDOW_MS) buckets.delete(key);
  const key = requestKey(request);
  const current = buckets.get(key);
  if (!current || now - current.start >= RATE_WINDOW_MS) {
    buckets.set(key, { start: now, count: 1 });
    return false;
  }
  current.count += 1;
  return current.count > RATE_LIMIT;
}

function makeServer() {
  const server = new McpServer(
    { name: mcpServerName, version: mcpServerVersion },
    { capabilities: { tools: {} }, instructions: mcpServerDescription, maxToolInputElements: 16 },
  );

  server.registerTool("get_business_info", {
    description: "Returns verified public information about SparkLab.",
    inputSchema: emptyInput,
    annotations: readOnlyAnnotations,
  }, async (_input, extra) => {
    extra.signal?.throwIfAborted();
    return { content: [{ type: "text", text: JSON.stringify(getBusinessProfile()) }] };
  });

  server.registerTool("get_services", {
    description: "Lists the public services SparkLab offers.",
    inputSchema: emptyInput,
    annotations: readOnlyAnnotations,
  }, async (_input, extra) => {
    extra.signal?.throwIfAborted();
    return { content: [{ type: "text", text: JSON.stringify(publicServiceData) }] };
  });

  server.registerTool("get_portfolio_projects", {
    description: "Lists SparkLab's published public portfolio gallery entries.",
    inputSchema: emptyInput,
    annotations: readOnlyAnnotations,
  }, async (_input, extra) => {
    extra.signal?.throwIfAborted();
    return { content: [{ type: "text", text: JSON.stringify(agentPortfolio((await getPublicContent()).projects)) }] };
  });

  server.registerTool("get_contact_info", {
    description: "Returns verified public ways to contact SparkLab.",
    inputSchema: emptyInput,
    annotations: readOnlyAnnotations,
  }, async (_input, extra) => {
    extra.signal?.throwIfAborted();
    return { content: [{ type: "text", text: JSON.stringify(getContactInformation()) }] };
  });

  server.registerTool("get_development_process", {
    description: "Returns SparkLab's public development process.",
    inputSchema: emptyInput,
    annotations: readOnlyAnnotations,
  }, async (_input, extra) => {
    extra.signal?.throwIfAborted();
    return { content: [{ type: "text", text: JSON.stringify(getDevelopmentProcess()) }] };
  });

  return server;
}

async function handle(request: Request) {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (rateLimited(request)) return new Response(JSON.stringify({ error: "Too many requests." }), { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } });

  const server = makeServer();
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
    maxRequestBodySize: 32 * 1024,
  });
  await server.connect(transport);
  const response = await transport.handleRequest(request);
  const headers = new Headers(response.headers);
  Object.entries(corsHeaders).forEach(([key, value]) => headers.set(key, value));
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export async function GET(request: Request) { return handle(request); }
export async function POST(request: Request) { return handle(request); }
export async function OPTIONS(request: Request) { return handle(request); }
