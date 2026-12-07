import { describe, expect, test } from "bun:test";
import { isCampusFeedAdmin, isOpportunityAdmin } from "./roles";

describe("opportunity administrator role", () => {
  test("matches configured administrator emails without case sensitivity", () => {
    const previousValue = process.env.OPPORTUNITY_ADMIN_EMAILS;
    process.env.OPPORTUNITY_ADMIN_EMAILS = "admin@example.com, moderator@example.com";
    try {
      expect(isOpportunityAdmin("ADMIN@example.com")).toBe(true);
      expect(isOpportunityAdmin("moderator@example.com")).toBe(true);
      expect(isOpportunityAdmin("student@example.com")).toBe(false);
    } finally {
      if (previousValue === undefined) delete process.env.OPPORTUNITY_ADMIN_EMAILS;
      else process.env.OPPORTUNITY_ADMIN_EMAILS = previousValue;
    }
  });

  test("keeps campus feed moderators separate from opportunity administrators", () => {
    const previousValue = process.env.CAMPUS_FEED_ADMIN_EMAILS;
    process.env.CAMPUS_FEED_ADMIN_EMAILS = "moderator@example.com";
    try {
      expect(isCampusFeedAdmin("MODERATOR@example.com")).toBe(true);
      expect(isCampusFeedAdmin("student@example.com")).toBe(false);
      expect(isOpportunityAdmin("moderator@example.com")).toBe(false);
    } finally {
      if (previousValue === undefined) delete process.env.CAMPUS_FEED_ADMIN_EMAILS;
      else process.env.CAMPUS_FEED_ADMIN_EMAILS = previousValue;
    }
  });
});
