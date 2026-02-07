# Throughline — Spec for Claude Code

## Overview

Build a multi-user, multi-curriculum learning tracker web app. Each user has their own set of curriculums, phases, topics, time logs, and notes. Hosted on Vercel.

---

## Tech Stack

- **Framework:** Next.js 14+ (App Router)
- **Database:** Vercel Postgres (via `@vercel/postgres`)
- **ORM:** Prisma
- **Auth:** NextAuth.js v5 (Auth.js)
  - Providers: Google OAuth + optional email/password (credentials)
  - Google is the primary login method — simple, no password management
  - Credentials provider as a fallback if needed
- **Styling:** Tailwind CSS
- **UI Components:** shadcn/ui
- **Deployment:** Vercel
- **Language:** TypeScript

---

## Data Model

### User (managed by NextAuth)
```
id            String    @id @default(cuid())
name          String?
email         String    @unique
emailVerified DateTime?
image         String?   // Google profile pic
accounts      Account[] // NextAuth OAuth accounts
sessions      Session[] // NextAuth sessions
curriculums   Curriculum[]
```

Note: Also include NextAuth's required `Account`, `Session`, and `VerificationToken` models. Use `@auth/prisma-adapter` — it handles these automatically.

### Curriculum
```
id            Int       @id @default(autoincrement())
userId        String    // FK → User
name          String    // e.g. "DevOps/MLOps", "Japanese N3", "Piano"
description   String?   // Optional summary
color         String    // Hex color for visual identity, e.g. "#14b8a6"
icon          String?   // Optional emoji or icon identifier, e.g. "🐳" or "🎹"
status        String    // "active" | "paused" | "complete" | "archived"
startDate     DateTime? // When the user started this curriculum
weeklyHourGoal Float?  // Target hours per week for this curriculum
budget        Float?    // Optional total budget
createdAt     DateTime  @default(now())
phases        Phase[]
timeLogs      TimeLog[]
```

### Phase
```
id            Int       @id @default(autoincrement())
curriculumId  Int       // FK → Curriculum
name          String    // e.g. "Foundations"
phaseNumber   Int       // Order within curriculum (1, 2, 3...)
description   String    // Brief summary of the phase
status        String    // "not_started" | "in_progress" | "complete"
weekStart     Int       // Target start week (e.g. 1)
weekEnd       Int       // Target end week (e.g. 4)
estimatedHours Float   // Total estimated hours for the phase
checkpoint    String?   // Validation goal, e.g. "Script processes 10GB log efficiently"
topics        Topic[]
timeLogs      TimeLog[]
notes         Note[]
```

### Topic
```
id            Int       @id @default(autoincrement())
phaseId       Int       // FK → Phase
name          String    // e.g. "Docker fundamentals"
courseName    String?   // e.g. "Docker Mastery (Udemy - Bret Fisher)"
resourceUrl   String?   // Link to course/resource
estimatedHours Float?  // Hours for this specific topic
cost          Float?    // Cost of this resource
completed     Boolean   @default(false)
sortOrder     Int       @default(0) // For manual reordering
```

### TimeLog
```
id            Int       @id @default(autoincrement())
curriculumId  Int       // FK → Curriculum (for cross-curriculum queries)
phaseId       Int?      // FK → Phase (optional — allows general curriculum logging)
date          DateTime
minutes       Int       // Duration in minutes
description   String?   // Optional: what you worked on
```

### Note
```
id            Int       @id @default(autoincrement())
phaseId       Int       // FK → Phase
content       String    // Markdown-supported freeform text
createdAt     DateTime  @default(now())
updatedAt     DateTime  @updatedAt
```

---

## Pages

### 0. Login (`/login`)

- Clean, minimal login page
- "Sign in with Google" button (primary)
- App name "Throughline" and tagline, e.g. "Track every learning journey in one place"
- Redirect to `/` after successful login

### 1. Home Dashboard (`/`)

Requires auth. Shows only the logged-in user's data.

The top-level view across all curriculums. Shows:

- **Curriculum cards** — grid of all curriculums, each showing:
  - Name, icon, and color accent
  - Status badge (active / paused / complete / archived)
  - Overall progress (phases completed / total phases)
  - Hours logged / estimated hours
  - Current week (calculated from that curriculum's start date)
- **Global stats bar** — total hours logged this week (across all curriculums), overall streak counter (consecutive days with any time log)
- **Quick log button** — floating action to log time, with a curriculum/phase selector
- **"+ New Curriculum" button** — opens a form to create a new curriculum (name, description, color, icon, weekly hour goal, budget, start date)

### 2. Curriculum Dashboard (`/curriculum/[id]`)

The detail view for a single curriculum. Shows:

- Curriculum name, description, status (editable), start date, current week
- **Progress bar** — phases completed out of total
- **Hours logged vs estimated** for this curriculum
- **Phase cards** — vertical list of all phases in this curriculum, each showing:
  - Phase number and name
  - Status badge (not started / in progress / complete)
  - Mini progress indicator (topics completed / total topics)
  - Hours logged / estimated hours for that phase
  - Target weeks (e.g. "Weeks 1–4")
- **Streak counter** — consecutive days with a time log for this specific curriculum
- **"+ Add Phase" button** — form to add a new phase (name, description, week range, estimated hours, checkpoint)
- **Reorder phases** via drag-and-drop or up/down arrows

### 3. Phase Detail (`/curriculum/[id]/phase/[phaseId]`)

Drill into a single phase. Shows:

- Phase name, description, status (editable), week range
- **Checkpoint** — the "prove you can" goal displayed prominently (if set)
- **Topic checklist** — each topic as a checkable row with:
  - Checkbox (marks complete)
  - Topic name
  - Course/resource name as a clickable link
  - Estimated hours
  - Cost
- **"+ Add Topic" button** — inline form to add new topics
- **Time logs section** — list of time entries for this phase, with an inline form to add new entries (date, minutes, description). Show total logged.
- **Notes section** — list of timestamped notes with a form to add new ones. Support markdown rendering. Editable and deletable.

### 4. Weekly Schedule (`/schedule`)

Calendar-style view across all curriculums. Shows:

- **Planned blocks** — based on each curriculum's weekly hour goal, color-coded by curriculum
- **Actual logged time** overlaid on each day from TimeLog entries, color-coded by curriculum
- **Plan vs reality** — visual comparison per day
- Week navigation (previous/next week)
- Current week highlighted
- **Filter** — toggle which curriculums to show/hide

### 5. Resources (`/resources`)

Single page with all resource links, filterable by curriculum:

- **Curriculum filter tabs** at top (All / DevOps / Japanese / etc.)
- Phase name as section header within each curriculum
- Each topic's course name as a clickable link
- Cost shown next to each resource
- **Cost tracker at the top:**
  - Per-curriculum budget vs spent (sum of costs from completed topics)
  - Global total across all curriculums

### 7. Settings (`/settings`)

- **Profile** — shows name, email, profile picture from Google. Display only (managed by Google).
- **Default weekly hour goal** — global default for new curriculums
- **Theme** — dark/light toggle
- **Data management** — export all data as JSON, import from JSON (useful for backup/migration)
- **Sign out** button

---

## Seed Data / Curriculum Templates

Since the app is multi-user, seed data can't be pre-assigned to a specific user. Instead:

1. **On first login**, show an empty dashboard with a prominent "Create your first curriculum" CTA.
2. **Provide a "DevOps/MLOps" template** — a button on the new curriculum form that says "Start from template" and pre-fills the full DevOps/MLOps curriculum below. The user can then edit, add, or remove phases/topics as they like.
3. Store templates as a JSON file in the codebase (not in the database). Easy to add more templates later.

### Template: DevOps/MLOps
- Color: #14b8a6 (teal)
- Icon: 🐳
- Status: active
- Weekly hour goal: 14
- Budget: 1500

### Phase 1: Foundations (Weeks 1–4, ~50 hrs)
Checkpoint: "Script processes 10GB log efficiently with bash"
Topics:
- Linux command line | "Linux Command Line Basics" (Linux Foundation edX) | Free | 8 hrs
- Linux administration | "Linux Administration Bootcamp" (Udemy - Jason Cannon) | $15 | 12 hrs
- Bash scripting | "Bash Scripting and Shell Programming" (Udemy - Jason Cannon) | $15 | 10 hrs
- Networking basics | "Computer Networking for Beginners" (Udemy) | $15 | 10 hrs
- Git deep dive | "Git Complete" (Udemy - Jason Taylor) | $15 | 7 hrs

### Phase 2: Python for DevOps (Weeks 5–6, ~22 hrs)
Checkpoint: "Build a CLI tool with tests that calls an API"
Topics:
- CLI tooling | Typer / Click documentation | Free | 4 hrs
- API development | FastAPI official tutorial | Free | 6 hrs
- AWS automation with Python | "AWS Automation with Python" (Udemy) | $15 | 8 hrs
- Testing with Pytest | Pytest documentation + TDD tutorials | Free | 4 hrs

### Phase 3: Containers (Weeks 7–10, ~27 hrs)
Checkpoint: "Debug a failed container, optimize an image by 50%"
Topics:
- Docker fundamentals | "Docker Mastery" (Udemy - Bret Fisher) | $20 | 20 hrs
- Dockerfile best practices | Bret Fisher YouTube + Docker docs | Free | 4 hrs
- Docker Compose | Docker Mastery + official docs | Free | 3 hrs

### Phase 4: Kubernetes (Weeks 11–18, ~55 hrs)
Checkpoint: "Deploy 3-tier app, debug networking, pass CKA"
Topics:
- Kubernetes basics | "K8s for Absolute Beginners" (KodeKloud) | $15 | 6 hrs
- Kubernetes deep dive | "CKA Course" (KodeKloud) | $30 | 25 hrs
- Helm | Helm official docs + KodeKloud | Free | 4 hrs
- CKA certification exam | Linux Foundation | $395 | 2 hrs

### Phase 5: AWS Fundamentals (Weeks 19–26, ~70 hrs)
Checkpoint: "Build full architecture from scratch, pass SAA"
Topics:
- AWS overview | "AWS Cloud Practitioner" (Udemy - Stephane Maarek) | $15 | 10 hrs
- Core services deep dive | "AWS SAA" (Udemy - Stephane Maarek) | $20 | 40 hrs
- Hands-on labs | AWS Free Tier + acloud.guru | Free | 20 hrs
- AWS SAA certification exam | AWS | $150 | 2 hrs

### Phase 6: Infrastructure as Code (Weeks 27–30, ~18 hrs)
Checkpoint: "terraform apply recreates everything from zero"
Topics:
- Terraform fundamentals | "Terraform for Beginners" (KodeKloud) | $15 | 8 hrs
- Terraform on AWS | "Terraform on AWS" (KodeKloud) | $20 | 10 hrs
- Terraform Associate cert | HashiCorp | $70 | 1 hr

### Phase 7: CI/CD & GitOps (Weeks 31–36, ~26 hrs)
Checkpoint: "Push-to-deploy in under 10 minutes"
Topics:
- GitHub Actions | "GitHub Actions Complete Guide" (Udemy - Maximilian Schwarzmüller) | $15 | 12 hrs
- ArgoCD | "ArgoCD Fundamentals" (Codefresh YouTube) | Free | 4 hrs
- Jenkins (optional) | "Jenkins Zero to Hero" (Udemy) | $15 | 10 hrs

### Phase 8: Observability & Reliability (Weeks 37–42, ~30 hrs)
Checkpoint: "Detect failure before users report it"
Topics:
- Prometheus & Grafana | "Prometheus and Grafana" (Udemy - Edward Viaene) | $15 | 8 hrs
- Logging with Loki | Grafana Loki docs | Free | 4 hrs
- Distributed tracing | OpenTelemetry docs | Free | 4 hrs
- AWS observability | AWS Distro for OpenTelemetry + CloudWatch | Free | 4 hrs
- SRE concepts | Google SRE Book (free online) | Free | 6 hrs
- Observability Engineering book | Charity Majors | $40 | 4 hrs

### Phase 9: GPU Infrastructure & ML Foundations (Weeks 43–48, ~39 hrs)
Checkpoint: "Run GPU workloads on K8s with spot instances"
Topics:
- ML fundamentals | Fast.ai "Practical Deep Learning" Part 1 | Free | 15 hrs
- GPU infrastructure | NVIDIA Container Toolkit docs + CUDA basics | Free | 6 hrs
- GPU on Kubernetes | nvidia-device-plugin, scheduling, quotas | Free | 6 hrs
- Cloud GPU management | AWS GPU instances, spot instances | Free | 4 hrs
- Distributed computing | Ray documentation + tutorials | Free | 8 hrs

### Phase 10: MLOps Core (Weeks 49–56, ~68 hrs)
Checkpoint: "Full SageMaker pipeline, pass MLS exam"
Topics:
- SageMaker fundamentals | "AWS ML Specialty" (Udemy - Stephane Maarek) | $20 | 35 hrs
- SageMaker pipelines | "MLOps with SageMaker" (Coursera - DeepLearning.AI) | $49 | 15 hrs
- MLflow | Official MLflow tutorials | Free | 8 hrs
- Weights & Biases | W&B official courses | Free | 4 hrs
- Model monitoring | SageMaker Model Monitor + Clarify docs | Free | 6 hrs
- AWS MLS certification exam | AWS | $300 | 2 hrs

### Phase 11: MLOps Platform & Model Serving (Weeks 57–64, ~44 hrs)
Checkpoint: "Design and defend an MLOps architecture"
Topics:
- Model serving | Triton, vLLM, BentoML docs | Free | 10 hrs
- Kubeflow | "Kubeflow Fundamentals" (Linux Foundation) | Free | 8 hrs
- Workflow orchestration | Airflow or Dagster tutorials | Free | 6 hrs
- End-to-end MLOps | "Made With ML" (madewithml.com) | Free | 25 hrs
- Designing ML Systems book | Chip Huyen | $50 | self-paced
- Platform Engineering on K8s book | Manning | $45 | self-paced

### Phase 12: Portfolio & Job Prep (Weeks 65–68)
Checkpoint: "GitHub portfolio + resume that tells a clear story"
Topics:
- Build GitHub portfolio | Self-directed | Free | 10 hrs
- Write 3–5 blog posts | Medium / Dev.to | Free | 10 hrs
- Open source contribution | Pick a DevOps/MLOps tool | Free | 5 hrs
- Resume + job applications | Self-directed | Free | 10 hrs

---

## Design Direction

- **Dark mode by default** with optional light mode toggle
- Clean, utilitarian aesthetic — think terminal/IDE inspired but polished
- Monospace or semi-monospace font for headers, clean sans-serif for body
- Accent color: a muted teal or green (progress/success vibes)
- Minimal animations — just enough for state transitions
- Mobile-responsive but desktop-first

---

## Key Behaviors

- **Auth is required for all pages except `/login`** — use Next.js middleware to redirect unauthenticated users
- **All database queries must be scoped to the logged-in user's ID** — never leak data between users. Every query for curriculums, phases, topics, time logs, and notes must filter by `userId` (directly or through the curriculum relationship).
- **Creating curriculums should be flexible** — user provides name, description, color, icon, and optionally phases/topics. No rigid template. A curriculum could have 3 phases or 20.
- **Adding phases and topics is inline** — no separate creation pages. Forms appear in context.
- Changing a phase status to "complete" should feel satisfying (subtle animation or visual feedback)
- Topics should be checkable inline without page reload
- Time logging should be fast — minimal clicks to log an entry. The quick log button should let you pick curriculum → phase → minutes → done.
- The home dashboard should load with all key metrics visible at a glance without scrolling
- Notes should render markdown
- All data mutations via Server Actions (no separate API routes needed)
- **Color-coding** — each curriculum's accent color should carry through its phase cards, time logs, and schedule entries for easy visual distinction
- **Archiving** — completed or abandoned curriculums can be archived (hidden from dashboard but data preserved)
- **User avatar/name** visible in a top nav bar with a sign-out option

---

## Project Setup Checklist

1. `npx create-next-app@latest` with App Router, TypeScript, Tailwind, ESLint
2. `npx prisma init` — configure for Vercel Postgres
3. Set up shadcn/ui
4. Install and configure NextAuth.js v5 with `@auth/prisma-adapter`
   - Set up Google OAuth provider (requires Google Cloud Console: create OAuth client ID, set redirect URI)
   - Environment variables needed: `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `DATABASE_URL`
5. Create Prisma schema from data model above (User + NextAuth tables + Curriculum → Phase → Topic, TimeLog, Note)
6. Create the DevOps/MLOps curriculum template as a JSON file in `/lib/templates/`
7. Add Next.js middleware for auth protection on all routes except `/login`
8. Build pages in order: Login → Home Dashboard → Curriculum Dashboard → Phase Detail → Schedule → Resources → Settings
9. Deploy to Vercel, connect Postgres database, set environment variables

### Google OAuth Setup (for reference)
1. Go to Google Cloud Console → APIs & Credentials
2. Create OAuth 2.0 Client ID (Web application)
3. Add authorized redirect URI: `https://your-domain.vercel.app/api/auth/callback/google` (and `http://localhost:3000/api/auth/callback/google` for local dev)
4. Copy Client ID and Client Secret into environment variables
