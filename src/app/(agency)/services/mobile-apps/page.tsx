import ServiceDetail, { serviceMetadata } from "../_detail/ServiceDetail";

export const metadata = serviceMetadata("mobile-apps");

export default function Page() {
  return <ServiceDetail slug="mobile-apps" />;
}
