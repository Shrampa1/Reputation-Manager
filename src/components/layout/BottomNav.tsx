import { useCallback, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { ClipboardCheck, LayoutDashboard, Star, MapPin, CalendarDays, Inbox, Menu } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { useAuth } from '@/context/AuthContext';
import { getInitials } from '@/lib/user';
import { useBranding } from '@/hooks/useBranding';
import { useLocationContext } from '@/context/LocationContext';
import { NotificationBell } from '@/components/NotificationBell';
import { MobileMenu } from '@/components/layout/Sidebar';

const navItems = [
  { label: 'Home', path: '/', icon: LayoutDashboard },
  { label: 'Reviews', path: '/reviews', icon: Star },
  { label: 'SEO', path: '/seo', icon: MapPin },
  { label: 'Social', path: '/social', icon: CalendarDays },
  { label: 'Leads', path: '/leads', icon: Inbox },
];

export function BottomNav() {
  const { isClient } = useLocationContext();
  // Clients see their reviews and what's waiting for their approval
  const items = isClient ? [...navItems.slice(0, 2), { label: 'Approvals', path: '/approvals', icon: ClipboardCheck }] : navItems;
  return (
    <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/90 backdrop-blur-lg border-t border-slate-200/80 pb-[env(safe-area-inset-bottom)]">
      <div className="flex items-center justify-around px-2 h-16">
        {items.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === '/'}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-lg transition-all ${
                isActive ? 'text-sky-600' : 'text-slate-400'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <div className={`flex items-center justify-center w-8 h-8 rounded-lg transition-all ${isActive ? 'bg-sky-50' : ''}`}>
                  <item.icon className="w-[20px] h-[20px]" />
                </div>
                <span className="text-[10px] font-medium">{item.label}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

export function MobileHeader() {
  const { user } = useAuth();
  const branding = useBranding();
  const [menu, setMenu] = useState(false);
  const close = useCallback(() => setMenu(false), []);

  return (
    <header className="lg:hidden sticky top-0 z-30 flex items-center gap-2 px-3 h-14 bg-white/90 backdrop-blur-lg border-b border-slate-200/80">
      <button type="button" onClick={() => setMenu(true)} aria-label="Open menu" aria-expanded={menu} className="flex items-center justify-center w-9 h-9 rounded-lg text-slate-600 hover:bg-slate-100">
        <Menu className="w-5 h-5" />
      </button>
      <NavLink to="/" className="flex-1 min-w-0 flex items-center">
        <Logo className="text-sm" markClassName="w-8 h-8" branding={branding} />
      </NavLink>
      <NotificationBell align="right" />
      <NavLink
        to="/settings"
        title="Profile & Settings"
        aria-label="Profile & Settings"
        className={({ isActive }) =>
          `flex items-center justify-center w-8 h-8 shrink-0 rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 text-white text-xs font-semibold ${
            isActive ? 'ring-2 ring-sky-400 ring-offset-1' : ''
          }`
        }
      >
        {getInitials(user)}
      </NavLink>
      {menu && <MobileMenu onClose={close} />}
    </header>
  );
}
