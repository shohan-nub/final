"use client";

import { useWebMCP } from "use-webmcp-tool";
import { getBusinessProfile, getContactInformation, getDevelopmentProcess, agentPortfolio, publicServiceData } from "@/lib/public-agent-data";
import type { ApiResponse, Project } from "@/lib/portfolio/types";

type EmptyInput = Record<string, never>;

const emptyInputSchema = {
  type: "object",
  properties: {},
  additionalProperties: false,
} as const;

function assertEmptyInput(input: unknown): asserts input is EmptyInput {
  if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).length > 0) {
    throw new Error("This public SparkLab tool does not accept arguments.");
  }
}

function usePublicTool(name: string, description: string, read: () => unknown) {
  return useWebMCP<EmptyInput, unknown>({
    name,
    description,
    inputSchema: emptyInputSchema,
    annotations: { readOnlyHint: true },
    execute: input => {
      assertEmptyInput(input);
      return read();
    },
  });
}

export default function WebMcpRegistration() {
  // useWebMCP feature-detects document.modelContext, handles late injection,
  // and aborts registration on cleanup. Unsupported browsers are no-ops.
  usePublicTool("get_business_info", "Returns verified public information about SparkLab.", getBusinessProfile);
  usePublicTool("get_services", "Lists SparkLab's public services and starting prices.", () => publicServiceData);
  usePublicTool("get_portfolio_projects", "Lists SparkLab's public portfolio gallery entries.", async () => {
    try {
      const response = await fetch("/api/projects", { cache: "no-store" });
      const payload: ApiResponse<Project[]> = await response.json();
      return response.ok && payload.success ? agentPortfolio(payload.data) : [];
    } catch { return []; }
  });
  usePublicTool("get_contact_info", "Returns verified public ways to contact SparkLab.", getContactInformation);
  usePublicTool("get_development_process", "Returns SparkLab's public development process.", getDevelopmentProcess);

  return null;
}
