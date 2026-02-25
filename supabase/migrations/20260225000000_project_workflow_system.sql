-- Migration: Complete Project Workflow System
-- This migration adds support for editor acceptance and client review/rejection

-- 1. Update projects table to support new workflow
-- Add new columns if they don't exist
DO $$
BEGIN
    -- Add project_accepted_at timestamp
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'projects' AND column_name = 'project_accepted_at'
    ) THEN
        ALTER TABLE public.projects ADD COLUMN project_accepted_at timestamptz;
    END IF;

    -- Add project_submitted_at timestamp
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'projects' AND column_name = 'project_submitted_at'
    ) THEN
        ALTER TABLE public.projects ADD COLUMN project_submitted_at timestamptz;
    END IF;

    -- Add rejection_reason column
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'projects' AND column_name = 'rejection_reason'
    ) THEN
        ALTER TABLE public.projects ADD COLUMN rejection_reason text;
    END IF;

    -- Add rejection_count column
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'projects' AND column_name = 'rejection_count'
    ) THEN
        ALTER TABLE public.projects ADD COLUMN rejection_count integer DEFAULT 0;
    END IF;
END $$;

-- 2. Update status enum to include new states
-- Note: We're using text with check constraint, so we need to update the constraint
ALTER TABLE public.projects DROP CONSTRAINT IF EXISTS projects_status_check;
ALTER TABLE public.projects ADD CONSTRAINT projects_status_check 
    CHECK (status IN ('open', 'pending', 'in_progress', 'submitted', 'completed', 'cancelled', 'rejected'));

-- Update existing 'pending' status to 'open' for clarity
UPDATE public.projects SET status = 'open' WHERE status = 'pending' AND editor_id IS NULL;

-- 3. Create project_submissions table for tracking work submissions
CREATE TABLE IF NOT EXISTS public.project_submissions (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    editor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    submission_url text NOT NULL,
    submission_notes text,
    submitted_at timestamptz DEFAULT now() NOT NULL,
    status text CHECK (status IN ('pending_review', 'approved', 'rejected')) DEFAULT 'pending_review',
    reviewed_at timestamptz,
    review_notes text,
    created_at timestamptz DEFAULT now() NOT NULL
);

-- Enable RLS on project_submissions
ALTER TABLE public.project_submissions ENABLE ROW LEVEL SECURITY;

-- 4. Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_projects_status ON public.projects(status);
CREATE INDEX IF NOT EXISTS idx_projects_editor_id ON public.projects(editor_id);
CREATE INDEX IF NOT EXISTS idx_projects_client_id ON public.projects(client_id);
CREATE INDEX IF NOT EXISTS idx_project_submissions_project_id ON public.project_submissions(project_id);
CREATE INDEX IF NOT EXISTS idx_project_submissions_editor_id ON public.project_submissions(editor_id);
CREATE INDEX IF NOT EXISTS idx_project_submissions_status ON public.project_submissions(status);

-- 5. RLS Policies for project_submissions

-- Editors can view their own submissions
DROP POLICY IF EXISTS "Editors can view their submissions" ON public.project_submissions;
CREATE POLICY "Editors can view their submissions" 
    ON public.project_submissions FOR SELECT
    USING (auth.uid() = editor_id);

-- Clients can view submissions for their projects
DROP POLICY IF EXISTS "Clients can view submissions for their projects" ON public.project_submissions;
CREATE POLICY "Clients can view submissions for their projects" 
    ON public.project_submissions FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM public.projects p
            WHERE p.id = project_submissions.project_id
            AND p.client_id = auth.uid()
        )
    );

-- Editors can insert their own submissions
DROP POLICY IF EXISTS "Editors can create submissions" ON public.project_submissions;
CREATE POLICY "Editors can create submissions" 
    ON public.project_submissions FOR INSERT
    WITH CHECK (auth.uid() = editor_id);

-- Clients can update submissions for their projects (for review)
DROP POLICY IF EXISTS "Clients can update submissions for their projects" ON public.project_submissions;
CREATE POLICY "Clients can update submissions for their projects" 
    ON public.project_submissions FOR UPDATE
    USING (
        EXISTS (
            SELECT 1 FROM public.projects p
            WHERE p.id = project_submissions.project_id
            AND p.client_id = auth.uid()
        )
    );

-- 6. Update existing project policies to support new workflow
DROP POLICY IF EXISTS "Enable update for project owners and assigned editors" ON public.projects;
CREATE POLICY "Enable update for project owners and assigned editors" 
    ON public.projects FOR UPDATE
    USING (
        auth.uid() = client_id OR 
        auth.uid() = editor_id OR
        EXISTS (
            SELECT 1 FROM public.profiles
            WHERE id = auth.uid() AND role = 'admin'
        )
    );

-- 7. Create function to handle project acceptance by editor
CREATE OR REPLACE FUNCTION accept_project(
    p_project_id uuid,
    p_editor_id uuid
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_result json;
    v_project_status text;
    v_current_editor_id uuid;
BEGIN
    -- Check if project exists and is available
    SELECT status, editor_id INTO v_project_status, v_current_editor_id
    FROM public.projects
    WHERE id = p_project_id;

    IF NOT FOUND THEN
        RETURN json_build_object('success', false, 'message', 'Project not found');
    END IF;

    -- Check if project is open
    IF v_project_status != 'open' THEN
        RETURN json_build_object('success', false, 'message', 'Project is not available');
    END IF;

    -- Check if already assigned to another editor
    IF v_current_editor_id IS NOT NULL AND v_current_editor_id != p_editor_id THEN
        RETURN json_build_object('success', false, 'message', 'Project already assigned to another editor');
    END IF;

    -- Update project
    UPDATE public.projects
    SET 
        editor_id = p_editor_id,
        status = 'pending',
        project_accepted_at = now()
    WHERE id = p_project_id;

    RETURN json_build_object('success', true, 'message', 'Project accepted successfully');
END;
$$;

-- 8. Create function to handle project rejection by client
CREATE OR REPLACE FUNCTION reject_project(
    p_project_id uuid,
    p_client_id uuid,
    p_rejection_reason text DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_result json;
    v_project_client_id uuid;
    v_project_status text;
    v_submission_url text;
BEGIN
    -- Verify project ownership and get current status
    SELECT client_id, status, submission_url 
    INTO v_project_client_id, v_project_status, v_submission_url
    FROM public.projects
    WHERE id = p_project_id;

    IF NOT FOUND THEN
        RETURN json_build_object('success', false, 'message', 'Project not found');
    END IF;

    -- Verify client owns this project
    IF v_project_client_id != p_client_id THEN
        RETURN json_build_object('success', false, 'message', 'Unauthorized: You do not own this project');
    END IF;

    -- Can only reject projects that are pending or submitted
    IF v_project_status NOT IN ('pending', 'submitted') THEN
        RETURN json_build_object('success', false, 'message', 'Project cannot be rejected in current status');
    END IF;

    -- Update project: reset to open, clear editor assignment, increment rejection count
    UPDATE public.projects
    SET 
        status = 'open',
        editor_id = NULL,
        submission_url = NULL,
        rejection_reason = p_rejection_reason,
        rejection_count = COALESCE(rejection_count, 0) + 1,
        project_accepted_at = NULL,
        project_submitted_at = NULL
    WHERE id = p_project_id;

    -- Mark any pending submissions as rejected
    UPDATE public.project_submissions
    SET 
        status = 'rejected',
        reviewed_at = now(),
        review_notes = p_rejection_reason
    WHERE project_id = p_project_id
    AND status = 'pending_review';

    RETURN json_build_object(
        'success', true, 
        'message', 'Project rejected and reopened for other editors'
    );
END;
$$;

-- 9. Create function to handle project approval by client
CREATE OR REPLACE FUNCTION approve_project(
    p_project_id uuid,
    p_client_id uuid,
    p_rating integer DEFAULT NULL,
    p_feedback text DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_project_client_id uuid;
    v_project_status text;
    v_editor_id uuid;
BEGIN
    -- Verify project ownership
    SELECT client_id, status, editor_id
    INTO v_project_client_id, v_project_status, v_editor_id
    FROM public.projects
    WHERE id = p_project_id;

    IF NOT FOUND THEN
        RETURN json_build_object('success', false, 'message', 'Project not found');
    END IF;

    IF v_project_client_id != p_client_id THEN
        RETURN json_build_object('success', false, 'message', 'Unauthorized');
    END IF;

    IF v_project_status NOT IN ('submitted', 'pending') THEN
        RETURN json_build_object('success', false, 'message', 'Project cannot be approved in current status');
    END IF;

    -- Update project to completed
    UPDATE public.projects
    SET 
        status = 'completed',
        rating = p_rating,
        feedback = p_feedback
    WHERE id = p_project_id;

    -- Mark submissions as approved
    UPDATE public.project_submissions
    SET 
        status = 'approved',
        reviewed_at = now(),
        review_notes = p_feedback
    WHERE project_id = p_project_id
    AND status = 'pending_review';

    RETURN json_build_object('success', true, 'message', 'Project approved successfully');
END;
$$;

-- 10. Grant execute permissions on functions
GRANT EXECUTE ON FUNCTION accept_project(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION reject_project(uuid, uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION approve_project(uuid, uuid, integer, text) TO authenticated;

-- 11. Add helpful comments
COMMENT ON FUNCTION accept_project IS 'Allows an editor to accept an open project';
COMMENT ON FUNCTION reject_project IS 'Allows a client to reject a project and reopen it';
COMMENT ON FUNCTION approve_project IS 'Allows a client to approve and complete a project';
COMMENT ON TABLE project_submissions IS 'Tracks all work submissions for projects';
