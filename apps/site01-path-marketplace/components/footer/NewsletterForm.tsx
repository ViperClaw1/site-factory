"use client";

import { useT } from "@/lib/i18n";
import { useState, type FormEvent } from "react";

// Moved here from the old footer without changes. It still sends nothing and
// asks for no consent; another package replaces it.
export function NewsletterForm() {
  const { t } = useT();
  const [subscribed, setSubscribed] = useState(false);

  // No newsletter provider is wired up: acknowledge locally, send nothing.
  function handleSubscribe(event: FormEvent) {
    event.preventDefault();
    setSubscribed(true);
  }

  if (subscribed) return <p className="mt-4 text-sm font-semibold text-pink">{t("footer.subscribed")}</p>;

  return (
    <form onSubmit={handleSubscribe} className="mt-4 flex">
      <input
        type="email"
        required
        aria-label={t("footer.newsletter")}
        placeholder={t("footer.emailPlaceholder")}
        className="min-w-0 flex-1 border border-black/10 bg-white px-3 py-2.5 text-sm outline-none focus:border-pink"
      />
      <button
        type="submit"
        aria-label={t("footer.subscribe")}
        className="flex w-11 items-center justify-center bg-pink text-white transition-colors hover:bg-pink-dark"
      >
        <i className="fa-solid fa-arrow-right" aria-hidden="true" />
      </button>
    </form>
  );
}
