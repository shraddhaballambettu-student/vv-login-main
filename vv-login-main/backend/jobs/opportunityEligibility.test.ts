import { describe, expect, test } from "bun:test";
import { determineEligibility } from "./opportunitySync";

describe("opportunity eligibility matching", () => {
  const opportunity = {
    degrees: ["B.Tech"],
    branches: ["CSE"],
    graduationYears: [],
    requiredSkills: [],
  };

  test("does not treat BCA as equivalent to B.Tech", () => {
    expect(determineEligibility(opportunity, {
      degree: "BCA",
      dept: "CSE",
      graduationYear: 2026,
      experienceYears: 0,
      skills: [],
    })).toBe("not-eligible");
  });

  test("marks a matching qualification and department eligible", () => {
    expect(determineEligibility(opportunity, {
      degree: "B.Tech",
      dept: "CSE",
      graduationYear: 2026,
      experienceYears: 0,
      skills: [],
    })).toBe("eligible");
  });

  test("keeps eligibility uncertain when required profile details are missing", () => {
    expect(determineEligibility(opportunity, {
      degree: "",
      dept: "CSE",
      graduationYear: 2026,
      experienceYears: 0,
      skills: [],
    })).toBe("potentially-eligible");
  });
});
