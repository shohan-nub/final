import { Suspense } from "react";
import ProcessCards from "@/components/admin/ProcessCards";
import styles from "@/components/admin/admin.module.css";

function ProcessCardsLoading() {
  return <>
    <div className={styles.heading}>
      <div>
        <h1>Process Cards</h1>
        <p>Customize the four interactive process cards on the homepage.</p>
      </div>
    </div>
    <div className={styles.loading} role="status" aria-live="polite">
      Loading process card editor…
    </div>
  </>;
}

export default function Page() {
  return <Suspense fallback={<ProcessCardsLoading />}><ProcessCards /></Suspense>;
}
