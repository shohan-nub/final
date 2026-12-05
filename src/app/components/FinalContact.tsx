"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import CalBookingButton from "./CalBookingButton";
import styles from "./FinalContact.module.css";
import { bookingPortraitPath, bookingPortraitSlot } from "@/lib/portfolio/visual-slots";
import { useVisualAssets } from "./VisualAssets";

export default function FinalContact() {
  const cardRef = useRef<HTMLDivElement>(null);
  // The uncustomized slot points at a byte-identical bucket copy of the bundled
  // portrait; use the bundled file so next/image can resize it (it is a 2.2 MB PNG).
  const visual = useVisualAssets()[bookingPortraitSlot];
  const replacement = visual?.customized ? visual.url : undefined;
  const [failed, setFailed] = useState<{ replacement?: string; url: string }>();
  const source = replacement && !(failed?.replacement === replacement && failed?.url === replacement) ? replacement : bookingPortraitPath;

  useEffect(() => {
    const card = cardRef.current;
    if (!card || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      card.dataset.revealed = "true";
      observer.disconnect();
    }, { threshold: .18 });
    observer.observe(card);
    return () => observer.disconnect();
  }, []);

  return (
    <section className={styles.section} id="contact" aria-labelledby="final-contact-title">
      <div className={styles.card} ref={cardRef}>
        <div className={styles.portrait}>
          {failed?.replacement === replacement && failed?.url === bookingPortraitPath
            ? <span className={styles.portraitUnavailable} role="status">Portrait unavailable</span>
            : <Image
            src={source}
            unoptimized={source !== bookingPortraitPath}
            onError={() => setFailed({ replacement, url: source })}
            width={1254}
            height={1254}
            sizes="(max-width: 580px) 86vw, (max-width: 719px) 480px, (max-width: 1200px) 37vw, 430px"
            alt={source === visual?.url && visual.alt ? visual.alt : "Studio portrait of a person wearing a black blazer and a shirt with the orange SparkLab emblem"}
          />}
        </div>
        <div className={styles.content}>
          <p className={styles.label}>LET&apos;S CONNECT · SPARKLAB</p>
          <h2 id="final-contact-title">
            More Than Just <span><em>Digital</em> Experiences.</span>
          </h2>
          <p className={styles.description}>
            From strategy and automation to intelligent systems and digital products — we bring
            everything together to turn ideas into reality.
          </p>
          <p className={styles.invitation}>Have something in mind? Let&apos;s make it happen.</p>
          <CalBookingButton slide />
        </div>
      </div>
    </section>
  );
}
