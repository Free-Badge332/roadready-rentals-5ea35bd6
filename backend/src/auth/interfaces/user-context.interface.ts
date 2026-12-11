export type AppRole = 'admin' | 'owner' | 'renter';

export interface UserContext {
  id: string; // Supabase auth.users UUID (sub)
  email: string;
  roles: AppRole[];
  accountStatus: 'active' | 'suspended';
  verified: boolean;
  fullName: string;
}

export interface JwtPayload {
  sub: string;
  email?: string;
  aud: string;
  iss: string;
  exp: number;
  iat: number;
  role?: string;
  app_metadata?: {
    provider?: string;
    providers?: string[];
  };
  user_metadata?: {
    full_name?: string;
    role?: string;
  };
}
