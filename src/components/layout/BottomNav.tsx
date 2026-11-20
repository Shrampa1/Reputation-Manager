import { NavLink, useNavigate } from 'react-router-dom';
import { Briefcase, ClipboardCheck, LayoutDashboard, Star, MapPin, CalendarDays, Inbox, LogOut, Megaphone, Plug, Target, Workflow } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { useAuth } from '@/context/AuthContext';
import { getInitials } from '@/lib/user';
import { useBranding } from '@/hooks/useBranding';
import { useLocationContext } from '@/context/LocationContext';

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
  const { user, signOut } = useAuth();
  const { can, isClient, hasAgencyPlan, isPlatformAdmin } = useLocationContext();
  const branding = useBranding();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  return (
    <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between px-4 h-14 bg-white/90 backdrop-blur-lg border-b border-slate-200/80">
      <Logo className="text-sm" markClassName="w-8 h-8" branding={branding} />
      <div className="flex items-center gap-2">
        {!isClient && (hasAgencyPlan || isPlatformAdmin) && (
        <NavLink
          to="/agency"
          title="Agency"
          aria-label="Agency"
          className={({ isActive }) =>
            `flex items-center justify-center w-8 h-8 rounded-lg transition-colors ${
              isActive ? 'bg-sky-50 text-sky-600' : 'text-slate-400 hover:text-slate-600'
            }`
          }
        >
          <Briefcase className="w-4 h-4" />
        </NavLink>
        )}
        {can('ads.view') && !isClient && (
        <NavLink
          to="/ads"
          title="Ads"
          aria-label="Ads"
          className={({ isActive }) =>
            `flex items-center justify-center w-8 h-8 rounded-lg transition-colors ${
              isActive ? 'bg-sky-50 text-sky-600' : 'text-slate-400 hover:text-slate-600'
            }`
          }
        >
          <Megaphone className="w-4 h-4" />
        </NavLink>
        )}
        {can('integrations.manage') && (
        <NavLink
          to="/integrations"
          title="Integrations"
          aria-label="Integrations"
          className={({ isActive }) =>
            `flex items-center justify-center w-8 h-8 rounded-lg transition-colors ${
              isActive ? 'bg-sky-50 text-sky-600' : 'text-slate-400 hover:text-slate-600'
            }`
          }
        >
          <Plug className="w-4 h-4" />
        </NavLink>
        )}
        {can('prospects.manage') && (
        <NavLink
          to="/prospects"
          title="Prospect audits"
          aria-label="Prospect audits"
          className={({ isActive }) =>
            `flex items-center justify-center w-8 h-8 rounded-lg transition-colors ${
              isActive ? 'bg-sky-50 text-sky-600' : 'text-slate-400 hover:text-slate-600'
            }`
          }
        >
          <Target className="w-4 h-4" />
        </NavLink>
        )}
        {can('integrations.manage') && (
        <NavLink
          to="/automations"
          title="Automations"
          aria-label="Automations"
          className={({ isActive }) =>
            `flex items-center justify-center w-8 h-8 rounded-lg transition-colors ${
              isActive ? 'bg-sky-50 text-sky-600' : 'text-slate-400 hover:text-slate-600'
            }`
          }
        >
          <Workflow className="w-4 h-4" />
        </NavLink>
        )}
        <NavLink
          to="/settings"
          title="Profile & Settings"
          aria-label="Profile & Settings"
          className={({ isActive }) =>
            `flex items-center justify-center w-8 h-8 rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 text-white text-xs font-semibold ${
              isActive ? 'ring-2 ring-sky-400 ring-offset-1' : ''
            }`
          }
        >
          {getInitials(user)}
        </NavLink>
        <button
          onClick={handleSignOut}
          className="flex items-center justify-center w-8 h-8 rounded-lg text-slate-400 hover:text-rose-500 transition-colors"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
}
