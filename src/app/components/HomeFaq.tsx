"use client";

import { useState } from "react";
import { RotatingText } from "./motion-brew/rotating-text";
import AnimatedText from "./AnimatedText";
import styles from "./HomeFaq.module.css";
import { homeQuestions as questions } from "../home-faq-data";


function FaqQuestion({ id, question, answer }: (typeof questions)[number]) {
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const expanded = hovered || pinned;
  const answerId = `faq-answer-${id}`;

  function close() {
    setHovered(false);
    setPinned(false);
  }

  return (
    <div
      className={styles.row}
      onPointerEnter={(event) => { if (event.pointerType === "mouse") setHovered(true); }}
      onPointerLeave={() => setHovered(false)}
    >
      <h3>
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={answerId}
          onClick={() => { if (pinned) close(); else setPinned(true); }}
          onKeyDown={(event) => { if (event.key === "Escape" && expanded) close(); }}
        >
          {question}
          <span className={styles.indicator} aria-hidden="true" />
        </button>
      </h3>
      <div id={answerId} className={styles.answer} data-expanded={expanded} aria-hidden={!expanded}>
        <div><p>{answer}</p></div>
      </div>
    </div>
  );
}

export default function HomeFaq() {
  return (
    <section className={styles.section} id="faq" data-home-reveal aria-labelledby="faq-heading">
      <div className={styles.inner}>
        <div className={styles.heading}>
          <AnimatedText as="h2" id="faq-heading" label="Frequently Asked Questions.">Frequently Asked <em>Questions.</em></AnimatedText>
          <RotatingText text="Digital Innovation • Creative Technology • " label="Digital Innovation and Creative Technology" size={120} duration={30} boost={2} className={styles.ring} />
        </div>
        <div>{questions.map((question) => <FaqQuestion key={question.id} {...question} />)}</div>
      </div>
    </section>
  );
}
