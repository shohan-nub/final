import ServiceDetail, { serviceMetadata } from "../_detail/ServiceDetail";

export const metadata = serviceMetadata("web-development");

export default function Page() {
  return <ServiceDetail slug="web-development" />;
}
