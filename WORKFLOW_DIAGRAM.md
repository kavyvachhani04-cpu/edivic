# Project Workflow Visual Diagram

## Complete Workflow Flow

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         PROJECT LIFECYCLE                                │
└─────────────────────────────────────────────────────────────────────────┘

┌──────────────┐
│   CLIENT     │
│ Posts Project│
└──────┬───────┘
       │
       ▼
┌─────────────────┐
│  Status: OPEN   │◄──────────────────────────┐
│  editor_id: NULL│                           │
└────────┬────────┘                           │
         │                                    │
         │ ┌──────────────────────┐          │
         │ │  EDITOR browses      │          │
         │ │  "Find Projects"     │          │
         │ └──────────────────────┘          │
         │                                    │
         ▼                                    │
    ┌─────────┐                              │
    │ EDITOR  │                              │
    │ Accepts │                              │
    └────┬────┘                              │
         │                                    │
         ▼                                    │
┌──────────────────────┐                     │
│  Status: PENDING     │                     │
│  editor_id: SET      │                     │
│  Shows in "My        │                     │
│  Projects" for       │                     │
│  Editor              │                     │
└──────────┬───────────┘                     │
           │                                 │
           │ ┌──────────────────┐           │
           │ │ EDITOR works on  │           │
           │ │ project          │           │
           │ └──────────────────┘           │
           │                                 │
           ▼                                 │
    ┌──────────────┐                        │
    │ EDITOR       │                        │
    │ Submits Work │                        │
    └──────┬───────┘                        │
           │                                 │
           ▼                                 │
┌──────────────────────┐                    │
│  Status: SUBMITTED   │                    │
│  submission_url: SET │                    │
│  Shows in "Projects  │                    │
│  for Review" for     │                    │
│  Client              │                    │
└──────────┬───────────┘                    │
           │                                 │
           │ ┌──────────────────┐           │
           │ │ CLIENT reviews   │           │
           │ │ submission       │           │
           │ └──────────────────┘           │
           │                                 │
           ▼                                 │
    ┌──────────────┐                        │
    │   CLIENT     │                        │
    │   Decision   │                        │
    └──┬────────┬──┘                        │
       │        │                            │
       │        │                            │
  APPROVE    REJECT                          │
       │        │                            │
       │        └────────────────────────────┘
       │                 │
       │                 │ • editor_id: NULL
       │                 │ • submission_url: NULL
       │                 │ • rejection_count++
       │                 │ • rejection_reason: SET
       │
       ▼
┌──────────────────────┐
│  Status: COMPLETED   │
│  rating: SET         │
│  feedback: SET       │
│  Project finished!   │
└──────────────────────┘
```

## Status Transitions

```
┌──────┐     accept_project()      ┌─────────┐
│ OPEN │─────────────────────────►│ PENDING │
└──────┘                           └────┬────┘
   ▲                                    │
   │                                    │ submitProjectWork()
   │                                    │
   │                                    ▼
   │                              ┌───────────┐
   │                              │ SUBMITTED │
   │                              └─────┬─────┘
   │                                    │
   │                                    │
   │                          ┌─────────┴──────────┐
   │                          │                    │
   │                    approve_project()    reject_project()
   │                          │                    │
   │                          ▼                    │
   │                    ┌───────────┐              │
   │                    │ COMPLETED │              │
   │                    └───────────┘              │
   │                                               │
   └───────────────────────────────────────────────┘
```

## User Interactions

### Editor Journey

```
┌─────────────────────────────────────────────────────────────┐
│                    EDITOR WORKFLOW                          │
└─────────────────────────────────────────────────────────────┘

1. Login as Editor
   │
   ▼
2. Navigate to "Find Projects"
   │
   ├─► View all OPEN projects
   ├─► Search/Filter projects
   ├─► View client ratings
   └─► Chat with client (optional)
   │
   ▼
3. Click "Accept Project"
   │
   ├─► Project status → PENDING
   ├─► editor_id assigned
   └─► Project appears in "My Projects"
   │
   ▼
4. Work on Project
   │
   ├─► View project details
   ├─► Chat with client
   └─► Prepare deliverables
   │
   ▼
5. Submit Work
   │
   ├─► Paste Google Drive/Dropbox link
   ├─► Add submission notes (optional)
   └─► Click "Submit for Review"
   │
   ▼
6. Wait for Client Review
   │
   ├─► If APPROVED → Get rating & payment
   └─► If REJECTED → Project reopened for others
```

### Client Journey

```
┌─────────────────────────────────────────────────────────────┐
│                    CLIENT WORKFLOW                          │
└─────────────────────────────────────────────────────────────┘

1. Login as Client
   │
   ▼
2. Post a Project
   │
   ├─► Project status → OPEN
   └─► Visible to all editors
   │
   ▼
3. Wait for Editor to Accept
   │
   └─► Receive notification (optional)
   │
   ▼
4. Navigate to "Projects for Review"
   │
   ├─► View PENDING projects (in progress)
   └─► View SUBMITTED projects (ready for review)
   │
   ▼
5. Review Submitted Work
   │
   ├─► Click "View Submission"
   ├─► Review deliverables
   └─► Make decision
   │
   ▼
6. Approve or Reject
   │
   ├─► APPROVE:
   │   ├─► Rate editor (1-5 stars)
   │   ├─► Provide feedback
   │   └─► Project → COMPLETED
   │
   └─► REJECT:
       ├─► Provide rejection reason
       ├─► Project → OPEN
       ├─► editor_id cleared
       └─► Available for other editors
```

## Database Function Flow

### accept_project()

```
┌─────────────────────────────────────────────────────────┐
│              accept_project(project_id, editor_id)      │
└─────────────────────────────────────────────────────────┘

Input: project_id, editor_id
│
├─► Check: Does project exist?
│   └─► NO → Return error
│
├─► Check: Is status = 'open'?
│   └─► NO → Return error
│
├─► Check: Is editor_id NULL?
│   └─► NO → Return error (already assigned)
│
└─► UPDATE projects SET:
    ├─► status = 'pending'
    ├─► editor_id = editor_id
    └─► project_accepted_at = now()
    │
    ▼
Return: { success: true, message: "Project accepted" }
```

### reject_project()

```
┌──────────────────────────────────────────────────────────────┐
│   reject_project(project_id, client_id, rejection_reason)   │
└──────────────────────────────────────────────────────────────┘

Input: project_id, client_id, rejection_reason
│
├─► Check: Does project exist?
│   └─► NO → Return error
│
├─► Check: Does client own project?
│   └─► NO → Return error (unauthorized)
│
├─► Check: Is status 'pending' or 'submitted'?
│   └─► NO → Return error
│
└─► UPDATE projects SET:
    ├─► status = 'open'
    ├─► editor_id = NULL
    ├─► submission_url = NULL
    ├─► rejection_reason = rejection_reason
    ├─► rejection_count = rejection_count + 1
    ├─► project_accepted_at = NULL
    └─► project_submitted_at = NULL
    │
    ├─► UPDATE project_submissions SET:
    │   ├─► status = 'rejected'
    │   ├─► reviewed_at = now()
    │   └─► review_notes = rejection_reason
    │
    ▼
Return: { success: true, message: "Project rejected and reopened" }
```

### approve_project()

```
┌──────────────────────────────────────────────────────────────┐
│   approve_project(project_id, client_id, rating, feedback)  │
└──────────────────────────────────────────────────────────────┘

Input: project_id, client_id, rating, feedback
│
├─► Check: Does project exist?
│   └─► NO → Return error
│
├─► Check: Does client own project?
│   └─► NO → Return error (unauthorized)
│
├─► Check: Is status 'submitted' or 'pending'?
│   └─► NO → Return error
│
└─► UPDATE projects SET:
    ├─► status = 'completed'
    ├─► rating = rating
    └─► feedback = feedback
    │
    ├─► UPDATE project_submissions SET:
    │   ├─► status = 'approved'
    │   ├─► reviewed_at = now()
    │   └─► review_notes = feedback
    │
    ▼
Return: { success: true, message: "Project approved" }
```

## Real-time Updates

```
┌─────────────────────────────────────────────────────────────┐
│                  REAL-TIME SUBSCRIPTIONS                    │
└─────────────────────────────────────────────────────────────┘

Editor Page (Find Projects)
│
├─► Subscribe to: projects table changes
│
└─► On UPDATE/INSERT/DELETE:
    └─► Refetch available projects
    └─► Update UI automatically

Editor Page (My Projects)
│
├─► Subscribe to: projects table changes
│
└─► On UPDATE:
    └─► Refetch pending projects
    └─► Update UI automatically

Client Page (Projects for Review)
│
├─► Subscribe to: projects table changes
│
└─► On UPDATE:
    └─► Refetch review projects
    └─► Update UI automatically
```

## Security Model

```
┌─────────────────────────────────────────────────────────────┐
│                  ROW LEVEL SECURITY (RLS)                   │
└─────────────────────────────────────────────────────────────┘

Projects Table:
│
├─► SELECT: All authenticated users
│
├─► INSERT: Only if auth.uid() = client_id
│
└─► UPDATE: Only if auth.uid() = client_id OR editor_id

Project Submissions Table:
│
├─► SELECT: 
│   ├─► Editors: Own submissions
│   └─► Clients: Submissions for their projects
│
├─► INSERT: Only if auth.uid() = editor_id
│
└─► UPDATE: Only if client owns the project

Database Functions:
│
├─► SECURITY DEFINER (runs with elevated privileges)
│
└─► Manual validation:
    ├─► Verify user owns resource
    ├─► Check project status
    └─► Prevent unauthorized access
```

## Data Flow Example

```
┌─────────────────────────────────────────────────────────────┐
│              EXAMPLE: Complete Project Flow                 │
└─────────────────────────────────────────────────────────────┘

Time: T0
├─► Client posts "Video Editing Project"
└─► Database: { status: 'open', editor_id: null }

Time: T1
├─► Editor Alice views "Find Projects"
├─► Sees "Video Editing Project"
└─► Clicks "Accept Project"

Time: T2
├─► accept_project() called
├─► Database: { status: 'pending', editor_id: 'alice-id' }
└─► Real-time: All editors' pages update (project disappears)

Time: T3
├─► Alice works on project
└─► Chats with client for clarifications

Time: T4
├─► Alice submits work
├─► submitProjectWork() called
├─► Database: { status: 'submitted', submission_url: 'drive.google.com/...' }
└─► Real-time: Client's page updates (project appears in review)

Time: T5
├─► Client reviews submission
├─► Decides to reject (needs revisions)
└─► Clicks "Reject"

Time: T6
├─► reject_project() called
├─► Database: { 
│     status: 'open', 
│     editor_id: null,
│     rejection_count: 1,
│     rejection_reason: 'Please add background music'
│   }
└─► Real-time: 
    ├─► Alice's page updates (project disappears)
    └─► All editors see project again

Time: T7
├─► Editor Bob accepts the project
├─► Database: { status: 'pending', editor_id: 'bob-id' }
└─► Bob sees rejection history and reason

Time: T8
├─► Bob submits improved version
├─► Database: { status: 'submitted', submission_url: 'new-link' }
└─► Client reviews again

Time: T9
├─► Client approves!
├─► approve_project() called
├─► Database: { 
│     status: 'completed',
│     rating: 5,
│     feedback: 'Excellent work!'
│   }
└─► Real-time: Bob's page updates (project marked complete)
```

## Key Features Summary

```
✅ Editors can browse and accept open projects
✅ Projects automatically assigned to accepting editor
✅ Editors can submit work with URLs and notes
✅ Clients can review submissions
✅ Clients can approve with ratings
✅ Clients can reject with reasons
✅ Rejected projects reopen automatically
✅ Rejection history tracked
✅ Real-time updates across all users
✅ Role-based access control
✅ Secure database functions
✅ Optimized queries with indexes
✅ Clean service layer API
✅ User-friendly UI with loading states
```
