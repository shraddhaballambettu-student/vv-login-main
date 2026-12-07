import { describe, expect, test } from "bun:test";
import {
  canDiscoverStudent,
  connectionParticipantForViewer,
  effectiveConnectionsByStudent,
  incomingRequestForViewer,
  type ConnectionParticipant,
  type StudentConnectionRecord,
} from "./ecosystem";

const currentUserId = "current-user";
const otherUserId = "other-user";

function connection(
  id: string,
  status: StudentConnectionRecord["status"],
  requester = currentUserId,
  recipient = otherUserId,
  updatedAt = 1
): StudentConnectionRecord {
  return { id, status, requester, recipient, updatedAt };
}

function profile(profileVisibility: string): ConnectionParticipant {
  return {
    _id: { toString: () => otherUserId },
    name: "Actual Student Name",
    dept: "Computer Science",
    college: "Example College",
    degree: "B.Tech",
    graduationYear: 2028,
    profilePicture: "/private-photo.png",
    skills: ["TypeScript"],
    interests: ["Web development"],
    profileVisibility,
  };
}

describe("student connection privacy", () => {
  test("uses an accepted relationship for connection-only discovery", () => {
    const effective = effectiveConnectionsByStudent(
      [connection("accepted-id", "accepted")],
      currentUserId
    ).get(otherUserId);

    expect(effective).toEqual({
      id: "accepted-id",
      status: "accepted",
      direction: "outgoing",
    });
    expect(canDiscoverStudent("connections", effective)).toBe(true);
  });

  test("keeps public profiles visible without a connection", () => {
    const publicProfile = profile("public");
    expect(canDiscoverStudent("public")).toBe(true);
    expect(connectionParticipantForViewer(publicProfile, currentUserId)).toBe(publicProfile);
  });

  test("keeps private profiles hidden even when a relationship is accepted", () => {
    const accepted = effectiveConnectionsByStudent(
      [connection("accepted-id", "accepted")],
      currentUserId
    ).get(otherUserId);

    expect(canDiscoverStudent("private", accepted)).toBe(false);
    const privateProfile = profile("private");
    const redacted = connectionParticipantForViewer(privateProfile, currentUserId, accepted);
    expect(redacted._id).toBe(privateProfile._id);
    expect(redacted.name).toBe("Student");
    expect(Object.keys(redacted)).toEqual(["_id", "name"]);
  });

  test("hides connections-only profiles unless the effective relationship is accepted", () => {
    const pending = effectiveConnectionsByStudent(
      [connection("pending-id", "pending")],
      currentUserId
    ).get(otherUserId);
    const accepted = effectiveConnectionsByStudent(
      [connection("accepted-id", "accepted")],
      currentUserId
    ).get(otherUserId);

    expect(canDiscoverStudent("connections", pending)).toBe(false);
    expect(canDiscoverStudent("connections", accepted)).toBe(true);
    const connectionsProfile = profile("connections");
    const redacted = connectionParticipantForViewer(connectionsProfile, currentUserId, pending);
    expect(redacted._id).toBe(connectionsProfile._id);
    expect(redacted.name).toBe("Student");
    expect(Object.keys(redacted)).toEqual(["_id", "name"]);
    expect(connectionParticipantForViewer(connectionsProfile, currentUserId, accepted))
      .toBe(connectionsProfile);
  });

  test("keeps pending requests actionable while redacting an unauthorized requester profile", () => {
    const createdAt = new Date("2026-12-07T00:00:00.000Z");
    const effective = effectiveConnectionsByStudent(
      [connection("pending-id", "pending", otherUserId, currentUserId)],
      currentUserId
    ).get(otherUserId);
    const request = incomingRequestForViewer(
      "request-id",
      createdAt,
      profile("connections"),
      effective
    );

    expect(request).toEqual({
      id: "request-id",
      createdAt,
      requester: { id: otherUserId, name: "Student" },
    });
    expect(canDiscoverStudent("connections", effective)).toBe(false);
  });

  test("does not allow discovery through a blocked relationship", () => {
    const effective = effectiveConnectionsByStudent(
      [connection("blocked-id", "blocked", otherUserId, currentUserId)],
      currentUserId
    ).get(otherUserId);

    expect(effective).toEqual({
      id: "blocked-id",
      status: "blocked",
      direction: "incoming",
    });
    expect(canDiscoverStudent("connections", effective)).toBe(false);
  });

  test("a block takes precedence over an older accepted relationship", () => {
    const effective = effectiveConnectionsByStudent([
      connection("accepted-id", "accepted", currentUserId, otherUserId, 1),
      connection("blocked-id", "blocked", otherUserId, currentUserId, 2),
    ], currentUserId).get(otherUserId);

    expect(effective).toEqual({
      id: "blocked-id",
      status: "blocked",
      direction: "incoming",
    });
    expect(canDiscoverStudent("connections", effective)).toBe(false);

    const effectiveWithNewerAcceptance = effectiveConnectionsByStudent([
      connection("blocked-id", "blocked", otherUserId, currentUserId, 1),
      connection("newer-accepted-id", "accepted", currentUserId, otherUserId, 2),
    ], currentUserId).get(otherUserId);
    expect(effectiveWithNewerAcceptance?.status).toBe("blocked");
    expect(effectiveWithNewerAcceptance?.id).toBe("blocked-id");
    expect(canDiscoverStudent("connections", effectiveWithNewerAcceptance)).toBe(false);
  });

  test("reports pending outgoing requests with outgoing direction", () => {
    const effective = effectiveConnectionsByStudent(
      [connection("outgoing-id", "pending")],
      currentUserId
    ).get(otherUserId);

    expect(effective).toEqual({
      id: "outgoing-id",
      status: "pending",
      direction: "outgoing",
    });
    expect(canDiscoverStudent("connections", effective)).toBe(false);
  });

  test("reports pending incoming requests with incoming direction", () => {
    const effective = effectiveConnectionsByStudent(
      [connection("incoming-id", "pending", otherUserId, currentUserId)],
      currentUserId
    ).get(otherUserId);

    expect(effective).toEqual({
      id: "incoming-id",
      status: "pending",
      direction: "incoming",
    });
    expect(canDiscoverStudent("connections", effective)).toBe(false);
  });
});
