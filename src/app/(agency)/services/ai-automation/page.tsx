import ServiceDetail, { serviceMetadata } from "../_detail/ServiceDetail";

export const metadata = serviceMetadata("ai-automation");

export default function Page() {
  return <ServiceDetail slug="ai-automation" />;
}
