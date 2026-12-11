"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

const key = "kinledger.appearance";
function subscribe(callback: () => void) {
  window.addEventListener("appearance-change", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("appearance-change", callback);
    window.removeEventListener("storage", callback);
  };
}

export function AppearanceSettings() {
  const mode = useSyncExternalStore(subscribe, () => document.documentElement.dataset.theme === "dark" ? "dark" : "light", () => "light");
  function choose(next: "light" | "dark") {
    document.documentElement.setAttribute("data-theme", next);
    try { localStorage.setItem(key, next); } catch { /* The current page still uses the selected theme. */ }
    window.dispatchEvent(new Event("appearance-change"));
  }
  return <fieldset className="appearance-settings">
    <legend>Appearance</legend>
    <p>Choose light or dark mode. Your choice is saved in this browser.</p>
    <div className="appearance-options">
      {(["light", "dark"] as const).map((value) => <label key={value}>
        <input type="radio" name="appearance" value={value} checked={mode === value} onChange={() => choose(value)} />
        {value === "light" ? <Sun size={19} /> : <Moon size={19} />}
        {value === "light" ? "Light mode" : "Dark mode"}
      </label>)}
    </div>
  </fieldset>;
}
