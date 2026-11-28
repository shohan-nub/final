import { delivery, location, organizationDescription, priceText, serviceFacts, site } from "@/lib/site-config";

// Homepage FAQ, shared by the FAQ section, the /faq page and their FAQPage JSON-LD.
export const homeQuestions = [
  { id: "why-sparklab", question: "What does SparkLab do?", answer: organizationDescription },
  { id: "entire-project", question: "Can SparkLab Manage My Entire Software Project?", answer: `Yes. SparkLab can handle planning, design, development, testing, and launch. We agree on the scope with you before development. ${delivery.sentence}` },
  { id: "limited-budget", question: "What If I Have a Limited Budget?", answer: `Prices start ${priceText(serviceFacts["web-development"])} for a website and ${priceText(serviceFacts["ai-automation"])} for AI automation. SparkLab can prioritize essential features, reduce the number of integrations, or split delivery into phases.` },
  { id: "design-inspiration", question: "Can You Build Software Inspired by Existing Designs or Products?", answer: "Yes. Tell us what works for you in a reference design or product. We can use those ideas to inform an original design for your business." },
  { id: "hosting-location", question: "Does SparkLab Work With Businesses Worldwide?", answer: `Yes. SparkLab is ${location.summary} and works with ${site.audience}. ${location.team} You can request a proposal online or book a 30-minute discovery call.` },
] as const;
