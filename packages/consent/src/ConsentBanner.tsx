import type { Lang } from "@repo/i18n";
import { loadSharedMessages } from "@repo/i18n/shared-messages";
import { legalPath } from "@repo/sections";
import { ConsentUI, type ConsentClasses } from "./ConsentUI";
import { pickConsentMessages } from "./messages";

export interface ConsentBannerProps {
  lang: Lang;
  // Name of the site, put into the banner text.
  siteName: string;
  classes?: ConsentClasses;
}

// Server part: picks the strings of the language. The decision itself is read
// in the browser, so the page stays static.
export async function ConsentBanner({ lang, siteName, classes }: ConsentBannerProps) {
  const messages = pickConsentMessages(await loadSharedMessages(lang));
  return (
    <ConsentUI
      messages={messages}
      siteName={siteName}
      lang={lang}
      noticeHref={legalPath("cookies")}
      choicesHref={legalPath("privacy-choices")}
      classes={classes}
    />
  );
}
