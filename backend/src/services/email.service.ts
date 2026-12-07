// src/services/email.service.ts
// Sends transactional email via MSG91's template-based Email API (see
// config/msg91Email.ts), in-process, fire-and-forget. Call sites `await` this
// function, but the await resolves near-instantly — the retry loop below runs
// in the background via `void withRetry(...)`, NOT inside the awaited call.
// This matters: several call sites (e.g. auth.controller.ts's OTP login) have
// no inner try/catch, so if this function actually blocked on retries, a
// slow/flaky MSG91 send would surface as a request timeout instead of a
// background retry.

import { getStoreBranding } from "./branding.service";
import { sendMsg91TemplateEmail, Msg91TemplateEmailData } from "../config/msg91Email";
import { withRetry } from "../utils/retry";
import logger from "../utils/logger";

export type EmailJobData = Msg91TemplateEmailData;

export const sendEmail = async (data: EmailJobData): Promise<void> => {
  // Dynamically resolve full store branding (Company/Store name, logo, URLs, support info)
  const branding = await getStoreBranding();

  const resolvedFromName = data.fromName || branding.storeName;

  // Injects complete dynamic white-label branding variables into the email template
  const dynamicVariables: Record<string, string> = {
    COMPANY_NAME: branding.storeName,
    STORE_NAME: branding.storeName,
    STORE_LOGO: branding.storeLogo,
    STORE_TAGLINE: branding.storeTagline,
    STORE_URL: branding.storeUrl,
    WEBSITE_URL: branding.storeUrl,
    SUPPORT_EMAIL: branding.supportEmail,
    SUPPORT_PHONE: branding.supportPhone,
    TRACK_ORDER_URL: `${branding.storeUrl.replace(/\/+$/, "")}/order-track`,
    ...data.variables,
  };

  void withRetry(
    () =>
      sendMsg91TemplateEmail({
        ...data,
        fromName: resolvedFromName,
        variables: dynamicVariables,
      }),
    { attempts: 3, baseDelayMs: 5000, backoff: "exponential" },
  )
    .then(() => logger.info(`[email] sent → ${data.to} (as "${resolvedFromName}")`))
    .catch((err) => logger.error(`[email] all attempts failed for ${data.to}`, err));
};
