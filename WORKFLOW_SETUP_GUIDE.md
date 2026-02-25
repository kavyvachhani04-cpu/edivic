# Project Workflow Setup Guide

## Quick Start

This guide will help you set up the complete project workflow system in 5 minutes.

## Prerequisites

- Supabase project configured
- Environment variables set (`.env` file)
- Node.js and npm installed

## Step 1: Apply Database Migration

### Option A: Using Supabase CLI (Recommended)

```bash
# Install Supabase CLI if not already installed
npm install -g supabase

# Link to your project
supabase link --project-ref your-project-ref

# Apply migration
supabase db push
```

### Option B: Using SQL Editor

1. Open your Supabase Dashboard
2. Go to SQL Editor
3. Copy contents of `supabase/migrations/20260225000000_project_workflow_system.sql`
4. Paste and run the SQL

### Option C: Using psql

```bash
psql -h db.your-project.supabase.co -U postgres -d postgres -f supabase/migrations/20260225000000_project_workflow_system.sql
```

## Step 2: Verify Migration

Check that the following were created:

### New Columns in `projects` table:
```sql
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'projects' 
AND column_name IN ('project_accepted_at', 'project_submitted_at', 'rejection_reason', 'rejection_count');
```

### New Table `project_submissions`:
```sql
SELECT * FROM project_submissions LIMIT 1;
```

### New Functions:
```sql
SELECT routine_name 
FROM information_schema.routines 
WHERE routine_name IN ('accept_project', 'reject_project', 'approve_project');
```

## Step 3: Update Existing Projects

If you have existing projects with status `pending`, update them:

```sql
-- Update old 'pending' projects without editors to 'open'
UPDATE projects 
SET status = 'open' 
WHERE status = 'pending' AND editor_id IS NULL;
```

## Step 4: Install Dependencies

Make sure you have the required packages:

```bash
npm install @supabase/supabase-js
```

## Step 5: Test the Workflow

### Test as Editor

1. Login as an editor
2. Navigate to "Find Projects"
3. You should see projects with status `open`
4. Click "Accept Project" on any project
5. Project should move to "My Projects"
6. Submit work with a test URL
7. Project should disappear from your list

### Test as Client

1. Login as a client
2. Navigate to "My Projects" (now shows review page)
3. You should see projects with status `pending` or `submitted`
4. For submitted projects, click "View Submission"
5. Click "Approve" to rate and complete
6. OR click "Reject" to reopen the project

### Test Real-time Updates

1. Open two browser windows
2. Login as editor in one, client in another
3. Accept a project as editor
4. Client's page should update automatically
5. Submit work as editor
6. Client should see the submission appear

## Step 6: Configure Real-time (if needed)

Ensure Realtime is enabled in Supabase:

1. Go to Database → Replication
2. Enable replication for `projects` table
3. Enable replication for `project_submissions` table

## Troubleshooting

### Migration Fails

**Error: Column already exists**
- The migration uses `DO` blocks to check if columns exist
- Safe to re-run the migration

**Error: Function already exists**
- Migration drops functions before creating
- Safe to re-run

### Projects Not Showing

**For Editors (Find Projects)**:
```sql
-- Check if there are open projects
SELECT id, title, status, editor_id FROM projects WHERE status = 'open' AND editor_id IS NULL;
```

**For Clients (Review Projects)**:
```sql
-- Check if there are projects to review
SELECT id, title, status, editor_id FROM projects WHERE client_id = 'your-user-id' AND status IN ('pending', 'submitted');
```

### Accept Project Not Working

Check the function response:
```sql
SELECT accept_project('project-id', 'editor-id');
```

Expected response:
```json
{"success": true, "message": "Project accepted successfully"}
```

### Real-time Not Working

1. Check Supabase Realtime is enabled
2. Verify subscription code is present in components
3. Check browser console for errors
4. Ensure cleanup function is called on unmount

## Environment Variables

Ensure these are set in your `.env` file:

```env
VITE_SUPABASE_URL=your-supabase-url
VITE_SUPABASE_ANON_KEY=your-anon-key
```

## File Structure

After setup, you should have:

```
├── supabase/
│   └── migrations/
│       └── 20260225000000_project_workflow_system.sql
├── services/
│   └── projectService.ts
├── pages/
│   ├── EditorFindProjectsPage.tsx (updated)
│   ├── EditorMyProjectsPage.tsx (updated)
│   └── ClientMyProjectsPage.tsx (updated)
├── components/
│   ├── RatingModal.tsx (updated)
│   └── ConfirmationModal.tsx (updated)
├── types.ts (updated)
├── PROJECT_WORKFLOW_DOCUMENTATION.md
└── WORKFLOW_SETUP_GUIDE.md
```

## Testing Checklist

- [ ] Migration applied successfully
- [ ] New columns exist in projects table
- [ ] project_submissions table created
- [ ] Database functions created
- [ ] Editor can view open projects
- [ ] Editor can accept projects
- [ ] Editor can submit work
- [ ] Client can view pending/submitted projects
- [ ] Client can approve projects
- [ ] Client can reject projects
- [ ] Real-time updates work
- [ ] Rejection reopens project
- [ ] Rejection count increments

## Next Steps

1. **Test thoroughly** with real user accounts
2. **Monitor** Supabase logs for errors
3. **Add notifications** (email/push) for status changes
4. **Customize UI** to match your brand
5. **Add analytics** to track workflow metrics

## Support Resources

- [Supabase Documentation](https://supabase.com/docs)
- [React Documentation](https://react.dev)
- [PostgreSQL Functions](https://www.postgresql.org/docs/current/sql-createfunction.html)

## Common Customizations

### Change Status Names

Edit the check constraint in migration:
```sql
ALTER TABLE projects DROP CONSTRAINT projects_status_check;
ALTER TABLE projects ADD CONSTRAINT projects_status_check 
    CHECK (status IN ('your', 'custom', 'statuses'));
```

### Add Email Notifications

Use Supabase Edge Functions:
```typescript
// On project submission
await supabase.functions.invoke('send-email', {
  body: { to: clientEmail, template: 'project-submitted' }
});
```

### Add File Upload

Replace submission URL with file upload:
```typescript
const { data, error } = await supabase.storage
  .from('project-submissions')
  .upload(`${projectId}/${fileName}`, file);
```

## Production Checklist

Before going live:

- [ ] Test all workflows end-to-end
- [ ] Set up database backups
- [ ] Configure RLS policies
- [ ] Add error monitoring (Sentry, etc.)
- [ ] Set up logging
- [ ] Add rate limiting
- [ ] Test with multiple concurrent users
- [ ] Verify real-time performance
- [ ] Add loading states everywhere
- [ ] Test on mobile devices
- [ ] Add analytics tracking

## Performance Tips

1. **Use indexes** - Already created in migration
2. **Limit queries** - Fetch only what you need
3. **Batch operations** - Fetch multiple profiles at once
4. **Cache data** - Use React Query or SWR
5. **Optimize real-time** - Subscribe only to needed channels

## Security Checklist

- [ ] RLS enabled on all tables
- [ ] Functions use SECURITY DEFINER
- [ ] User ownership verified in functions
- [ ] Input validation in place
- [ ] SQL injection prevented (using parameterized queries)
- [ ] XSS prevention (React handles this)
- [ ] CORS configured correctly
- [ ] API keys secured (not in client code)

## Success!

Your project workflow system is now ready. Users can:
- ✅ Editors browse and accept projects
- ✅ Editors submit work for review
- ✅ Clients review submissions
- ✅ Clients approve or reject work
- ✅ Rejected projects reopen automatically
- ✅ Real-time updates across all users

Happy coding! 🚀
