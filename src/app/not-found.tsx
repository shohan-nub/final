import type { Metadata } from "next";
import Link from "next/link";
import SiteNav from "./components/SiteNav";
import PageIntro from "./(agency)/PageIntro";
import styles from "./(agency)/AgencyPages.module.css";
import detail from "./(agency)/services/_detail/ServiceDetail.module.css";

export const metadata: Metadata = {
  title: { absolute: "Page not found | SparkLab" },
  robots: { index: false, follow: true },
};

const destinations = [
  { href: "/", label: "SparkLab home" },
  { href: "/services", label: "Services and prices" },
  { href: "/services/ai-automation", label: "AI automation and n8n workflows" },
  { href: "/services/web-development", label: "Website design and Next.js development" },
  { href: "/portfolio", label: "Portfolio" },
  { href: "/faq", label: "Frequently asked questions" },
  { href: "/contact", label: "Contact SparkLab" },
];

// Same shell as the agency pages so a broken link still lands somewhere useful.
export default function NotFound() {
  return (
    <div className={styles.shell} data-public-site>
      <div className={styles.navSpace}><SiteNav /></div>
      <main id="main-content" className={styles.container}>
        <PageIntro label="Error 404" heading="This page could not be found." description="The link may be out of date or mistyped. These pages are a good place to continue:" />
        <ul className={detail.related} role="list">
          {destinations.map(({ href, label }) => <li key={href}><Link href={href} className={styles.textLink}>{label} <span aria-hidden="true">→</span></Link></li>)}
        </ul>
      </main>
    </div>
  );
}
