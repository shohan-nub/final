import { homepageMarkdown, markdownResponse } from "../llms-content";

export function GET() {
  return markdownResponse(homepageMarkdown());
}
