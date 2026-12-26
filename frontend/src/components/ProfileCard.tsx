import React from 'react';
import { resolveMediaUrl } from '../services/api';
import { StatusBadge } from './StatusBadge';

interface ProfileCardProps {
  name: string;
  code?: string;
  subtitle?: string;
  photoUrl?: string | null;
  status?: string | null;
  meta?: string;
  size?: 'sm' | 'md';
}

export const ProfileAvatar: React.FC<{
  name: string;
  photoUrl?: string | null;
  size?: 'sm' | 'md' | 'lg';
}> = ({ name, photoUrl, size = 'md' }) => {
  const src = resolveMediaUrl(photoUrl);
  const dims = {
    sm: 'h-8 w-8 text-xs',
    md: 'h-10 w-10 text-sm',
    lg: 'h-14 w-14 text-lg',
  }[size];

  if (src) {
    return (
      <img
        src={src}
        alt={name}
        className={`${dims} rounded-full object-cover border border-[#E5EAF0] shrink-0`}
      />
    );
  }
  return (
    <div
      className={`${dims} rounded-full bg-[#E4F7EC] text-[#063B2E] font-bold flex items-center justify-center shrink-0 border border-[#079B59]/20`}
    >
      {name.charAt(0).toUpperCase()}
    </div>
  );
};

export const ProfileCard: React.FC<ProfileCardProps> = ({
  name,
  code,
  subtitle,
  photoUrl,
  status,
  meta,
}) => {
  return (
    <div className="flex items-center gap-3 min-w-0">
      <ProfileAvatar name={name} photoUrl={photoUrl} size="md" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="truncate text-sm font-semibold text-[#111827]">{name}</p>
          {status && <StatusBadge status={status} />}
        </div>
        <p className="truncate text-xs text-[#6B7280]">
          {code ? <span className="font-mono font-medium text-[#111827]/75">{code}</span> : null}
          {code && subtitle ? ' · ' : null}
          {subtitle}
        </p>
        {meta && <p className="truncate text-[11px] text-[#6B7280] mt-0.5">{meta}</p>}
      </div>
    </div>
  );
};
