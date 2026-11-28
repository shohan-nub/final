import Link from "next/link";
import { breadcrumbs, pageMetadata } from "../../site-metadata";
import { JsonLd, founderEntity } from "../../entity-structured-data";
import { location, officeAddress, site } from "@/lib/site-config";
import PageIntro from "../PageIntro";
import shared from "../AgencyPages.module.css";
import { about } from "./about-data";
import styles from "./About.module.css";

const title = "About SparkLab | Studio & Values";
const description = "Meet SparkLab, a Bangladesh-based creative technology and AI automation studio founded in 2020 by Abid Nion, with an office in Mymensingh and clients worldwide.";
export const metadata = pageMetadata("/about", title, description, { absoluteTitle: true });

export default function AboutPage() {
  return (
    <>
      <JsonLd data={founderEntity} />
      <JsonLd data={breadcrumbs([{ name: "About", path: "/about" }])} />
      <div className={styles.overview}>
        <PageIntro label="About SparkLab" heading={about.heading} description={about.description} />
        <div className={`${styles.principles} ${shared.stagger}`}>
          {about.principles.map(({ title, copy, link }) => (
            <section key={title} className={styles.principle}>
              <h2>{title}</h2>
              <p>
                {copy}
                {link && <>{" "}<Link href={link.href} prefetch={false} style={{ textDecoration: "underline" }}>{link.label}</Link>.</>}
              </p>
              {title === "What We Value" && (
                <p id="founder">
                  SparkLab was founded in {site.foundingYear} by {site.founder.name}, {site.founder.jobTitle}. It began as a logo and brand design studio and grew into web development, apps and AI automation.
                </p>
              )}
              {title === "What We Value" && (
                <p id="team">
                  Today SparkLab is {site.team}. {location.team} Our office is at {officeAddress}.{" "}
                  <a href={site.founder.profileUrl} style={{ textDecoration: "underline" }}>View {site.founder.name}&apos;s Fiverr profile</a>.
                </p>
              )}
            </section>
          ))}
        </div>
      </div>

      <section className={styles.process} aria-labelledby="process-heading">
        <div className={shared.reveal}>
          <h2 id="process-heading">How We Work</h2>
        </div>
        <ol className={`${styles.steps} ${shared.stagger}`} role="list">
          {about.process.map(({ title, copy, link }, index) => (
            <li key={title}>
              <span className={shared.eyebrow} aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
              <h3>{title}</h3>
              <p>
                {copy}
                {link && <>{" "}<Link href={link.href} prefetch={false} style={{ textDecoration: "underline" }}>{link.label}</Link>.</>}
              </p>
            </li>
          ))}
        </ol>
      </section>

      <section className={`${shared.closing} ${shared.reveal}`} aria-labelledby="about-cta-heading">
        <h2 id="about-cta-heading">Have an idea worth building?</h2>
        <Link className={shared.button} href="/contact">Discuss Your Project <span aria-hidden="true">↗</span></Link>
      </section>
    </>
  );
}
