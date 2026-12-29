import type { ReactNode } from "react";
import type { PhoneCode } from "./phone";

const bands = <><path d="M0 0h24v16H0z" fill="#fff" /><path d="M0 0h24v5.33H0z" /><path d="M0 10.67h24V16H0z" fill="#009639" /></>;

const drawings: Record<PhoneCode, ReactNode> = {
  "970": <>{bands}<path d="M0 0l8 8-8 8z" fill="#ed2e38" /></>,
  "972": (
    <>
      <path d="M0 0h24v16H0z" fill="#fff" />
      <path d="M0 1.5h24V4H0zM0 12h24v2.5H0z" fill="#0038b8" />
      <path d="M12 5l2.6 4.5H9.4zM12 11L9.4 6.5h5.2z" fill="none" stroke="#0038b8" strokeWidth=".75" />
    </>
  ),
  "962": <>{bands}<path d="M0 0l12 8-12 8z" fill="#ce1126" /><path d="M2.2 8L3.33 7.63L2.92 6.51L3.91 7.17L4.52 6.15L4.63 7.34L5.81 7.18L4.95 8L5.81 8.82L4.63 8.66L4.52 9.85L3.91 8.83L2.92 9.49L3.33 8.37z" fill="#fff" /></>,
};

/** Drawn, because Windows shows a flag emoji as two letters. Put the country's name beside it. */
export function Flag({ code }: { code: PhoneCode }) {
  return <svg className="ui-flag" viewBox="0 0 24 16" aria-hidden="true" focusable="false">{drawings[code]}</svg>;
}
