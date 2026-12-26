import React from 'react';

const STYLE_MAP: Record<string, string> = {
  active: 'bg-[#E4F7EC] text-[#16A34A] ring-[#16A34A]/20',
  approved: 'bg-[#E4F7EC] text-[#16A34A] ring-[#16A34A]/20',
  accepted: 'bg-[#E4F7EC] text-[#16A34A] ring-[#16A34A]/20',
  completed: 'bg-[#E4F7EC] text-[#16A34A] ring-[#16A34A]/20',
  verified: 'bg-[#E4F7EC] text-[#16A34A] ring-[#16A34A]/20',
  confirm: 'bg-[#E4F7EC] text-[#16A34A] ring-[#16A34A]/20',
  present: 'bg-[#E4F7EC] text-[#16A34A] ring-[#16A34A]/20',
  available: 'bg-[#E4F7EC] text-[#16A34A] ring-[#16A34A]/20',
  low: 'bg-[#E4F7EC] text-[#16A34A] ring-[#16A34A]/20',

  pending: 'bg-[#FEF3C7] text-[#B45309] ring-[#F59E0B]/25',
  pending_verification: 'bg-[#FEF3C7] text-[#B45309] ring-[#F59E0B]/25',
  draft_trainer_review: 'bg-[#FEF3C7] text-[#B45309] ring-[#F59E0B]/25',
  moderate: 'bg-[#FEF3C7] text-[#B45309] ring-[#F59E0B]/25',
  pending_member_acceptance: 'bg-[#EFF6FF] text-[#2563EB] ring-[#2563EB]/20',
  booked: 'bg-[#EFF6FF] text-[#2563EB] ring-[#2563EB]/20',
  checked_in: 'bg-[#E0F2FE] text-[#0369A1] ring-[#0284C7]/20',
  in_progress: 'bg-[#EFF6FF] text-[#2563EB] ring-[#2563EB]/20',
  assigned: 'bg-[#EFF6FF] text-[#2563EB] ring-[#2563EB]/20',
  rest_day: 'bg-[#E0F2FE] text-[#0369A1] ring-[#0284C7]/20',
  redeemed: 'bg-[#EFF6FF] text-[#2563EB] ring-[#2563EB]/20',
  unscheduled_visit: 'bg-[#E0F2FE] text-[#0369A1] ring-[#0284C7]/20',

  correction_needed: 'bg-[#FFEDD5] text-[#C2410C] ring-[#F97316]/25',
  request_correction: 'bg-[#FFEDD5] text-[#C2410C] ring-[#F97316]/25',
  mark_incomplete: 'bg-[#FEE2E2] text-[#DC2626] ring-[#DC2626]/20',
  expired: 'bg-[#FEE2E2] text-[#DC2626] ring-[#DC2626]/20',
  rejected: 'bg-[#FEE2E2] text-[#DC2626] ring-[#DC2626]/20',
  leave: 'bg-[#FEE2E2] text-[#DC2626] ring-[#DC2626]/20',
  no_show: 'bg-[#FEE2E2] text-[#DC2626] ring-[#DC2626]/20',
  high: 'bg-[#FEE2E2] text-[#DC2626] ring-[#DC2626]/20',
  cancelled: 'bg-[#F3F4F6] text-[#6B7280] ring-[#6B7280]/20',
  superseded: 'bg-[#F3F4F6] text-[#6B7280] ring-[#6B7280]/20',
  disconnected: 'bg-[#F3F4F6] text-[#6B7280] ring-[#6B7280]/20',
  inactive: 'bg-[#F3F4F6] text-[#6B7280] ring-[#6B7280]/20',
  unscheduled: 'bg-[#F3F4F6] text-[#6B7280] ring-[#6B7280]/15',
  none: 'bg-[#F3F4F6] text-[#6B7280] ring-[#6B7280]/15',
};

const LABEL_MAP: Record<string, string> = {
  rest_day: 'Rest Day',
  in_progress: 'In Progress',
  pending_verification: 'Pending Verification',
  correction_needed: 'Correction Needed',
  draft_trainer_review: 'Trainer Review',
  pending_member_acceptance: 'Awaiting Member',
  checked_in: 'Checked In',
  unscheduled_visit: 'Walk-in Visit',
  no_show: 'No Show',
  none: 'Not Active',
};

export const StatusBadge: React.FC<{ status: string | null | undefined }> = ({ status }) => {
  const key = (status || 'none').toLowerCase();
  const cls = STYLE_MAP[key] || 'bg-[#F3F4F6] text-[#374151] ring-[#6B7280]/20';
  const label = LABEL_MAP[key] || key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${cls}`}>
      {label}
    </span>
  );
};
