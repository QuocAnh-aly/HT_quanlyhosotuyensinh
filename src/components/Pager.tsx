import { useEffect, useState } from 'react';

/** Phân trang danh sách (Bảng 4.5). Trả về các dòng của trang hiện tại và thanh chuyển trang. */
export function usePaged<T>(items: T[], size = 20): [T[], React.ReactNode] {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(items.length / size));
  useEffect(() => {
    if (page >= pages) setPage(0);
  }, [page, pages]);
  const current = Math.min(page, pages - 1);
  const rows = items.slice(current * size, current * size + size);
  const pager =
    items.length > size ? (
      <div className="no-print flex items-center justify-end gap-2 px-4 py-2.5 text-xs text-slate-600 border-t border-slate-100">
        <span>
          {current * size + 1}–{Math.min(items.length, current * size + size)} / {items.length}
        </span>
        <button
          type="button"
          disabled={current === 0}
          onClick={() => setPage(current - 1)}
          className="px-2.5 py-1 border border-slate-300 rounded-lg disabled:opacity-40 cursor-pointer"
        >
          Trước
        </button>
        <span>
          Trang {current + 1}/{pages}
        </span>
        <button
          type="button"
          disabled={current >= pages - 1}
          onClick={() => setPage(current + 1)}
          className="px-2.5 py-1 border border-slate-300 rounded-lg disabled:opacity-40 cursor-pointer"
        >
          Sau
        </button>
      </div>
    ) : null;
  return [rows, pager];
}
