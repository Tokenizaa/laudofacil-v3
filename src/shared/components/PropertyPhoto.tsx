import { useState } from 'react';
import { Building2 } from 'lucide-react';

interface PropertyPhotoProps {
  src?: string;
  alt: string;
  className?: string;
}

export function PropertyPhoto({ src, alt, className = 'h-40 w-full object-cover' }: PropertyPhotoProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-slate-100 text-slate-400 border border-slate-200 ${className}`}
      >
        <Building2 className="h-7 w-7 stroke-[1.5]" aria-hidden="true" />
        <span className="mt-2 text-xs text-slate-500 px-3 text-center truncate max-w-full">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
