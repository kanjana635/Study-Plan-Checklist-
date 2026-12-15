import { AlertCircle } from 'lucide-react';

interface DemoNoticeBannerProps {
  title: string;
  description: string;
}

export function DemoNoticeBanner({ title, description }: DemoNoticeBannerProps) {
  return (
    <section
      aria-label="ประกาศสถานะต้นแบบ"
      className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-start gap-3"
    >
      <AlertCircle className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" aria-hidden="true" />
      <div className="space-y-1 text-sm text-amber-950">
        <p className="font-semibold">{title}</p>
        <p className="text-amber-900 leading-relaxed">{description}</p>
      </div>
    </section>
  );
}
