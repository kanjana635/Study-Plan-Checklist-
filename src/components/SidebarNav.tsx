import { BookOpen, FileCheck2, LayoutDashboard } from 'lucide-react';
import type { NavItem, PageId } from '../types/app';

interface SidebarNavProps {
  items: NavItem[];
  activePage: PageId;
  onSelectPage: (pageId: PageId) => void;
}

const PAGE_ICONS: Record<PageId, typeof LayoutDashboard> = {
  overview: LayoutDashboard,
  curriculum: BookOpen,
  'student-check': FileCheck2,
};

export function SidebarNav({ items, activePage, onSelectPage }: SidebarNavProps) {
  return (
    <>
      {/* Mobile compact horizontal navigation */}
      <nav
        aria-label="เมนูหลัก"
        className="lg:hidden bg-white border-b border-slate-200 px-4 py-2 overflow-x-auto print:hidden"
      >
        <div className="flex items-center gap-2 min-w-max">
          {items.map((item) => {
            const Icon = PAGE_ICONS[item.id];
            const isActive = item.id === activePage;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectPage(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[44px] rounded-md text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-800 ${
                  isActive
                    ? 'bg-blue-950 text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Desktop left sidebar navigation */}
      <aside className="hidden lg:block w-64 shrink-0 print:hidden">
        <nav
          aria-label="เมนูหลัก"
          className="bg-white border border-slate-200 rounded-lg p-3 sticky top-6"
        >
          <p className="px-3 pt-1 pb-2 text-xs font-semibold text-slate-500">
            เมนูระบบ
          </p>
          <ul className="space-y-1">
            {items.map((item) => {
              const Icon = PAGE_ICONS[item.id];
              const isActive = item.id === activePage;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onSelectPage(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 min-h-[44px] rounded-md text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-800 ${
                      isActive
                        ? 'bg-blue-950 text-white font-semibold'
                        : 'text-slate-700 font-medium hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-blue-100' : 'text-slate-500'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
      </aside>
    </>
  );
}
