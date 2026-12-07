import { describe, expect, test } from "bun:test";
import {
  officialOpportunitySources,
  parseAicteInternships,
  parseIsroOpportunities,
  parseOfficialDate,
  parseUpscExaminations,
  parseUpscRecruitment,
} from "./opportunitySources";

describe("official opportunity source parsers", () => {
  test("registers the requested portals for monitoring without treating them as vacancy listings", () => {
    const manualSources = officialOpportunitySources.filter((source) => source.mode === "manual-verification");
    const requestedPortals = [
      "https://www.ncs.gov.in/",
      "https://employmentnews.gov.in/",
      "https://upsc.gov.in/",
      "https://ssc.gov.in/",
      "https://www.ibps.in/",
      "https://sbi.co.in/web/careers",
      "https://indianrailways.gov.in/",
      "https://www.isro.gov.in/Careers.html",
      "https://www.drdo.gov.in/",
      "https://www.indiapost.gov.in/",
      "https://pminternship.mca.gov.in/",
      "https://nats.education.gov.in/",
      "https://www.apprenticeshipindia.gov.in/",
      "https://intern.meity.gov.in/",
      "https://workforindia.niti.gov.in/intern/InternshipEntry/",
      "https://apps.dpiit.gov.in/internship/",
      "https://www.portals.moef.gov.in/internship/",
      "https://swayamplus.education.gov.in/",
      "https://www.tcs.com/careers",
      "https://www.infosys.com/careers/",
      "https://careers.wipro.com/",
      "https://www.accenture.com/in-en/careers",
      "https://www.amazon.jobs/",
      "https://www.google.com/about/careers/applications/",
      "https://careers.microsoft.com/",
      "https://www.ibm.com/careers",
    ];

    expect(manualSources).toHaveLength(requestedPortals.length);
    for (const url of requestedPortals) {
      const source = manualSources.find((item) => item.url === url);
      expect(source).toBeDefined();
      expect(source?.parser).toBeUndefined();
    }
  });

    test("registers AICTE as an automatic JSON internship source", () => {
    const source = officialOpportunitySources.find(
      (item) => item.id === "aicte-internship-catalogue"
    );

    expect(source).toBeDefined();
    expect(source?.mode).toBe("automatic");
    expect(source?.url).toContain("/api/v1/catalogue/internships");
    expect(source?.jsonParser).toBe(parseAicteInternships);
  });

    test("returns no internships for malformed AICTE API responses", () => {
    expect(parseAicteInternships(null, new Date())).toEqual([]);
    expect(parseAicteInternships({}, new Date())).toEqual([]);
    expect(parseAicteInternships({ items: "invalid" }, new Date())).toEqual([]);
  });
  test("parses verified AICTE internships and records official closures", () => {
    const now = new Date("2026-12-07T00:00:00+05:30");
    const data = {
      items: [
        {
          id: "test-123",
          title: "Software Developer Intern",
          organization: "Example Technologies",
          category: "Corporate",
          location: "Bengaluru",
          verified: true,
          isOpen: true,
          deadline: "2099-12-31",
          postedDate: "2026-12-04",
          qualification: ["B.Tech", "BCA"],
          specialisation: ["Computer Science"],
          graduationYears: [2027, 2028],
          requiredSkills: ["TypeScript", "React"],
        },
        {
          id: "unverified",
          title: "Unverified Internship",
          organization: "Example Org",
          verified: false,
          isOpen: true,
          deadline: "2099-12-31",
        },
        {
          id: "closed",
          title: "Portal-closed Internship",
          organization: "Example Org",
          verified: true,
          isOpen: false,
          deadline: "2099-12-31",
        },
      ],
    };

    const postings = parseAicteInternships(data, now);

    expect(postings).toHaveLength(2);
    expect(postings[0].title).toBe("Software Developer Intern");
    expect(postings[0].type).toBe("internship");
    expect(postings[0].status).toBe("open");
    expect(postings[0].officialNotificationUrl).toBe(
      "https://internship.aicte-india.org/internships/test-123"
    );
    expect(postings[0].officialApplicationUrl).toBeUndefined();
    expect(postings[0].applicationDeadline?.toISOString()).toBe(
      "2099-12-31T18:29:59.000Z"
    );
    expect(postings[0].degrees).toEqual(["B.Tech", "BCA"]);
    expect(postings[0].branches).toEqual(["Computer Science"]);
    expect(postings[0].graduationYears).toEqual([2027, 2028]);
    expect(postings[0].requiredSkills).toEqual(["TypeScript", "React"]);
    expect(postings[1].sourceKey).toBe("aicte-internship:closed");
    expect(postings[1].status).toBe("closed");
  });

  test("keeps expired or undated AICTE internships out of open status", () => {
    const data = {
      items: [
        {
          id: "expired",
          title: "Expired Internship",
          organization: "Example Org",
          verified: true,
          isOpen: true,
          deadline: "2020-01-01",
        },
        {
          id: "undated",
          title: "Undated Internship",
          organization: "Example Org",
          verified: true,
          isOpen: true,
        },
        {
          id: "invalid-date",
          title: "Invalid Date Internship",
          organization: "Example Org",
          verified: true,
          isOpen: true,
          deadline: "2026-02-31",
        },
      ],
    };

    const postings = parseAicteInternships(
      data,
      new Date("2026-12-07T00:00:00+05:30")
    );

    expect(postings).toHaveLength(3);
    expect(postings.find((item) => item.sourceKey.endsWith(":expired"))?.status).toBe("closed");
    expect(postings.find((item) => item.sourceKey.endsWith(":undated"))?.status).toBe("verification-required");
    expect(postings.find((item) => item.sourceKey.endsWith(":invalid-date"))?.status).toBe("verification-required");
  });

  test("parses a supported date and rejects invalid calendar dates", () => {
    expect(parseOfficialDate("19 Nov 2099", true)?.toISOString()).toBe("2099-11-19T18:29:59.000Z");
    expect(parseOfficialDate("27/11/2099")?.toISOString()).toBe("2099-11-27T06:30:00.000Z");
    expect(parseOfficialDate("31 Feb 2099")).toBeUndefined();
    expect(parseOfficialDate("Date to be announced")).toBeUndefined();
  });

  test("parses ISRO postings only when detail links are on the official host", () => {
    const html = `
      <table>
        <tr><td class="post">Scientist Engineer</td><td class="location">ISRO Centre</td>
          <td class="advNo">01/2099</td><td class="openDate">01 Nov 2099</td>
          <td class="closeDate">31 Dec 2099</td><td onclick="location.href='/careers/notice'"></td></tr>
        <tr><td class="post">Unverified posting</td><td class="location">Unknown</td>
          <td class="advNo">02/2099</td><td class="openDate">01 Nov 2099</td>
          <td class="closeDate">31 Dec 2099</td><td onclick="location.href='https://example.com/job'"></td></tr>
      </table>`;

    const postings = parseIsroOpportunities(html, new Date("2099-11-01T00:00:00Z"));
    expect(postings).toHaveLength(1);
    expect(postings[0].title).toBe("Scientist Engineer");
    expect(postings[0].officialNotificationUrl).toBe("https://www.isro.gov.in/careers/notice");
    expect(postings[0].status).toBe("open");
  });

  test("requires an application deadline for active exam eligibility", () => {
    const html = `
      <table>
        <tr><td>National Exam</td><td>Notice</td><td>Window</td><td>31 Dec 2099</td>
          <td><a href="/exam/notice">Details</a></td></tr>
        <tr><td>Long-link Exam</td><td>Notice</td><td>Window</td><td>31 Dec 2099</td>
          <td><a href="/exam/${"a".repeat(150)}">Details</a></td></tr>
      </table>`;
    const postings = parseUpscExaminations(html, new Date("2099-11-01T00:00:00Z"));
    expect(postings).toHaveLength(2);
    expect(postings[0].type).toBe("government-exam");
    expect(postings[0].status).toBe("open");
    expect(postings[0].officialApplicationUrl).toBe("https://upsconline.nic.in/");
    expect(postings[1].sourceKey.length).toBeLessThanOrEqual(128);
  });

  test("does not publish recruitment records without verified deadlines", () => {
    const html = `
      <table><tr><td>Advertisement No. - 01 - 2099</td><td>27/11/2099</td><td>792 KB</td>
        <td><a href="https://upsconline.nic.in/apply">Apply</a></td><td><button>View</button></td></tr></table>`;
    const postings = parseUpscRecruitment(html, new Date("2099-11-01T00:00:00Z"));
    expect(postings).toHaveLength(1);
    expect(postings[0].title).toBe("UPSC Recruitment — Advertisement No. - 01 - 2099");
    expect(postings[0].publishedAt?.toISOString()).toBe("2099-11-27T06:30:00.000Z");
    expect(postings[0].status).toBe("verification-required");
    expect(postings[0].officialApplicationUrl).toBe("https://upsconline.nic.in/apply");
  });
});
