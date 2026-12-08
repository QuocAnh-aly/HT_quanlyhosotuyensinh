import React, { useEffect, useState } from 'react';
import { apiGet, apiPost } from '../api/client';
import { usePaged } from './Pager';

type Row = Record<string, string | number | null>;

interface Field {
  name: string;
  label: string;
  type?: 'text' | 'number' | 'date' | 'textarea' | 'select' | 'password';
  options?: Array<{ value: string | number; label: string }>;
  required?: boolean;
}

interface Action {
  id: string;
  label: string;
  row?: boolean;
  danger?: boolean;
  keys?: string[];
  when?: Record<string, string[]>;
  fields: Field[];
}

interface Screen {
  title: string;
  note?: string;
  empty?: string;
  columns: [string, string][];
  rows: Row[];
  actions: Action[];
}

interface Props {
  name: string;
  onChanged: () => Promise<void>;
  onError: (err: unknown) => void;
  onDone: (message: string) => void;
}

const INPUT = 'w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-2 focus:outline-teal-600';

/** Bảng dữ liệu + tìm kiếm + biểu mẫu thêm / sửa / xóa, mô tả do máy chủ gửi về. */
export function ResourceScreen({ name, onChanged, onError, onDone }: Props) {
  const [screen, setScreen] = useState<Screen | null>(null);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<{ action: Action; row?: Row } | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    apiGet<Screen>(`/r/${name}`).then(setScreen).catch(onError);
  }, [name, version, onError]);

  const keyword = search.trim().toLowerCase();
  const rows = (screen?.rows ?? []).filter((r) => !keyword || Object.values(r).join(' ').toLowerCase().includes(keyword));
  const [pageRows, pager] = usePaged(rows);

  if (!screen) return <p className="text-sm text-slate-500">Đang tải…</p>;
  const rowActions = screen.actions.filter((a) => a.row);

  const open = (action: Action, row?: Row) => {
    setValues(
      Object.fromEntries(action.fields.map((f) => [f.name, f.type === 'password' ? '' : String(row?.[f.name] ?? '')]))
    );
    setEditing({ action, row });
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    setBusy(true);
    try {
      const res = await apiPost<{ thongBao?: string } | null>(`/r/${name}/${editing.action.id}`, { row: editing.row, values });
      setEditing(null);
      setVersion((v) => v + 1);
      await onChanged();
      onDone(res?.thongBao ?? `Đã thực hiện: ${editing.action.label}.`);
    } catch (err) {
      onError(err);
    } finally {
      setBusy(false);
    }
  };

  const allowed = (action: Action, row: Row) =>
    Object.entries(action.when ?? {}).every(([column, list]) => list.includes(String(row[column] ?? '')));


  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold text-slate-900">{screen.title}</h2>
        {screen.note && <p className="text-sm text-slate-500 mt-1">{screen.note}</p>}
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="p-3 flex flex-wrap items-center gap-2 border-b border-slate-200">
          <input
            aria-label="Tìm kiếm"
            placeholder="Tìm kiếm…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`${INPUT} max-w-xs`}
          />
          <span className="text-xs text-slate-500">{rows.length} dòng</span>
          <div className="ml-auto flex gap-2">
            {screen.actions
              .filter((a) => !a.row)
              .map((action) => (
                <button
                  key={action.id}
                  type="button"
                  onClick={() => open(action)}
                  className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
                >
                  + {action.label}
                </button>
              ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                {screen.columns.map(([key, label]) => (
                  <th key={key} className="px-4 py-2.5 text-left font-semibold whitespace-nowrap">
                    {label}
                  </th>
                ))}
                {rowActions.length > 0 && <th className="px-4 py-2.5 text-right font-semibold">Thao tác</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pageRows.map((row, index) => (
                <tr key={index} className="hover:bg-slate-50">
                  {screen.columns.map(([key]) => (
                    <td key={key} className="px-4 py-2.5 align-top">
                      {row[key] ?? '—'}
                    </td>
                  ))}
                  {rowActions.length > 0 && (
                    <td className="px-4 py-2 text-right whitespace-nowrap space-x-1.5">
                      {rowActions
                        .filter((a) => allowed(a, row))
                        .map((action) => (
                          <button
                            key={action.id}
                            type="button"
                            onClick={() => open(action, row)}
                            className={`px-2.5 py-1 border rounded-lg font-medium cursor-pointer ${
                              action.danger
                                ? 'border-red-200 text-red-700 hover:bg-red-50'
                                : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {action.label}
                          </button>
                        ))}
                    </td>
                  )}
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={screen.columns.length + 1} className="px-4 py-8 text-center text-slate-500">
                    {screen.empty ?? 'Chưa có dữ liệu.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {pager}
      </div>

      {editing && (
        <div className="fixed inset-0 z-40 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={submit}
            role="dialog"
            aria-modal="true"
            aria-label={editing.action.label}
            className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white rounded-2xl p-6 space-y-3"
          >
            <h3 className="text-base font-bold">{editing.action.label}</h3>
            {editing.row && (
              <p className="text-xs text-slate-500">
                Bản ghi: {(editing.action.keys ?? []).map((k) => editing.row?.[k.split(':')[0]]).join(' · ')}
              </p>
            )}
            {editing.action.fields.length === 0 && <p className="text-sm">Xác nhận thực hiện “{editing.action.label}”?</p>}
            {editing.action.fields.map((field) => {
              const props = {
                id: `f-${field.name}`,
                required: field.required,
                value: values[field.name] ?? '',
                onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
                  const value = e.target.value;
                  setValues((v) => ({ ...v, [field.name]: value }));
                },
                className: INPUT,
              };
              return (
                <div key={field.name}>
                  <label htmlFor={props.id} className="block text-xs font-semibold text-slate-600 mb-1">
                    {field.label}
                    {field.required && <span className="text-red-600"> *</span>}
                  </label>
                  {field.type === 'select' ? (
                    <select {...props}>
                      <option value="">— Chọn —</option>
                      {field.options?.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  ) : field.type === 'textarea' ? (
                    <textarea rows={3} {...props} />
                  ) : (
                    <input type={field.type ?? 'text'} step={field.type === 'number' ? 'any' : undefined} {...props} />
                  )}
                </div>
              );
            })}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 text-xs font-medium border border-slate-300 rounded-lg cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="submit"
                disabled={busy}
                className={`px-4 py-2 text-xs font-semibold text-white rounded-lg cursor-pointer disabled:opacity-50 ${
                  editing.action.danger ? 'bg-red-600 hover:bg-red-700' : 'bg-teal-700 hover:bg-teal-800'
                }`}
              >
                {busy ? 'Đang xử lý…' : 'Xác nhận'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
