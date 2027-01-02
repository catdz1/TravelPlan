export type PackingValue = { id: string; version: number; text: string; checked?: boolean };
export type PackingDraft = {
  base: PackingValue;
  draft: string;
  busy?: "save" | "delete" | "reload";
  error?: string;
  retryable?: boolean;
  conflict?: boolean;
};

export function dirty(row: PackingDraft) {
  return row.draft !== row.base.text;
}

// Giữ dòng đã biến mất trên máy chủ nếu vẫn còn nháp hoặc lỗi cần xử lý.
export function packingRows(server: PackingValue[], edits: Map<string, PackingDraft>) {
  const rows = new Map<string, PackingDraft>();
  for (const value of server) {
    const edit = edits.get(value.id);
    rows.set(value.id, edit && (edit.busy || edit.error || dirty(edit) || edit.base.version > value.version)
      ? edit : { base: value, draft: value.text });
  }
  for (const [id, edit] of edits) {
    if (!rows.has(id) && (dirty(edit) || edit.busy || edit.error)) rows.set(id, edit);
  }
  return [...rows.values()];
}

export function savedDraft(row: PackingDraft, sent: string | undefined, base: PackingValue): PackingDraft {
  return { base, draft: row.draft === sent ? base.text : row.draft };
}

export function packingWarning(row: PackingDraft, server?: PackingValue) {
  if (row.busy) return;
  if (!server) return "Đã bị thành viên khác xóa.";
  if (server.version > row.base.version) return "Đã bị thành viên khác chỉnh sửa trên máy chủ.";
  return row.error;
}
