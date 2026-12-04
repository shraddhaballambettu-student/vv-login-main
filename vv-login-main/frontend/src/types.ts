export interface PublicUser {
  id: string;
  name: string;
  dept: string;
  email: string;
}

export interface ApiResponse {
  message: string;
  user?: PublicUser;
}
