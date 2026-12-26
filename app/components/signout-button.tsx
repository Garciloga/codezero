"use client";

import {useState} from "react";
import {useLanguage} from "./localization/provider";
import {pocketMenuCopy} from "../../lib/horizonte/pocket-menu";
import styles from "./signout-button.module.css";

type Placement = "mobile" | "desktop" | "profile";

export default function SignOutButton({placement="profile"}:{placement?:Placement}) {
  const t=pocketMenuCopy(useLanguage().locale);
  const [confirming,setConfirming]=useState(false);
  return (
    <form className={`${styles.form} ${styles[placement]}`} method="post" action="/api/auth/signout">
      {!confirming ? (
        <button type="button" className={styles.button} onClick={()=>setConfirming(true)}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
            <path d="m16 17 5-5-5-5M21 12H9"/>
          </svg>
          <span>{t.signOut}</span>
        </button>
      ) : (
        <div className={styles.confirm} role="group" aria-label={t.confirmLabel}>
          <p>{t.confirm}</p>
          <div className={styles.actions}>
            <button type="submit" className={styles.button}>{t.yes}</button>
            <button type="button" className={styles.cancel} onClick={()=>setConfirming(false)}>{t.cancel}</button>
          </div>
        </div>
      )}
    </form>
  );
}
