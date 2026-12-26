import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (nextPage: number) => void;
}

export const Pagination: React.FC<PaginationProps> = ({
  page,
  pageSize,
  total,
  onPageChange,
}) => {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (total === 0) return null;

  const start = (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);

  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-[#E5EAF0] bg-white px-4 py-3 text-xs text-[#6B7280]">
      <span>
        Showing <strong className="text-[#111827]">{start}</strong>–
        <strong className="text-[#111827]">{end}</strong> of{' '}
        <strong className="text-[#111827]">{total}</strong> results
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex items-center gap-1 rounded-[10px] border border-[#E5EAF0] bg-white px-2.5 py-1.5 font-semibold text-[#111827] hover:bg-[#F5F7FB] disabled:opacity-40"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Prev
        </button>
        <span className="px-2 font-semibold text-[#111827]">
          Page {page} / {totalPages}
        </span>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex items-center gap-1 rounded-[10px] border border-[#E5EAF0] bg-white px-2.5 py-1.5 font-semibold text-[#111827] hover:bg-[#F5F7FB] disabled:opacity-40"
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
