import React, { useState } from 'react';
import { Dumbbell } from 'lucide-react';
import { resolveMediaUrl } from '../services/api';

interface Props {
  mediaUrl?: string | null;
  thumbnailUrl?: string | null;
  name: string;
  muscleGroup: string;
  className?: string;
}

export const ExerciseMediaPreview: React.FC<Props> = ({
  mediaUrl,
  thumbnailUrl,
  name,
  muscleGroup,
  className = 'h-44 w-full',
}) => {
  const [failed, setFailed] = useState(false);
  const resolved = resolveMediaUrl(mediaUrl || thumbnailUrl);
  const isVideo = Boolean(resolved && /\.(mp4|webm)(\?.*)?$/i.test(resolved));

  if (resolved && !failed) {
    if (isVideo) {
      return (
        <video
          src={resolved}
          controls
          playsInline
          loop
          muted
          onError={() => setFailed(true)}
          className={`${className} rounded-[14px] bg-[#063B2E] object-cover`}
        />
      );
    }
    return (
      <img
        src={resolved}
        alt={name}
        onError={() => setFailed(true)}
        className={`${className} rounded-[14px] bg-[#F5F7FB] object-cover border border-[#E5EAF0]`}
      />
    );
  }

  return (
    <div
      className={`${className} flex flex-col items-center justify-center rounded-[14px] border border-[#079B59]/20 bg-gradient-to-br from-[#063B2E] to-[#079B59] p-4 text-center text-white`}
    >
      <div className="rounded-[14px] bg-white/15 p-3 text-[#E4F7EC] ring-1 ring-white/20">
        <Dumbbell className="h-7 w-7" />
      </div>
      <span className="mt-2 text-xs font-semibold uppercase tracking-wider text-[#E4F7EC]">
        {muscleGroup}
      </span>
      <span className="mt-0.5 text-xs text-white/80 line-clamp-1">{name}</span>
    </div>
  );
};
