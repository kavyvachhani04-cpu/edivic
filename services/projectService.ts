import { supabase } from '../lib/supabase';
import { Project } from '../types';

export interface AcceptProjectResult {
  success: boolean;
  message: string;
}

export interface RejectProjectResult {
  success: boolean;
  message: string;
}

export interface ApproveProjectResult {
  success: boolean;
  message: string;
}

/**
 * Editor accepts an open project
 */
export const acceptProject = async (
  projectId: string,
  editorId: string
): Promise<AcceptProjectResult> => {
  try {
    const { data, error } = await supabase.rpc('accept_project', {
      p_project_id: projectId,
      p_editor_id: editorId,
    });

    if (error) throw error;

    return data as AcceptProjectResult;
  } catch (error: any) {
    console.error('Error accepting project:', error);
    return {
      success: false,
      message: error.message || 'Failed to accept project',
    };
  }
};

/**
 * Client rejects a project and reopens it
 */
export const rejectProject = async (
  projectId: string,
  clientId: string,
  rejectionReason?: string
): Promise<RejectProjectResult> => {
  try {
    const { data, error } = await supabase.rpc('reject_project', {
      p_project_id: projectId,
      p_client_id: clientId,
      p_rejection_reason: rejectionReason || null,
    });

    if (error) throw error;

    return data as RejectProjectResult;
  } catch (error: any) {
    console.error('Error rejecting project:', error);
    return {
      success: false,
      message: error.message || 'Failed to reject project',
    };
  }
};

/**
 * Client approves and completes a project
 */
export const approveProject = async (
  projectId: string,
  clientId: string,
  rating?: number,
  feedback?: string
): Promise<ApproveProjectResult> => {
  try {
    const { data, error } = await supabase.rpc('approve_project', {
      p_project_id: projectId,
      p_client_id: clientId,
      p_rating: rating || null,
      p_feedback: feedback || null,
    });

    if (error) throw error;

    return data as ApproveProjectResult;
  } catch (error: any) {
    console.error('Error approving project:', error);
    return {
      success: false,
      message: error.message || 'Failed to approve project',
    };
  }
};

/**
 * Fetch projects available for editors (status = 'open')
 */
export const fetchAvailableProjects = async (): Promise<Project[]> => {
  try {
    const { data, error } = await supabase
      .from('projects')
      .select('*')
      .eq('status', 'open')
      .is('editor_id', null)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('Error fetching available projects:', error);
    return [];
  }
};

/**
 * Fetch editor's pending projects (status = 'pending')
 */
export const fetchEditorPendingProjects = async (
  editorId: string
): Promise<Project[]> => {
  try {
    const { data, error } = await supabase
      .from('projects')
      .select('*')
      .eq('editor_id', editorId)
      .eq('status', 'pending')
      .order('project_accepted_at', { ascending: false });

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('Error fetching pending projects:', error);
    return [];
  }
};

/**
 * Fetch editor's in-progress projects
 */
export const fetchEditorInProgressProjects = async (
  editorId: string
): Promise<Project[]> => {
  try {
    const { data, error } = await supabase
      .from('projects')
      .select('*')
      .eq('editor_id', editorId)
      .eq('status', 'in_progress')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('Error fetching in-progress projects:', error);
    return [];
  }
};

/**
 * Fetch client's projects for review (status = 'pending' or 'submitted')
 */
export const fetchClientProjectsForReview = async (
  clientId: string
): Promise<Project[]> => {
  try {
    const { data, error } = await supabase
      .from('projects')
      .select('*')
      .eq('client_id', clientId)
      .in('status', ['pending', 'submitted'])
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('Error fetching projects for review:', error);
    return [];
  }
};

/**
 * Submit project work (editor marks as submitted)
 */
export const submitProjectWork = async (
  projectId: string,
  submissionUrl: string,
  submissionNotes?: string
): Promise<{ success: boolean; message: string }> => {
  try {
    // Update project status to submitted
    const { error: projectError } = await supabase
      .from('projects')
      .update({
        status: 'submitted',
        submission_url: submissionUrl,
        project_submitted_at: new Date().toISOString(),
      })
      .eq('id', projectId);

    if (projectError) throw projectError;

    // Get editor_id from project
    const { data: project } = await supabase
      .from('projects')
      .select('editor_id')
      .eq('id', projectId)
      .single();

    if (!project?.editor_id) {
      throw new Error('Editor not found for project');
    }

    // Create submission record
    const { error: submissionError } = await supabase
      .from('project_submissions')
      .insert({
        project_id: projectId,
        editor_id: project.editor_id,
        submission_url: submissionUrl,
        submission_notes: submissionNotes,
        status: 'pending_review',
      });

    if (submissionError) throw submissionError;

    return { success: true, message: 'Work submitted successfully' };
  } catch (error: any) {
    console.error('Error submitting work:', error);
    return {
      success: false,
      message: error.message || 'Failed to submit work',
    };
  }
};

/**
 * Real-time subscription for project status changes
 */
export const subscribeToProjectChanges = (
  projectId: string,
  callback: (payload: any) => void
) => {
  return supabase
    .channel(`project:${projectId}`)
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'projects',
        filter: `id=eq.${projectId}`,
      },
      callback
    )
    .subscribe();
};

/**
 * Real-time subscription for all projects (for dashboards)
 */
export const subscribeToAllProjects = (callback: (payload: any) => void) => {
  return supabase
    .channel('all-projects')
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'projects',
      },
      callback
    )
    .subscribe();
};
