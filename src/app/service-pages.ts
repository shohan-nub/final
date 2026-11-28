import type { FaqItem } from "./entity-structured-data";
import type { IndexableRoute } from "./site-metadata";
import { delivery, formatUsd, location, priceText, serviceFacts, site, type ServiceFact, type ServiceSlug } from "@/lib/site-config";

// Content for the individual service pages. Prices, delivery time, location and tech
// stacks come from src/lib/site-config.ts (the owner-verified facts); nothing here
// states a number that is not in that file.

export const deliveryProcess = [
  { title: "Research & discovery", copy: "We review your goals, users and existing workflows to define what the project needs to do." },
  { title: "Strategy & technology", copy: "We agree on scope and plan the architecture, integrations and automation the project needs." },
  { title: "Design & prototype", copy: "We design the experience and use prototypes to review key interactions before development." },
  { title: "Development & launch", copy: "We build, connect the required tools and test everything before delivery and launch." },
] as const;

export type ServicePage = {
  slug: ServiceSlug;
  path: IndexableRoute;
  serviceId: string; // section id on /services
  name: string; // schema.org Service name and breadcrumb label
  serviceType: string;
  title: string; // <title>
  description: string; // meta description
  heading: string; // h1
  answer: string; // answer-first definition under the h1
  definition: { question: string; answer: string };
  facts: ServiceFact;
  priceNote: string;
  deliverables: readonly string[];
  stack: { intro: string; items: readonly string[] };
  faq: readonly FaqItem[];
  cta: string;
};

const ai = serviceFacts["ai-automation"];
const web = serviceFacts["web-development"];
const mobile = serviceFacts["mobile-apps"];
const software = serviceFacts["custom-software"];
const quote = "The final quote is confirmed after scoping, and pricing in BDT is available on request.";
const timeline = delivery.sentence;

export const servicePages: readonly ServicePage[] = [
  {
    slug: "ai-automation",
    path: "/services/ai-automation",
    serviceId: "ai-automation",
    name: "AI Automation & Workflows",
    serviceType: "AI workflow automation",
    title: "AI Automation Agency Bangladesh | n8n & RAG Chatbots",
    description: `SparkLab builds n8n automation, RAG chatbots and AI agents with Ollama, Gemini, OpenAI and pgvector. AI automation starts from ${formatUsd(ai.from)} USD.`,
    heading: "AI Automation, n8n Workflows and RAG Chatbots",
    answer: `SparkLab is a ${location.summary} AI automation agency: we connect the tools your business already uses with n8n workflows, AI agents and RAG chatbots, so inquiries are routed, records stay in sync and reports run without manual work.`,
    definition: {
      question: "What is AI automation?",
      answer: "AI automation uses software workflows, and AI models where they help, to carry out repetitive business tasks automatically. A workflow follows predefined steps; an AI agent can use context to choose among the actions it is allowed to take within that workflow.",
    },
    facts: ai,
    priceNote: `The quote reflects the number of workflows, the integrations and any custom AI capabilities. ${quote}`,
    deliverables: ["n8n workflow automation", "RAG chatbots and AI assistants", "AI agent development", "Local LLMs with Ollama", "API integrations", "Workflow orchestration", "Intelligent reporting"],
    stack: { intro: "We build workflows with n8n and connect AI models to your data: hosted models such as Gemini and OpenAI, or local LLMs with Ollama when data must stay on your own servers. RAG chatbots retrieve answers from your documents using vector search in pgvector.", items: ai.stack },
    faq: [
      { question: "What does an n8n automation cost?", answer: `AI automation at SparkLab, including n8n workflows, starts ${priceText(ai)} USD. ${quote}` },
      { question: "Do you build RAG chatbots?", answer: "Yes. SparkLab builds RAG (retrieval-augmented generation) chatbots that answer from your own documents and data, using pgvector for vector search and models from OpenAI or Gemini, or local LLMs with Ollama." },
      { question: "What is the difference between a workflow and an AI agent?", answer: "A workflow follows predefined steps every time. An AI agent can use context to choose among the actions it is allowed to take inside that workflow, so the routine parts stay predictable while the agent handles variation." },
      { question: "How long does an AI automation project take?", answer: timeline },
      { question: "Can you work with the tools we already use?", answer: "Yes. We start by mapping the tools you already use and the manual steps between them, then connect those tools through their APIs and decide which steps to automate and which decisions should stay with your team." },
    ],
    cta: "Tell us which task your team repeats",
  },
  {
    slug: "web-development",
    path: "/services/web-development",
    serviceId: "website-design",
    name: "Website Design & Development",
    serviceType: "Website design and development",
    title: "Next.js Web Development & Website Design",
    description: `SparkLab designs and builds fast Next.js websites, landing pages and online stores. Websites start from ${formatUsd(web.from)} USD and typically take 2–3 weeks.`,
    heading: "Website Design and Next.js Development",
    answer: "SparkLab designs and develops business websites, landing pages and online stores with Next.js, so your site is fast, responsive and easy for search engines and AI assistants to read.",
    definition: {
      question: "What does a website project include?",
      answer: "Custom design, responsive development for phones, tablets and desktops, performance optimisation and, if you need it, a content management system so your team can update pages or product information without a developer.",
    },
    facts: web,
    priceNote: `The quote depends on the number of pages, custom features, e-commerce needs and integrations. ${quote}`,
    deliverables: ["Custom website design", "Next.js development", "Responsive interfaces", "E-commerce development", "Landing pages", "CMS integration", "Performance optimization"],
    stack: { intro: "Websites are built with the same stack as this site.", items: web.stack },
    faq: [
      { question: "How much does a website cost?", answer: `SparkLab websites start ${priceText(web)} USD, depending on the number of pages, custom features, e-commerce and integrations. ${quote}` },
      { question: "How long does a website take to build?", answer: `A website typically takes 2–3 weeks, depending on scope. SparkLab confirms the schedule with you when the scope is agreed, before development starts.` },
      { question: "Why do you build websites with Next.js?", answer: "Next.js renders pages on the server, so content loads quickly and is fully readable by search engines and AI crawlers, while React keeps interactive parts responsive." },
      { question: "Can my team update the website content?", answer: "Yes. A content management system can let your team update pages or product information without a developer." },
    ],
    cta: "Describe the website you need",
  },
  {
    slug: "mobile-apps",
    path: "/services/mobile-apps",
    serviceId: "mobile-apps",
    name: "Mobile App Development",
    serviceType: "Mobile app development",
    title: "React Native & Capacitor Mobile App Development",
    description: `SparkLab builds iOS and Android apps with React Native, or Capacitor as an alternative path, connected to your systems. Mobile apps start from ${formatUsd(mobile.from)} USD.`,
    heading: "Mobile App Development with React Native",
    answer: "SparkLab develops iOS and Android apps with React Native, with Capacitor as an alternative path, so your customers can reach your services from their phones and the app stays connected to your existing systems.",
    definition: {
      question: "What does a mobile app project include?",
      answer: "Mobile UI and UX design, the iOS and Android apps, user authentication, database integration and API connections to the systems you already run, with performance optimisation before launch.",
    },
    facts: mobile,
    priceNote: `The quote depends on the number of screens, platforms, integrations and back-end work. ${quote}`,
    deliverables: ["Mobile UI/UX", "iOS and Android applications", "API integration", "Authentication", "Database integration", "App performance optimization"],
    stack: { intro: "Apps are built with React Native for iOS and Android from one codebase. Capacitor is an alternative path when an existing web app should ship as a mobile app.", items: mobile.stack },
    faq: [
      { question: "How much does a mobile app cost?", answer: `SparkLab mobile apps start ${priceText(mobile)} USD, depending on the screens, platforms, integrations and back-end work involved. ${quote}` },
      { question: "Which framework do you use for mobile apps?", answer: "SparkLab builds mobile apps with React Native. Capacitor is an alternative path, for example when an existing web app should also run as an iOS and Android app." },
      { question: "How long does a mobile app take?", answer: timeline },
      { question: "Can the app connect to our existing systems?", answer: "Yes. Depending on the scope, the app can connect to your existing systems through their APIs, so customers see the same data as your team." },
    ],
    cta: "Tell us about your app idea",
  },
  {
    slug: "custom-software",
    path: "/services/custom-software",
    serviceId: "custom-software",
    name: "Custom Software & Business Systems",
    serviceType: "Custom software development",
    title: "Custom Software Development in Bangladesh | Web Apps",
    description: `SparkLab builds custom web apps, admin dashboards and business systems for clients worldwide. Custom software starts from ${formatUsd(software.from)} USD; large projects up to about ${formatUsd(software.upTo ?? software.from)}.`,
    heading: "Custom Software and Web Applications",
    answer: `SparkLab, a ${location.summary} software studio, builds custom web applications, dashboards and inventory systems for teams whose daily work is spread across several tools, bringing records into one place for reporting and tracking.`,
    definition: {
      question: "When do you need custom software?",
      answer: "When off-the-shelf tools do not fit how your team works: records live in several places, reports are assembled by hand, or stock and operations are tracked in spreadsheets. A custom system brings that work into one application built around your process.",
    },
    facts: software,
    priceNote: `The quote depends on the modules, user roles, data migration and integrations. ${quote}`,
    deliverables: ["Custom web applications", "Admin dashboards", "Management systems", "Inventory systems", "Database architecture", "API development", "Scalable software architecture"],
    stack: { intro: "Business systems are built as secure web applications.", items: software.stack },
    faq: [
      { question: "How much does custom software cost?", answer: `SparkLab custom software and web apps start ${priceText(software)} USD, depending on the modules, user roles, data migration and integrations. ${quote}` },
      { question: "Can custom software replace our spreadsheets?", answer: "Yes. A dashboard or management system can bring records that are spread across spreadsheets and tools into one place for reporting, tracking stock and day-to-day operations." },
      { question: "How long does a custom software project take?", answer: timeline },
      { question: "Can it connect to the tools we already use?", answer: "Yes. Custom systems can exchange data with your existing tools through APIs, and we can add AI workflow automation on top where it removes manual steps." },
    ],
    cta: "Tell us how your team works today",
  },
];

export const findServicePage = (slug: string) => servicePages.find(page => page.slug === slug);

// Short, answer-first questions used on /faq (general group) and in llms-full.txt.
export const quickAnswers: readonly FaqItem[] = [
  { question: "What is AI automation?", answer: servicePages[0].definition.answer },
  { question: "What does an n8n automation cost?", answer: servicePages[0].faq[0].answer },
  { question: "How long does a website take to build?", answer: servicePages[1].faq[1].answer },
  { question: "Do you build RAG chatbots?", answer: servicePages[0].faq[1].answer },
  { question: "Do you work with international clients?", answer: `Yes. SparkLab is ${location.summary} and works with ${site.audience}. Prices are quoted in USD, with BDT pricing available on request.` },
  { question: "How much does a mobile app cost?", answer: servicePages[2].faq[0].answer },
];
