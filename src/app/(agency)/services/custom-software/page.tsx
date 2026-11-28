import ServiceDetail, { serviceMetadata } from "../_detail/ServiceDetail";

export const metadata = serviceMetadata("custom-software");

export default function Page() {
  return <ServiceDetail slug="custom-software" />;
}
