# Project Workflow System Documentation

## Overview

This document describes the complete project workflow system that enables editors to accept projects and clients to review or reject submissions.

## Architecture

### Tech Stack
- **Frontend**: React with TypeScript
- **Backend**: Supabase (PostgreSQL + Auth)
- **Real-time**: Supabase Realtime subscriptions
- **State Management**: React hooks with local state

## Database Schema

### Projects Table

The `projects` table has been enhanced with the following new columns:

```sql
- project_accepted_at: timestamptz      -- When editor accepted the project
- project_submitted_at: timestamptz     -- When editor submitted work
- rejection_reason: text                -- Why client rejected (if applicable)
- rejection_count: integer              -- Number of times project was rejected
```

### Project Status Flow

```
open → pending → submitted → completed
  ↑       ↓
  └─ rejected (loops back to open)
```

**Status Definitions:**
- `open`: Available for editors to accept
- `pending`: Accepted by editor, work in progress
- `submitted`: Editor submitted work for review
- `completed`: Client approved the work
- `rejected`: Client rejected, reopened for other editors
- `cancelled`: Client cancelled the project

### Project Submissions Table

New table to track all work submissions:

```sql
CREATE TABLE project_submissions (
  id uuid PRIMARY KEY,
  project_id uuid REFERENCES projects(id),
  editor_id uuid REFERENCES auth.users(id),
  submission_url text NOT NULL,
  submission_notes text,
  submitted_at timestamptz,
  status text CHECK (status IN ('pending_review', 'approved', 'rejected')),
  reviewed_at timestamptz,
  review_notes text,
  created_at timestamptz
);
```

## Database Functions

### 1. accept_project(project_id, editor_id)

**Purpose**: Allows an editor to accept an open project

**Logic**:
- Validates project exists and is `open`
- Checks project isn't already assigned
- Updates project status to `pending`
- Assigns editor_id
- Records acceptance timestamp

**Returns**: `{ success: boolean, message: string }`

### 2. reject_project(project_id, client_id, rejection_reason)

**Purpose**: Allows a client to reject a project and reopen it

**Logic**:
- Validates client owns the project
- Can only reject `pending` or `submitted` projects
- Resets project to `open` status
- Clears editor assignment
- Clears submission URL
- Increments rejection_count
- Records rejection reason
- Marks submissions as rejected

**Returns**: `{ success: boolean, message: string }`

### 3. approve_project(project_id, client_id, rating, feedback)

**Purpose**: Allows a client to approve and complete a project

**Logic**:
- Validates client owns the project
- Can only approve `submitted` or `pending` projects
- Updates status to `completed`
- Records rating and feedback
- Marks submissions as approved

**Returns**: `{ success: boolean, message: string }`

## Service Layer

### projectService.ts

Provides clean API for all project operations:

```typescript
// Editor operations
acceptProject(projectId, editorId)
fetchAvailableProjects()
fetchEditorPendingProjects(editorId)
submitProjectWork(projectId, submissionUrl, notes)

// Client operations
fetchClientProjectsForReview(clientId)
rejectProject(projectId, clientId, reason)
approveProject(projectId, clientId, rating, feedback)

// Real-time subscriptions
subscribeToProjectChanges(projectId, callback)
subscribeToAllProjects(callback)
```

## User Workflows

### Editor Workflow

#### 1. Find Projects (EditorFindProjectsPage)

**Features**:
- Browse all `open` projects (no editor assigned)
- Search by title/description
- Filter by skills
- Sort by newest, budget, or deadline
- View client ratings
- Chat with client before accepting
- Accept project with one click

**Real-time Updates**:
- Automatically refreshes when projects are added/removed
- Projects disappear when accepted by another editor

#### 2. My Projects (EditorMyProjectsPage)

**Features**:
- View all `pending` projects (accepted but not submitted)
- See project details and deadlines
- Chat with client
- Submit work with URL and notes
- Real-time status updates

**Submission Process**:
1. Editor pastes Google Drive/Dropbox link
2. Optionally adds submission notes
3. Clicks "Submit for Review"
4. Project status changes to `submitted`
5. Project removed from editor's pending list

### Client Workflow

#### 1. Projects for Review (ClientMyProjectsPage)

**Features**:
- View all projects with status `pending` or `submitted`
- See assigned editor name
- View submission links (for submitted projects)
- Approve or reject submissions
- Track rejection history

**Review Process**:

**For Submitted Projects**:
1. Client clicks "View Submission" to review work
2. Two options:
   - **Approve**: Opens rating modal
     - Rate editor 1-5 stars
     - Provide optional feedback
     - Project marked as `completed`
   - **Reject**: Opens rejection modal
     - Provide optional rejection reason
     - Project reopened as `open`
     - Editor assignment cleared
     - Rejection count incremented

**For Pending Projects**:
- Shows "Waiting for submission..." status
- Can reject if editor is taking too long
- Same rejection flow as submitted projects

## Real-time Features

### Automatic Updates

Both editor and client pages subscribe to project changes:

```typescript
subscribeToAllProjects((payload) => {
  // Automatically refetch projects when changes occur
  fetchProjects();
});
```

**Triggers**:
- Project accepted by editor
- Work submitted by editor
- Project approved by client
- Project rejected by client

**Benefits**:
- No manual refresh needed
- Instant UI updates
- Prevents race conditions
- Better user experience

## Security & Permissions

### Row Level Security (RLS)

All tables have RLS enabled with policies:

**Projects**:
- All authenticated users can read
- Only project owner (client) can insert
- Only client or assigned editor can update

**Project Submissions**:
- Editors can view their own submissions
- Clients can view submissions for their projects
- Editors can insert their own submissions
- Clients can update submissions (for review)

### Function Security

All database functions use `SECURITY DEFINER` with validation:
- Verify user owns the resource
- Check project status before operations
- Prevent unauthorized access

## Error Handling

### Service Layer

All service functions return consistent format:

```typescript
{
  success: boolean;
  message: string;
}
```

### UI Layer

- Loading states during operations
- Disabled buttons to prevent double-clicks
- User-friendly error messages
- Automatic retry on connection failures

## Migration Guide

### Running the Migration

```bash
# Apply the migration to your Supabase project
psql -h your-db-host -U postgres -d postgres -f supabase/migrations/20260225000000_project_workflow_system.sql
```

Or use Supabase CLI:

```bash
supabase db push
```

### Data Migration

Existing projects with status `pending` and no `editor_id` will be automatically updated to `open` status.

## Testing Checklist

### Editor Tests
- [ ] Can view available projects
- [ ] Can accept a project
- [ ] Project appears in "My Projects" after acceptance
- [ ] Can submit work with URL
- [ ] Project disappears after submission
- [ ] Real-time updates work when other editors accept projects

### Client Tests
- [ ] Can view pending projects
- [ ] Can view submitted projects with links
- [ ] Can approve project with rating
- [ ] Can reject project with reason
- [ ] Rejected project reopens for other editors
- [ ] Rejection count increments correctly
- [ ] Real-time updates work when editors submit

### Integration Tests
- [ ] Editor accepts → Client sees in review list
- [ ] Editor submits → Client sees submission link
- [ ] Client rejects → Project reopens for editors
- [ ] Client approves → Project marked completed
- [ ] Multiple rejections tracked correctly

## Performance Considerations

### Indexes

The migration creates indexes on:
- `projects.status`
- `projects.editor_id`
- `projects.client_id`
- `project_submissions.project_id`
- `project_submissions.editor_id`
- `project_submissions.status`

### Query Optimization

- Use specific status filters to reduce data
- Fetch only necessary columns
- Batch profile lookups for editor/client names
- Use real-time subscriptions instead of polling

## Future Enhancements

### Potential Features
1. **Revision System**: Allow clients to request specific changes
2. **Milestone Payments**: Split projects into phases
3. **Dispute Resolution**: Admin intervention for conflicts
4. **Auto-rejection**: Automatically reject if editor doesn't submit by deadline
5. **Editor Notifications**: Email/push when project is rejected
6. **Client Notifications**: Email/push when work is submitted
7. **Project History**: Track all status changes with timestamps
8. **File Uploads**: Direct file upload instead of external links

## Troubleshooting

### Common Issues

**Projects not appearing for editors**:
- Check project status is `open`
- Verify `editor_id` is NULL
- Check RLS policies

**Can't accept project**:
- Verify user has `editor` role
- Check project hasn't been accepted by another editor
- Review browser console for errors

**Real-time not working**:
- Verify Supabase Realtime is enabled
- Check subscription is properly cleaned up
- Ensure project ID filter is correct

**Rejection not working**:
- Verify user is the project owner (client)
- Check project status is `pending` or `submitted`
- Review function logs in Supabase dashboard

## API Reference

### Service Functions

#### acceptProject
```typescript
acceptProject(projectId: string, editorId: string): Promise<AcceptProjectResult>
```

#### rejectProject
```typescript
rejectProject(
  projectId: string, 
  clientId: string, 
  rejectionReason?: string
): Promise<RejectProjectResult>
```

#### approveProject
```typescript
approveProject(
  projectId: string,
  clientId: string,
  rating?: number,
  feedback?: string
): Promise<ApproveProjectResult>
```

#### submitProjectWork
```typescript
submitProjectWork(
  projectId: string,
  submissionUrl: string,
  submissionNotes?: string
): Promise<{ success: boolean; message: string }>
```

## Support

For issues or questions:
1. Check Supabase logs for database errors
2. Review browser console for client-side errors
3. Verify environment variables are set correctly
4. Check RLS policies in Supabase dashboard
