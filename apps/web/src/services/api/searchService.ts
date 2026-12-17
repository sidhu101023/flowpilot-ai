import { API_CONFIG } from '@/services/api/client';
import { executionService } from '@/services/api/executionService';
import { workflowService } from '@/services/api/workflowService';
import { workspaceService } from '@/services/api/workspaceService';
import { readPortalStore } from '@/services/mock/mockStore';
import { MARKETPLACE_TEMPLATES } from '@/services/mock/portalMockData';

export interface GlobalSearchResult {
  id: string;
  kind: 'workflow' | 'template' | 'execution' | 'resource';
  title: string;
  subtitle: string;
  to: string;
}

export async function searchPortal(query: string): Promise<GlobalSearchResult[]> {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  let workflows = [] as Awaited<ReturnType<typeof workflowService.listMyWorkflows>>;
  let templates = MARKETPLACE_TEMPLATES;
  let executions = [] as Awaited<ReturnType<typeof executionService.listExecutions>>;
  let workspaceItems = [] as Awaited<ReturnType<typeof workspaceService.listAllItems>>;

  if (API_CONFIG.authMode === 'fastapi') {
    const [wfRes, tplRes, execRes, wsRes] = await Promise.allSettled([
      workflowService.listMyWorkflows(),
      workflowService.listTemplates(),
      executionService.listExecutions(),
      workspaceService.listAllItems(),
    ]);
    workflows = wfRes.status === 'fulfilled' ? wfRes.value : [];
    templates = tplRes.status === 'fulfilled' ? tplRes.value : [];
    executions = execRes.status === 'fulfilled' ? execRes.value : [];
    workspaceItems = wsRes.status === 'fulfilled' ? wsRes.value : [];
  } else {
    const store = readPortalStore();
    workflows = store.workflows;
    executions = store.executions;
    workspaceItems = store.workspaceItems;
  }

  const results: GlobalSearchResult[] = [];

  for (const wf of workflows) {
    if (
      wf.name.toLowerCase().includes(q) ||
      wf.description.toLowerCase().includes(q) ||
      wf.category.toLowerCase().includes(q)
    ) {
      results.push({
        id: `wf-${wf.id}`,
        kind: 'workflow',
        title: wf.name,
        subtitle: `My Workflow • ${wf.category}`,
        to: `/dashboard/workflows/${wf.id}`,
      });
    }
  }

  for (const tpl of templates) {
    if (
      tpl.title.toLowerCase().includes(q) ||
      tpl.summary.toLowerCase().includes(q) ||
      tpl.category.toLowerCase().includes(q)
    ) {
      results.push({
        id: `tpl-${tpl.id}`,
        kind: 'template',
        title: tpl.title,
        subtitle: `Library Template • ${tpl.category}`,
        to: `/dashboard/workflows/create?template=${encodeURIComponent(tpl.id)}`,
      });
    }
  }

  for (const exec of executions) {
    if (
      exec.id.toLowerCase().includes(q) ||
      exec.workflowName.toLowerCase().includes(q) ||
      exec.status.toLowerCase().includes(q)
    ) {
      results.push({
        id: `exec-${exec.id}`,
        kind: 'execution',
        title: `${exec.workflowName} (${exec.id})`,
        subtitle: `Execution • ${exec.status.replace('_', ' ')}`,
        to: `/dashboard/executions/${exec.id}`,
      });
    }
  }

  for (const item of workspaceItems) {
    if (item.name.toLowerCase().includes(q) || item.path.toLowerCase().includes(q)) {
      results.push({
        id: `ws-${item.id}`,
        kind: 'resource',
        title: item.name,
        subtitle: `${item.type === 'folder' ? 'Folder' : 'File'} • ${item.path}`,
        to: `/dashboard/workspace?path=${encodeURIComponent(item.path)}`,
      });
    }
  }

  return results.slice(0, 12);
}
