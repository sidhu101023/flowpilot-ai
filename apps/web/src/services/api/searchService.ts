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

  const store = readPortalStore();
  const results: GlobalSearchResult[] = [];

  for (const wf of store.workflows) {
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

  for (const tpl of MARKETPLACE_TEMPLATES) {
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

  for (const exec of store.executions) {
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

  for (const item of store.workspaceItems) {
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
