import type { WorkflowTemplate } from '@/types/workflow';

export interface ProblemItem {
  title: string;
  description: string;
  iconName: 'Repeat' | 'AppWindow' | 'CopyX' | 'ShieldAlert';
}

export interface FeatureItem {
  title: string;
  description: string;
  badge: string;
  iconName: 'Layers' | 'Sparkles' | 'Compass' | 'ShieldCheck' | 'Activity' | 'PackageCheck';
}

export interface HowItWorksStep {
  step: string;
  title: string;
  description: string;
}

export interface UseCaseGroup {
  audience: 'Students' | 'Developers';
  subtitle: string;
  badge: string;
  items: Array<{
    title: string;
    description: string;
  }>;
}

export const PROBLEM_ITEMS: ProblemItem[] = [
  {
    title: 'Repetitive manual tasks',
    description:
      'Renaming folders, formatting weekly reports, and setting up project boilerplate eat away hours every single week.',
    iconName: 'Repeat',
  },
  {
    title: 'Switching between applications',
    description:
      'Copying context across terminals, notes, file explorers, and documents breaks deep focus and introduces errors.',
    iconName: 'AppWindow',
  },
  {
    title: 'Recreating the same workflows',
    description:
      'Writing one-off scripts or re-explaining multi-step instructions to AI chats from scratch wastes valuable momentum.',
    iconName: 'CopyX',
  },
  {
    title: 'Unsafe and difficult-to-share automations',
    description:
      'Ad-hoc scripts lack permission boundaries, audit logs, and clean packaging for classmates or teammates.',
    iconName: 'ShieldAlert',
  },
];

export const FEATURE_ITEMS: FeatureItem[] = [
  {
    title: 'Reusable Workflow Templates',
    description:
      'Install battle-tested workflow packages from the library and run them repeatedly with structured task inputs.',
    badge: 'Marketplace',
    iconName: 'Layers',
  },
  {
    title: 'AI-Powered Task Planning',
    description:
      'Provide natural-language instructions and let FlowPilot break complex goals into clear, deterministic execution steps.',
    badge: 'Planner',
    iconName: 'Sparkles',
  },
  {
    title: 'Intelligent Context Adaptation',
    description:
      'Workflows adapt automatically to your local project structure, course folders, and preferred output conventions.',
    badge: 'Context-Aware',
    iconName: 'Compass',
  },
  {
    title: 'Permission-Based Execution',
    description:
      'Every sensitive file write, deletion, or system command pauses for explicit human approval before running.',
    badge: 'Safety First',
    iconName: 'ShieldCheck',
  },
  {
    title: 'Execution Monitoring',
    description:
      'Follow real-time step progress, inspect modified files, and review structured activity logs for every run.',
    badge: 'Observability',
    iconName: 'Activity',
  },
  {
    title: 'Shareable Workflow Packages',
    description:
      'Export and share portable workflow definitions with peers, study groups, or engineering teams with zero fragile setup.',
    badge: 'Portable',
    iconName: 'PackageCheck',
  },
];

export const HOW_IT_WORKS_STEPS: HowItWorksStep[] = [
  {
    step: '01',
    title: 'Discover a workflow',
    description:
      'Browse curated templates built for coursework, research, repository setup, documentation, and weekly reporting.',
  },
  {
    step: '02',
    title: 'Install and configure it',
    description:
      'Add the workflow to your desktop workspace and tailor it with natural-language task instructions and folder paths.',
  },
  {
    step: '03',
    title: 'Review the execution plan and approve sensitive actions',
    description:
      'Inspect the AI agent’s proposed step-by-step plan and grant explicit permission before any sensitive write occurs.',
  },
  {
    step: '04',
    title: 'Let the AI agent execute and monitor the task',
    description:
      'Track live progress step by step, verify outputs, and keep a clean, searchable activity log for future reuse.',
  },
];

export const USE_CASE_GROUPS: UseCaseGroup[] = [
  {
    audience: 'Students',
    subtitle: 'Stay ahead of coursework, labs, and group projects without manual busywork.',
    badge: 'For Students',
    items: [
      {
        title: 'Assignment organization',
        description:
          'Automatically sort downloaded PDFs, starter code, and rubrics into semester and course directories.',
      },
      {
        title: 'Project documentation',
        description:
          'Transform scattered lab notes and code repositories into clean, submission-ready project reports.',
      },
      {
        title: 'Weekly report generation',
        description:
          'Compile completed tasks, lab milestones, and next-week goals into structured progress updates.',
      },
      {
        title: 'Study material organization',
        description:
          'Group lecture slides, summary sheets, and exam references by topic with consistent naming.',
      },
    ],
  },
  {
    audience: 'Developers',
    subtitle: 'Eliminate repetitive setup, documentation drift, and repository maintenance.',
    badge: 'For Developers',
    items: [
      {
        title: 'Project setup',
        description:
          'Initialize standardized repository layouts, environment templates, and starter docs in seconds.',
      },
      {
        title: 'Code documentation',
        description:
          'Analyze modules and APIs to generate accurate READMEs, architecture notes, and onboarding guides.',
      },
      {
        title: 'Repository organization',
        description:
          'Audit stale branches, archive scratch assets, and enforce clean directory conventions safely.',
      },
      {
        title: 'Development report generation',
        description:
          'Summarize recent commits, resolved issues, and sprint milestones into concise release digests.',
      },
    ],
  },
];

export const SAMPLE_WORKFLOW_TEMPLATES: WorkflowTemplate[] = [
  {
    id: 'wf-assignment-organizer',
    slug: 'semester-assignment-organizer',
    title: 'Semester Assignment Organizer',
    summary:
      'Scans Downloads and groups syllabi, problem sets, and starter repos by course code and due date.',
    audience: 'student',
    category: 'File & Folder Management',
    permissionTier: 'approval-gated',
    stepsCount: 4,
    estimatedTimeSaved: '25 mins / week',
    sampleInstruction:
      'Sort CS-301 and MATH-204 files into ~/Studies/Fall2026 and generate a weekly deadline checklist.',
    ringsPackageId: 'rings.edu.assignment-organizer',
  },
  {
    id: 'wf-repo-docs-sync',
    slug: 'codebase-documentation-sync',
    title: 'Codebase Documentation Sync',
    summary:
      'Inspects source modules and routes to draft updated README sections and changelog entries.',
    audience: 'developer',
    category: 'Code Documentation',
    permissionTier: 'approval-gated',
    stepsCount: 5,
    estimatedTimeSaved: '45 mins / PR',
    sampleInstruction:
      'Review changes in src/services/ and propose updates to docs/architecture.md before writing.',
    ringsPackageId: 'rings.dev.docs-sync',
  },
  {
    id: 'wf-weekly-progress-report',
    slug: 'weekly-progress-digest',
    title: 'Weekly Progress Digest',
    summary:
      'Aggregates completed tasks, commit logs, and notes into a structured Markdown report.',
    audience: 'all',
    category: 'Documentation & Reports',
    permissionTier: 'read-only',
    stepsCount: 3,
    estimatedTimeSaved: '30 mins / week',
    sampleInstruction:
      'Summarize this week’s milestones from ~/Projects/capstone into reports/week-12.md.',
    ringsPackageId: 'rings.core.weekly-digest',
  },
  {
    id: 'wf-project-bootstrap',
    slug: 'fastapi-react-project-setup',
    title: 'Project Setup & Hygiene',
    summary:
      'Standardizes folder layouts, .env examples, and starter documentation for new coding projects.',
    audience: 'developer',
    category: 'Project Setup',
    permissionTier: 'approval-gated',
    stepsCount: 4,
    estimatedTimeSaved: '35 mins / repo',
    sampleInstruction:
      'Create clean docs, tests, and config scaffolds inside ~/Workspace/new-service with preview.',
    ringsPackageId: 'rings.dev.project-setup',
  },
];
