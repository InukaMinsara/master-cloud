import { DocumentTemplate } from './types';

export const DOCUMENT_TEMPLATES: DocumentTemplate[] = [
  {
    id: 'blank',
    title: 'Blank Document',
    category: 'notes',
    description: 'Start fresh with a clean, unformatted professional canvas.',
    thumbnailGradient: 'from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-900',
    iconName: 'File',
    initialTitle: 'Untitled Document',
    initialContent: `<h1>Untitled Document</h1><p>Start writing your thoughts, reports, or plans here...</p>`,
    tags: ['blank', 'fresh', 'minimal'],
  },
  {
    id: 'executive-report',
    title: 'Executive Business Report',
    category: 'business',
    description: 'Quarterly review with KPI summary, executive brief, charts, and recommendations.',
    thumbnailGradient: 'from-blue-600/20 via-indigo-600/20 to-sky-500/20',
    iconName: 'TrendingUp',
    initialTitle: 'Q4 Executive Business Report',
    initialContent: `
      <h1 style="color: #1e3a8a; border-bottom: 2px solid #3b82f6; padding-bottom: 8px;">Master Cloud Enterprise — Executive Business Report</h1>
      <p style="color: #64748b; font-size: 14px;"><strong>Date:</strong> November 2026 &nbsp;|&nbsp; <strong>Prepared by:</strong> Strategic Operations Team &nbsp;|&nbsp; <strong>Status:</strong> Approved</p>
      
      <h2>1. Executive Summary</h2>
      <p>This quarter marked a watershed milestone for Master Cloud Enterprise infrastructure. Platform reliability reached <strong>99.998%</strong> uptime, while cross-region data transfer throughput accelerated by 42% following the deployment of our proprietary Z-Drive dynamic caching engine.</p>
      
      <h2>2. Key Performance Indicators</h2>
      <table style="width: 100%; border-collapse: collapse; margin: 16px 0;">
        <thead>
          <tr style="background-color: #f1f5f9; text-align: left;">
            <th style="padding: 10px; border: 1px solid #cbd5e1;">Metric</th>
            <th style="padding: 10px; border: 1px solid #cbd5e1;">Target</th>
            <th style="padding: 10px; border: 1px solid #cbd5e1;">Actual</th>
            <th style="padding: 10px; border: 1px solid #cbd5e1;">Variance</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style="padding: 10px; border: 1px solid #cbd5e1;">Active Cloud Users</td>
            <td style="padding: 10px; border: 1px solid #cbd5e1;">250,000</td>
            <td style="padding: 10px; border: 1px solid #cbd5e1;">312,400</td>
            <td style="padding: 10px; border: 1px solid #cbd5e1; color: #16a34a; font-weight: bold;">+24.9%</td>
          </tr>
          <tr>
            <td style="padding: 10px; border: 1px solid #cbd5e1;">Storage Provisioned</td>
            <td style="padding: 10px; border: 1px solid #cbd5e1;">5.0 PB</td>
            <td style="padding: 10px; border: 1px solid #cbd5e1;">6.8 PB</td>
            <td style="padding: 10px; border: 1px solid #cbd5e1; color: #16a34a; font-weight: bold;">+36.0%</td>
          </tr>
          <tr>
            <td style="padding: 10px; border: 1px solid #cbd5e1;">Average Latency (P99)</td>
            <td style="padding: 10px; border: 1px solid #cbd5e1;">&lt; 35 ms</td>
            <td style="padding: 10px; border: 1px solid #cbd5e1;">18.4 ms</td>
            <td style="padding: 10px; border: 1px solid #cbd5e1; color: #16a34a; font-weight: bold;">-47.4%</td>
          </tr>
        </tbody>
      </table>

      <h2>3. Strategic Recommendations</h2>
      <ul>
        <li><strong>Expand Edge Cache Clusters:</strong> Deploy 12 additional regional edge micro-datacenters.</li>
        <li><strong>Document Productivity Enhancement:</strong> Roll out Master Docs 2.0 with native Office Open XML (.docx) compatibility across all enterprise tiers.</li>
        <li><strong>Master AI Co-pilot Integration:</strong> Embed local neural inference directly into the Master Canvas workspace.</li>
      </ul>
    `,
    tags: ['business', 'report', 'executive', 'kpi'],
  },
  {
    id: 'project-proposal',
    title: 'Project Proposal & Pitch',
    category: 'business',
    description: 'Win stakeholder buy-in with project scope, deliverables, timeline, and budget.',
    thumbnailGradient: 'from-emerald-500/20 via-teal-500/20 to-cyan-500/20',
    iconName: 'Target',
    initialTitle: 'Project Proposal: Autonomous Cloud Synchronizer',
    initialContent: `
      <h1 style="color: #065f46;">Project Proposal: Next-Gen Autonomous Synchronization Engine</h1>
      <p style="color: #64748b;"><strong>Author:</strong> Lead Architect &nbsp;|&nbsp; <strong>Sponsor:</strong> Master Cloud Innovation Lab</p>
      
      <h2>1. Problem Statement</h2>
      <p>Modern distributed teams work across intermittent network environments. Current sync architectures frequently encounter lock-state contention, resulting in unhandled file conflicts and accidental data overwrites.</p>

      <h2>2. Proposed Solution</h2>
      <p>The Master Cloud Autonomous Sync protocol utilizes decentralized vector clocks combined with multi-layered delta block compression to synchronize petabyte-scale document stores in near real-time without central bottlenecking.</p>

      <h2>3. Deliverables & Milestones</h2>
      <ol>
        <li><strong>Milestone 1 (Month 1):</strong> Block-level diffing algorithms and local verification tests.</li>
        <li><strong>Milestone 2 (Month 2):</strong> Zero-loss background daemon integration for Windows and macOS.</li>
        <li><strong>Milestone 3 (Month 3):</strong> End-to-end multi-tenant security verification and penetration testing.</li>
      </ol>
    `,
    tags: ['proposal', 'project', 'pitch', 'planning'],
  },
  {
    id: 'technical-spec',
    title: 'Technical Specification & Architecture',
    category: 'technical',
    description: 'System design document with architecture, API specs, schemas, and security controls.',
    thumbnailGradient: 'from-violet-600/20 via-purple-600/20 to-pink-500/20',
    iconName: 'Cpu',
    initialTitle: 'Master Docs Architecture Specification',
    initialContent: `
      <h1 style="color: #4c1d95;">Master Docs: High-Performance Engine Architecture</h1>
      <p style="color: #6b7280; font-family: monospace;">Version 2.0 &bull; RFC-0089 &bull; Confidential &bull; Master Cloud Engineering</p>

      <h2>1. Overview & System Topology</h2>
      <p>Master Docs is architected as an ultra-fast, zero-dependency client-side rich document processor. It delivers native OpenXML DOCX compatibility, sub-millisecond keystroke responsiveness, and deterministic page layout emulation.</p>

      <h2>2. Core Subsystems</h2>
      <ul>
        <li><strong>Document DOM Virtualizer:</strong> Isolates document flow and enforces A4 / Letter page boundary constraints.</li>
        <li><strong>Real-time Word/DOCX Converter:</strong> Leverages JSZip to stream structured XML directly to and from standard OpenXML containers.</li>
        <li><strong>Safe Autosave Vault:</strong> Three-tier persistence pipeline (In-Memory &rarr; Local IndexedDB Snapshot &rarr; Master Cloud Object Store).</li>
      </ul>

      <h2>3. Data Model</h2>
      <pre style="background: #1e1e2e; color: #cdd6f4; padding: 12px; border-radius: 8px; font-family: monospace;">
interface MasterDocument {
  id: string;
  title: string;
  htmlContent: string;
  metadata: {
    pageSize: 'A4' | 'Letter';
    margins: { top: number; right: number; bottom: number; left: number };
    wordCount: number;
    version: number;
  };
}
      </pre>
    `,
    tags: ['technical', 'architecture', 'spec', 'engineering'],
  },
  {
    id: 'meeting-notes',
    title: 'Meeting Notes & Action Tracker',
    category: 'notes',
    description: 'Structured agenda, discussion points, decisions made, and assigned action items.',
    thumbnailGradient: 'from-amber-500/20 via-orange-500/20 to-yellow-500/20',
    iconName: 'CheckSquare',
    initialTitle: 'Team Sync & Product Strategy Notes',
    initialContent: `
      <h1 style="color: #78350f;">Product Engineering Weekly Sync</h1>
      <p><strong>Date & Time:</strong> Monday 10:00 AM &nbsp;|&nbsp; <strong>Attendees:</strong> Product Lead, Engineering, UX Design</p>

      <h2>Agenda</h2>
      <ul>
        <li>Review of Master Canvas redesign progress</li>
        <li>DOCX import/export test outcomes</li>
        <li>Review of storage quota integration</li>
      </ul>

      <h2>Key Decisions</h2>
      <p>The team unanimously agreed that Master Docs must maintain pure zero-dependency DOCX import/export so that enterprise customers can edit documents offline without sending proprietary data to external cloud third parties.</p>

      <h2>Action Items</h2>
      <table style="width: 100%; border-collapse: collapse; margin-top: 12px;">
        <thead>
          <tr style="background: #fef3c7; text-align: left;">
            <th style="padding: 8px; border: 1px solid #fde68a;">Task</th>
            <th style="padding: 8px; border: 1px solid #fde68a;">Owner</th>
            <th style="padding: 8px; border: 1px solid #fde68a;">Due Date</th>
            <th style="padding: 8px; border: 1px solid #fde68a;">Status</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style="padding: 8px; border: 1px solid #fde68a;">Finalize ribbon toolbar layout</td>
            <td style="padding: 8px; border: 1px solid #fde68a;">Frontend Team</td>
            <td style="padding: 8px; border: 1px solid #fde68a;">Wednesday</td>
            <td style="padding: 8px; border: 1px solid #fde68a; color: #b45309; font-weight: bold;">In Progress</td>
          </tr>
          <tr>
            <td style="padding: 8px; border: 1px solid #fde68a;">Benchmark DOCX packaging speed</td>
            <td style="padding: 8px; border: 1px solid #fde68a;">Core QA</td>
            <td style="padding: 8px; border: 1px solid #fde68a;">Friday</td>
            <td style="padding: 8px; border: 1px solid #fde68a; color: #15803d; font-weight: bold;">Ready</td>
          </tr>
        </tbody>
      </table>
    `,
    tags: ['meeting', 'notes', 'action-items', 'team'],
  },
  {
    id: 'academic-paper',
    title: 'Academic Research Paper',
    category: 'academic',
    description: 'Formal scholarly format with abstract, citations, structured methodology, and conclusions.',
    thumbnailGradient: 'from-rose-500/20 via-pink-500/20 to-purple-500/20',
    iconName: 'GraduationCap',
    initialTitle: 'Distributed Storage Consensus in Ultra-Dense Flash Networks',
    initialContent: `
      <h1 style="text-align: center; color: #111827;">Distributed Storage Consensus in Ultra-Dense Flash Networks</h1>
      <p style="text-align: center; color: #4b5563; font-style: italic;">Master Cloud Advanced Systems Research Group</p>
      
      <div style="background: #f8fafc; border-left: 4px solid #475569; padding: 12px 16px; margin: 20px 0;">
        <p style="font-weight: bold; margin-bottom: 4px;">ABSTRACT</p>
        <p style="font-size: 13px; line-height: 1.6; color: #334155;">This paper introduces a zero-overhead synchronization topology tailored for distributed flash storage arrays. By interleaving hardware telemetry directly into consensus rounds, we achieve a 3.4x reduction in write-amplification while preserving strong serializability guarantees.</p>
      </div>

      <h2>1. Introduction</h2>
      <p>Modern data centers grapple with exponential data growth. Scaling traditional Paxos or Raft clusters across geographically disparate edge nodes imposes prohibitive latency penalties.</p>

      <h2>2. Methodology & Experimental Setup</h2>
      <p>We simulated a cluster of 1,024 distributed storage nodes across variable latency networks (ranging from 5 ms to 220 ms jitter). Throughput, CPU overhead, and failover recovery duration were logged continuously over a 72-hour sustained read/write workload.</p>
    `,
    tags: ['academic', 'research', 'paper', 'citations'],
  },
  {
    id: 'resume-cv',
    title: 'Professional Resume & CV',
    category: 'personal',
    description: 'Clean modern resume with profile, work experience, key skills, and education.',
    thumbnailGradient: 'from-cyan-500/20 via-blue-500/20 to-indigo-500/20',
    iconName: 'UserCheck',
    initialTitle: 'Professional Resume - Senior Cloud Architect',
    initialContent: `
      <h1 style="color: #0f172a; margin-bottom: 4px;">ALEXANDER WRIGHT</h1>
      <p style="color: #2563eb; font-weight: bold; margin-top: 0;">Principal Cloud & Infrastructure Architect</p>
      <p style="color: #64748b; font-size: 13px;">San Francisco, CA &bull; alexander.wright@mastercloud.io &bull; +1 (555) 019-2831 &bull; linkedin.com/in/alexwright</p>

      <hr style="border: none; border-top: 1px solid #cbd5e1; margin: 16px 0;" />

      <h2>Professional Summary</h2>
      <p>Accomplished Cloud Solutions Architect with 12+ years of experience engineering high-scale distributed storage, real-time collaboration engines, and zero-trust cloud security platforms serving millions of concurrent enterprise users.</p>

      <h2>Core Competencies</h2>
      <ul>
        <li><strong>Architecture:</strong> Distributed Systems, Microservices, Event-Driven Topologies, High Availability</li>
        <li><strong>Cloud & DevOps:</strong> Kubernetes, Terraform, AWS, Google Cloud, Docker, Multi-region Replication</li>
        <li><strong>Languages:</strong> TypeScript, Go, Rust, Python, SQL</li>
      </ul>

      <h2>Work Experience</h2>
      <p><strong>Principal Architect</strong> &bull; Master Cloud Enterprise (2022 &ndash; Present)</p>
      <ul>
        <li>Led the architectural design of Master Canvas and Master Docs, enabling client-side processing of million-line documents.</li>
        <li>Reduced global storage latency by 35% through the implementation of an autonomous edge caching layer.</li>
      </ul>
    `,
    tags: ['resume', 'cv', 'career', 'personal'],
  },
];
