/**
 * A merchant's own theme, as support sees it.
 *
 * A merchant who edits their theme's code calls when a build fails or the
 * store looks wrong. Until now staff could not see what they see: which theme
 * the code started from, the files, the builds and why one failed. This is
 * read-only; fixing the code is the merchant's (or their developer's) job in
 * the hub.
 *
 * Builds are kept for a day, so the list is today's.
 */

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import {
  Badge,
  Button,
  Card,
  DataTable,
  Dialog,
  EmptyState,
  type DataTableColumn,
} from "@/ds";
import { formatDateTime } from "@/lib/format";
import { apiClient } from "@/services/api";

interface BuildProblem {
  file: string | null;
  line: number | null;
  column: number | null;
  message: string;
  source: string;
}

interface WorkspaceBuild {
  build_id: string;
  status: string;
  kind: "publish" | "preview" | null;
  version: string | null;
  error: string | null;
  problems: BuildProblem[] | null;
  log: string | null;
  started_at: string | null;
  completed_at: string | null;
}

interface WorkspaceFile {
  path: string;
  size: number;
  updated_at: string | null;
}

interface ThemeWorkspace {
  source: string | null;
  source_version: string | null;
  files: WorkspaceFile[];
  builds: WorkspaceBuild[];
}

interface WorkspaceFileContent {
  path: string;
  size: number;
  binary: boolean;
  content: string | null;
}

const statusTone = (status: string) =>
  status === "complete" ? "success" : status === "failed" ? "danger" : "warning";

const where = (p: BuildProblem) =>
  p.file ? `${p.file}${p.line ? `:${p.line}${p.column ? `:${p.column}` : ""}` : ""}` : "";

const pre: React.CSSProperties = {
  maxHeight: 360,
  overflow: "auto",
  whiteSpace: "pre-wrap",
  wordBreak: "break-word",
  fontSize: 12,
  lineHeight: 1.6,
  margin: 0,
  direction: "ltr",
  textAlign: "left",
};

function BuildDialog({ build, onClose }: { build: WorkspaceBuild; onClose: () => void }) {
  const problems = build.problems ?? [];
  return (
    <Dialog
      open
      width={760}
      title={`${build.kind === "preview" ? "Preview build" : "Publish"} · ${build.status}`}
      description={build.error ?? undefined}
      onClose={onClose}
      footer={<Button variant="ghost" onClick={onClose}>Close</Button>}
    >
      {problems.length > 0 ? (
        <ul style={{ margin: "0 0 16px", paddingInlineStart: 18 }}>
          {problems.map((p, i) => (
            <li key={i} style={{ marginBottom: 6 }}>
              {where(p) ? <code dir="ltr">{where(p)}</code> : null} {p.message}
            </li>
          ))}
        </ul>
      ) : null}
      {build.log ? <pre style={pre}>{build.log}</pre> : <p>No build log was kept.</p>}
    </Dialog>
  );
}

function FileDialog({ storeId, path, onClose }: { storeId: string; path: string; onClose: () => void }) {
  const file = useQuery({
    queryKey: ["theme-workspace-file", storeId, path],
    queryFn: () =>
      apiClient<WorkspaceFileContent>(
        `/admin/stores/${storeId}/theme-workspace/file?path=${encodeURIComponent(path)}`,
      ),
  });
  return (
    <Dialog
      open
      width={860}
      title={path}
      onClose={onClose}
      footer={<Button variant="ghost" onClick={onClose}>Close</Button>}
    >
      {file.isLoading ? (
        <p>Loading…</p>
      ) : file.isError ? (
        <p>{file.error instanceof Error ? file.error.message : "The file did not load."}</p>
      ) : file.data?.binary ? (
        <p>A font or image, {Math.max(1, Math.round((file.data.size ?? 0) / 1024))} KB. Not shown here.</p>
      ) : (
        <pre style={pre}>{file.data?.content}</pre>
      )}
    </Dialog>
  );
}

export function ThemeWorkspacePanel({ storeId }: { storeId: string | null | undefined }) {
  const [build, setBuild] = useState<WorkspaceBuild | null>(null);
  const [filePath, setFilePath] = useState<string | null>(null);
  const [showFiles, setShowFiles] = useState(false);

  const workspace = useQuery({
    queryKey: ["theme-workspace", storeId],
    queryFn: () => apiClient<ThemeWorkspace>(`/admin/stores/${storeId}/theme-workspace`),
    enabled: Boolean(storeId),
  });

  const data = workspace.data;
  const files = data?.files ?? [];
  const builds = data?.builds ?? [];

  const columns: DataTableColumn<WorkspaceBuild>[] = [
    { key: "started_at", header: "Started", mono: true, render: (b) => formatDateTime(b.started_at) },
    { key: "kind", header: "Kind", render: (b) => (b.kind === "preview" ? "Preview" : "Publish") },
    { key: "status", header: "Status", render: (b) => <Badge tone={statusTone(b.status)}>{b.status}</Badge> },
    {
      key: "error",
      header: "Why it failed",
      render: (b) => (
        <span dir="ltr" style={{ display: "block", maxWidth: 420, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {b.error ?? "—"}
        </span>
      ),
    },
    {
      key: "actions",
      header: "",
      align: "end",
      render: (b) => (
        <Button size="sm" variant="ghost" onClick={() => setBuild(b)}>
          Log
        </Button>
      ),
    },
  ];

  return (
    <>
      <Card
        title="Own theme code"
        subtitle={
          workspace.isLoading
            ? "Loading…"
            : files.length === 0
              ? "This merchant has not opened the code editor"
              : `${files.length} files${data?.source ? `, copied from ${data.source}${data.source_version ? ` ${data.source_version}` : ""}` : ""}`
        }
        flush
        actions={
          files.length > 0 ? (
            <Button size="sm" variant="ghost" onClick={() => setShowFiles((open) => !open)}>
              {showFiles ? "Hide files" : "Show files"}
            </Button>
          ) : undefined
        }
      >
        <DataTable
          columns={columns}
          rows={builds}
          rowKey={(b) => b.build_id}
          dense
          loading={workspace.isLoading}
          caption="Today's theme builds"
          empty={
            <EmptyState
              kind={workspace.isError ? "error" : "empty"}
              icon="plug"
              title={workspace.isError ? "The workspace failed to load" : "No builds today"}
              body={
                workspace.isError
                  ? workspace.error instanceof Error
                    ? workspace.error.message
                    : "The request did not complete."
                  : "A build appears here when the merchant previews or publishes their theme code. Builds are kept for a day."
              }
            />
          }
        />
        {showFiles ? (
          <ul style={{ margin: 0, padding: "8px 16px 16px", listStyle: "none", maxHeight: 320, overflow: "auto" }}>
            {files.map((f) => (
              <li key={f.path} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "3px 0" }}>
                <button
                  type="button"
                  dir="ltr"
                  onClick={() => setFilePath(f.path)}
                  style={{ background: "none", border: 0, padding: 0, cursor: "pointer", font: "inherit", color: "inherit", textDecoration: "underline", textAlign: "left" }}
                >
                  {f.path}
                </button>
                <span className="ntb__sub">{Math.max(1, Math.round(f.size / 1024))} KB</span>
              </li>
            ))}
          </ul>
        ) : null}
      </Card>

      {build ? <BuildDialog build={build} onClose={() => setBuild(null)} /> : null}
      {filePath && storeId ? (
        <FileDialog storeId={storeId} path={filePath} onClose={() => setFilePath(null)} />
      ) : null}
    </>
  );
}
