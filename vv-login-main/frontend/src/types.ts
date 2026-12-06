export interface PublicUser {
  id: string;
  name: string;
  dept: string;
  email: string;
  profilePicture?: string;
  college?: string;
  degree?: string;
  experienceYears?: number;
  branch?: string;
  graduationYear?: number;
  skills?: string[];
  interests?: string[];
  projects?: string[];
  certifications?: string[];
  careerPreferences?: string[];
  hasLegacyResume?: boolean;
  resumeFile?: {
    id: string;
    filename: string;
    mimeType: string;
    size: number;
  } | null;
  certificateFiles?: Array<{
    id: string;
    filename: string;
    mimeType: string;
    size: number;
    title?: string;
  }>;
  collegeVerification?: "none" | "pending" | "verified" | "rejected";
  profileVisibility?: "public" | "connections" | "private";
  theme?: "light" | "dark" | "system";
  opportunityInAppNotifications?: boolean;
  opportunityEmailNotifications?: boolean;
  isOpportunityAdmin?: boolean;
}

export interface ApiResponse {
  message: string;
  user?: PublicUser;
}
