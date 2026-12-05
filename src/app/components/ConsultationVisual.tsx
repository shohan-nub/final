"use client";

import { Database, Calendar, Mail, Folder } from "lucide-react";
import { motion } from "motion/react";
import { MessageComposer } from "./motion-brew/cta/message-composer";
import { ColumnCard } from "./motion-brew/cta/column-card";
import { EventCard } from "./motion-brew/cta/event-card";
import { MetricSplit } from "./motion-brew/cta/metric-split";
import { MonthCalendar } from "./motion-brew/cta/month-calendar";
import { RoadmapCard } from "./motion-brew/cta/roadmap-card";
import { ToastStack } from "./motion-brew/cta/toast-stack";
import { IntegrationHub } from "./motion-brew/cta/integration-hub";
import styles from "./ConsultationVisual.module.css";

const systems = [
  { label: "Mail", icon: Mail },
  { label: "Calendar", icon: Calendar },
  { label: "Database", icon: Database },
  { label: "Files", icon: Folder },
];

const scenes = [
  ["message-composer", MessageComposer],
  ["column-card", ColumnCard],
  ["event-card", EventCard],
  ["metric-split", MetricSplit],
  ["month-calendar", MonthCalendar],
  ["roadmap-card", RoadmapCard],
  ["toast-stack", ToastStack],
  ["integration-hub", IntegrationScene],
] as const;

function IntegrationScene({ still }: { still: boolean }) {
  return <IntegrationHub apps={systems} staticMotion={still} />;
}

export default function ConsultationVisual({ active, visible, still }: {
  active: number;
  visible: boolean;
  still: boolean;
}) {
  const index = active % scenes.length;
  const [name, Scene] = scenes[index];

  return (
    <div aria-hidden="true" inert className={styles.stage} data-visual-index={index} data-visual-concept={name}>
      {visible && (
        <motion.div key={name + still} className={styles.frame}
          initial={still ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: still ? 0 : 0.8, ease: [0.22, 1, 0.36, 1] }}>
          <Scene still={still} />
        </motion.div>
      )}
    </div>
  );
}
