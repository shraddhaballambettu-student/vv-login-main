// ------------------------------------------------------------
// shared/types.ts
// Types used by BOTH the server and the browser code.
// Sharing them means the server and browser always agree on
// what the data looks like - TypeScript warns us if they don't.
// ------------------------------------------------------------

// The user info we send to the browser (never includes the password!)
export interface PublicUser {
  id: string;
  name: string;
  dept:string;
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

// What the browser sends to POST /api/signup
export interface SignupBody {
  name: string;
  dept:string;
  email: string;
  password: string;
}

// What the browser sends to POST /api/login
export interface LoginBody {
  email: string;
  password: string;
  rememberMe?: boolean;
}

// What the browser sends to update the logged-in user's profile
export interface UpdateProfileBody {
  name: string;
  dept: string;
  email: string;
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
  resumeUrl?: string;
  profileVisibility?: "public" | "connections" | "private";
  theme?: "light" | "dark" | "system";
  opportunityInAppNotifications?: boolean;
  opportunityEmailNotifications?: boolean;
}

// Every reply from our API has a message, and sometimes a user
export interface ApiResponse {
  message: string;
  user?: PublicUser; // "?" means this field is optional
}
