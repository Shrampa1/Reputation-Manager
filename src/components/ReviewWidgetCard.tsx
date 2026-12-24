import { Link } from 'react-router-dom';
import { ArrowRight, LayoutGrid } from 'lucide-react';
import { useLocationContext } from '@/context/LocationContext';

/** Settings → Website reviews widget: the widgets now have their own page (Reputation → Website widgets). */
export function ReviewWidgetCard() {
  const { can } = useLocationContext();
  return (
    <section id="widget" className="card p-5 scroll-mt-20 flex items-start gap-3 flex-wrap">
      <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-slate-100 text-slate-600 shrink-0">
        <LayoutGrid className="w-[18px] h-[18px]" />
      </div>
      <div className="flex-1 min-w-[200px]">
        <h2 className="text-base font-bold text-slate-900">Website reviews widgets</h2>
        <p className="text-sm text-slate-500">Show your best reviews on your own website: carousels, a wall of love with videos, a floating badge and more. Code you pasted before keeps working.</p>
      </div>
      {can('business.edit') && <Link to="/widgets" className="btn-secondary text-sm">Open widgets <ArrowRight className="w-4 h-4" /></Link>}
    </section>
  );
}
