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

export interface GoogleAuthBody {
  credential: string;
  intent: "login" | "signup";
  dept?: string;
  rememberMe?: boolean;
}

// What the browser sends to update the logged-in user's profile
export interface UpdateProfileBody {
  name: string;
  dept: string;
  email: string;
}

// Every reply from our API has a message, and sometimes a user
export interface ApiResponse {
  message: string;
  user?: PublicUser; // "?" means this field is optional
}
