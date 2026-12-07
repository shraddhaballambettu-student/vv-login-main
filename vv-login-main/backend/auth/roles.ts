function isListedEmail(email: string, setting: string | undefined): boolean {
  const allowedEmails = new Set(
    (setting ?? "")
      .split(",")
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean)
  );
  return allowedEmails.has(email.toLowerCase());
}

export function isOpportunityAdmin(email: string): boolean {
  return isListedEmail(email, process.env.OPPORTUNITY_ADMIN_EMAILS);
}

export function isCampusFeedAdmin(email: string): boolean {
  return isListedEmail(email, process.env.CAMPUS_FEED_ADMIN_EMAILS);
}
