
export interface User {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: 'user' | 'admin' | 'client' | 'editor';
  createdAt: string;
  subscription_status?: 'active' | 'inactive';
  plan_name?: string;
  subscription_expiry?: string;
}

export interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
}

export interface LoginResponse {
  success: boolean;
  message?: string;
  user?: User;
}

export enum AnalyticsRange {
  WEEK = 'week',
  MONTH = 'month',
  YEAR = 'year'
}

export interface Project {
  id: string;
  client_id: string;
  editor_id?: string;
  title: string;
  description: string;
  budget: string;
  deadline: string;
  status: 'open' | 'pending' | 'in_progress' | 'submitted' | 'completed' | 'cancelled' | 'rejected';
  submission_url?: string;
  created_at: string;
  project_accepted_at?: string;
  project_submitted_at?: string;
  rejection_reason?: string;
  rejection_count?: number;
  rating?: number;
  feedback?: string;
  skills?: string;
  experience_level?: string;
}

export interface ProjectSubmission {
  id: string;
  project_id: string;
  editor_id: string;
  submission_url: string;
  submission_notes?: string;
  submitted_at: string;
  status: 'pending_review' | 'approved' | 'rejected';
  reviewed_at?: string;
  review_notes?: string;
  created_at: string;
}
