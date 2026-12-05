import { NextResponse } from "next/server";
import { contactBudgets, contactTimelines, findService, inquiryBudgets } from "../../services-data";
import { deliverInquiry } from "./delivery";
import { allowContactInquiry, InquiryRequestError, readInquiryJson } from "./request-guards";
import { saveInquiry, markInquiryDelivery } from "@/lib/backend/inquiries";

const legacyContactBudgets = [
  { id: "under-500", label: "Under $500" },
  { id: "5000-plus", label: "$5,000+" },
];
const acceptedBudgets = [...contactBudgets, ...inquiryBudgets, ...legacyContactBudgets];

function field(body: Record<string, unknown>, key: string) {
  return typeof body[key] === "string" ? body[key].trim() : "";
}

function error(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

function isWebsiteUrl(value: string) {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  let payload: unknown;
  try { payload = await readInquiryJson(request); }
  catch (cause) {
    if (cause instanceof InquiryRequestError) return error(cause.message, cause.status);
    return error("Please send a valid inquiry.");
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return error("Please send a valid inquiry.");
  }

  const body = payload as Record<string, unknown>;
  if (field(body, "website")) return error("Please leave the hidden website field blank.");

  const name = field(body, "name").replace(/\s+/g, " ");
  const email = field(body, "email");
  const company = field(body, "company");
  const subject = field(body, "subject").replace(/\s+/g, " ");
  const message = field(body, "message");
  const timeline = field(body, "timeline");
  const websiteUrl = field(body, "websiteUrl");
  const selectedService = findService(body.service);
  const selectedBudget = acceptedBudgets.find(option => option.id === body.budget);
  const isProjectInquiry = body.kind === "project-inquiry";
  const service = isProjectInquiry ? (body.service === "other" ? "Other" : selectedService?.title) : subject;

  if (isProjectInquiry && (!service || (body.budget && !selectedBudget) || (timeline && !contactTimelines.includes(timeline as typeof contactTimelines[number])))) {
    return error("Please choose valid inquiry options.");
  }
  if (!name || !email || !subject || !service || !message) return error("Please complete all required fields.");
  if (name.length > 100 || email.length > 254 || subject.length > 160 || service.length > 160 || company.length > 150
      || message.length > 5000 || timeline.length > 150 || websiteUrl.length > 2048) {
    return error("One or more fields exceed the allowed length.");
  }
  if (!/^[a-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(email)) {
    return error("Please enter a valid email address.");
  }
  if (websiteUrl && !isWebsiteUrl(websiteUrl)) return error("Please enter a valid website URL.");

  let inquiryId: string | undefined;
  try {
    if (!await allowContactInquiry(request, email)) {
      return NextResponse.json({ error: "Too many requests. Please try again shortly." }, {
        status: 429, headers: { "Retry-After": "60" },
      });
    }
    try {
      const stored = await saveInquiry({ kind: isProjectInquiry ? "project-inquiry" : "general", name, email, company: company || null, subject, serviceKey: isProjectInquiry && typeof body.service === "string" ? body.service : null, serviceLabel: service, budgetKey: selectedBudget?.id ?? null, budgetLabel: selectedBudget?.label ?? null, timeline: timeline || null, websiteUrl: websiteUrl || null, message });
      if (stored.duplicate) return stored.delivered ? NextResponse.json({ success: true }) : error("This inquiry was already received, but email delivery is not confirmed. Please wait before resubmitting.", 409);
      inquiryId = stored.id;
    } catch { return error("Inquiry storage is temporarily unavailable. Please try again.", 503); }
    const delivery = await deliverInquiry({
      name,
      email,
      company,
      subject,
      service,
      budget: selectedBudget?.label,
      timeline: timeline || undefined,
      websiteUrl,
      message,
    });
    await markInquiryDelivery(inquiryId, delivery).catch(() => { console.error("Inquiry delivery status could not be saved."); });
    if (delivery === "unconfigured") return error("Project inquiry email is not configured.", 503);
    if (delivery === "sent") return NextResponse.json({ success: true });
  } catch (cause) {
    if (inquiryId) await markInquiryDelivery(inquiryId, "failed").catch(() => { console.error("Inquiry delivery status could not be saved."); });
    if (cause instanceof InquiryRequestError) return error(cause.message, cause.status);
    // Provider errors can contain submitted details. Keep those out of logs and responses.
    const code = typeof cause === "object" && cause && "code" in cause ? cause.code : undefined;
    if (code === "EAUTH") {
      console.error("Contact email authentication failed.");
      return error("Project inquiry email is unavailable while delivery settings are verified.", 503);
    }
    console.error("Contact email transport failed.");
  }
  return error("Unable to send your inquiry right now. Please try again.", 502);
}
