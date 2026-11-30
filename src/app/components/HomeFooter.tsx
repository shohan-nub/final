import Image from "next/image";
import { brandLogo } from "./brand";
import { CopyrightYear, FooterEffects } from "./FooterEffects";
import FooterRouteLink from "./FooterRouteLink";
import FooterEmail from "./FooterEmail";
import SocialLinks from "./SocialLinks";
import { location, officeAddress } from "@/lib/site-config";
import styles from "./HomeFooter.module.css";

export default function HomeFooter() {
  return (
    <footer className={styles.footer} data-home-reveal>
      <div className={styles.inner}>
        <div>
          <FooterRouteLink className={styles.logo} href="/" aria-label="SparkLab home">
            <Image className="public-brand-wordmark" {...brandLogo} alt="SparkLab" sizes="150px" />
          </FooterRouteLink>
          <p className={styles.description}>Building digital experiences and intelligent solutions for businesses without boundaries.</p>
          <div className={styles.details}>
            <nav aria-label="Footer navigation">
              <h2>Explore</h2>
              <ul>
                <li><FooterRouteLink href="/">Studio</FooterRouteLink></li>
                <li><FooterRouteLink href="/services">Services</FooterRouteLink></li>
                <li><FooterRouteLink href="/portfolio">Portfolio</FooterRouteLink></li>
                <li><FooterRouteLink href="/faq">FAQ</FooterRouteLink></li>
                <li><FooterRouteLink href="/about">About Us</FooterRouteLink></li>
                <li><FooterRouteLink href="/contact">Contact Us</FooterRouteLink></li>
              </ul>
            </nav>
            <div>
              <h2>Locations</h2>
              <ul><li><address className={styles.address}>Office: {officeAddress}</address></li><li>{location.team.replace(", Bangladesh", "")}</li></ul>
              <SocialLinks className={styles.social} />
            </div>
          </div>
          <FooterEmail />
        </div>
        <FooterEffects />
      </div>
      <div className={styles.bottom}>© <CopyrightYear /> SparkLab · <FooterRouteLink href="/privacy-policy">Privacy Policy</FooterRouteLink> · <FooterRouteLink href="/terms">Terms</FooterRouteLink></div>
    </footer>
  );
}
