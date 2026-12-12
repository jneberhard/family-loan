"use client";

import { useState } from "react";
import { PasswordInput } from "./password-input";

export function ChildLoginFields({ initialEmail = "", demoMode = false }: { initialEmail?: string; demoMode?: boolean }) {
  const [email, setEmail] = useState(initialEmail);
  return <>
    <label>Email address (optional)<input name="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Leave blank if your child has no email" />
      <small className="field-help">Without email, you manage the ledger and can show it to your child from your account. Adding email enables their own read-only sign-in.</small>
    </label>
    {email.trim() && !demoMode && <label>{initialEmail ? "Replacement temporary password" : "Temporary password"}
      <PasswordInput name="temporaryPassword" minLength={12} required={!initialEmail} placeholder={initialEmail ? "Leave blank to keep current password" : "12+ characters"} />
      <small className="field-help">{initialEmail ? "Optional. A replacement password must be changed at next sign-in." : "Required to enable child sign-in. They must change it at first sign-in."}</small>
    </label>}
    {!email.trim() && initialEmail && <p className="field-help">Saving without email removes the child’s sign-in and email reminders. Their ledger is preserved.</p>}
  </>;
}
