import { llmsFullTxt, textResponse } from "../llms-content";

// Generated from src/lib/site-config.ts at build time.
export function GET() {
  return textResponse(llmsFullTxt());
}
