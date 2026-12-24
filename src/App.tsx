import { lazy, Suspense } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { Sidebar } from '@/components/layout/Sidebar';
import { BottomNav, MobileHeader } from '@/components/layout/BottomNav';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { AdminRoute } from '@/components/AdminRoute';
import { BusinessGate } from '@/components/BusinessGate';
import { LoginPage } from '@/pages/LoginPage';
import { SignupPage } from '@/pages/SignupPage';
import { useLocationContext } from '@/context/LocationContext';
import { ForgotPasswordPage } from '@/pages/ForgotPasswordPage';
import { ResetPasswordPage } from '@/pages/ResetPasswordPage';
import { PortalPage } from '@/pages/PortalPage';
import { BrandingEffect } from '@/hooks/useBranding';
import { LiveChatWatcher } from '@/components/livechat/LiveChatWatcher';
import { CallManager } from '@/components/livechat/CallManager';
import { SiteContext, useHostSite, type SiteRoute } from '@/lib/site';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { installErrorReporting } from '@/lib/errorReport';
import { AppInstall } from '@/components/AppInstall';
// listens for the browser's install prompt, which fires once just after load
import '@/lib/pwa';

installErrorReporting();

// Pages are split into their own files and downloaded when first opened
const page = <K extends string, P extends object>(name: K, load: () => Promise<Record<K, React.ComponentType<P>>>) =>
  lazy(() => load().then((m) => ({ default: m[name] })));
const DashboardPage = page('DashboardPage', () => import('@/pages/DashboardPage'));
const ReviewsPage = page('ReviewsPage', () => import('@/pages/ReviewsPage'));
const SeoPage = page('SeoPage', () => import('@/pages/SeoPage'));
const SocialPage = page('SocialPage', () => import('@/pages/SocialPage'));
const LeadsPage = page('LeadsPage', () => import('@/pages/LeadsPage'));
const BookingsPage = page('BookingsPage', () => import('@/pages/BookingsPage'));
const CustomerPage = page('CustomerPage', () => import('@/pages/CustomerPage'));
const DealsPage = page('DealsPage', () => import('@/pages/DealsPage'));
const InvoicesPage = page('InvoicesPage', () => import('@/pages/InvoicesPage'));
const InvoiceEditorPage = page('InvoiceEditorPage', () => import('@/pages/InvoiceEditorPage'));
const PublicInvoicePage = page('PublicInvoicePage', () => import('@/pages/PublicInvoicePage'));
const WorkflowsPage = page('WorkflowsPage', () => import('@/pages/WorkflowsPage'));
const WorkflowEditorPage = page('WorkflowEditorPage', () => import('@/pages/WorkflowEditorPage'));
const WhatsAppPage = page('WhatsAppPage', () => import('@/pages/WhatsAppPage'));
const ReviewSitesPage = page('ReviewSitesPage', () => import('@/pages/ReviewSitesPage'));
const TestimonialsPage = page('TestimonialsPage', () => import('@/pages/TestimonialsPage'));
const RecordTestimonialPage = page('RecordTestimonialPage', () => import('@/pages/RecordTestimonialPage'));
const TestimonialWallPage = page('TestimonialWallPage', () => import('@/pages/TestimonialWallPage'));
const AgencyInvoicesPage = page('AgencyInvoicesPage', () => import('@/pages/AgencyInvoicesPage'));
const QuotesPage = page('QuotesPage', () => import('@/pages/QuotesPage'));
const QuoteEditorPage = page('QuoteEditorPage', () => import('@/pages/QuoteEditorPage'));
const PublicQuotePage = page('PublicQuotePage', () => import('@/pages/PublicQuotePage'));
const RevenuePage = page('RevenuePage', () => import('@/pages/RevenuePage'));
const ReferralsPage = page('ReferralsPage', () => import('@/pages/ReferralsPage'));
const PublicReferralPage = page('PublicReferralPage', () => import('@/pages/PublicReferralPage'));
const TasksPage = page('TasksPage', () => import('@/pages/TasksPage'));
const SegmentsPage = page('SegmentsPage', () => import('@/pages/SegmentsPage'));
const DataExportPage = page('DataExportPage', () => import('@/pages/DataExportPage'));
const WebsiteWidgetsPage = page('WebsiteWidgetsPage', () => import('@/pages/WebsiteWidgetsPage'));
const CustomerPortalPage = page('CustomerPortalPage', () => import('@/pages/CustomerPortalPage'));
const PortalRequestPage = page('PortalRequestPage', () => import('@/pages/CustomerPortalPage'));
const PublicBookingPage = page('PublicBookingPage', () => import('@/pages/PublicBookingPage'));
const ManageBookingPage = page('ManageBookingPage', () => import('@/pages/ManageBookingPage'));
const IntegrationsPage = page('IntegrationsPage', () => import('@/pages/IntegrationsPage'));
const AdsPage = page('AdsPage', () => import('@/pages/AdsPage'));
const AgencyPage = page('AgencyPage', () => import('@/pages/AgencyPage'));
const SettingsPage = page('SettingsPage', () => import('@/pages/SettingsPage'));
const TeamPage = page('TeamPage', () => import('@/pages/TeamPage'));
const ActivityPage = page('ActivityPage', () => import('@/pages/ActivityPage'));
const ReviewLandingPage = page('ReviewLandingPage', () => import('@/pages/ReviewLandingPage'));
const ReportPage = page('ReportPage', () => import('@/pages/ReportPage'));
const ReviewPosterPage = page('ReviewPosterPage', () => import('@/pages/ReviewPosterPage'));
const BillingPage = page('BillingPage', () => import('@/pages/BillingPage'));
const PlatformAdminPage = page('PlatformAdminPage', () => import('@/pages/PlatformAdminPage'));
const LegalPage = page('LegalPage', () => import('@/pages/LegalPage'));
const RoleAccessPage = page('RoleAccessPage', () => import('@/pages/RoleAccessPage'));
const AutomationsPage = page('AutomationsPage', () => import('@/pages/AutomationsPage'));
const ProspectsPage = page('ProspectsPage', () => import('@/pages/ProspectsPage'));
const TemplatesPage = page('TemplatesPage', () => import('@/pages/TemplatesPage'));
const WebsiteChatPage = page('WebsiteChatPage', () => import('@/pages/WebsiteChatPage'));
const LiveChatInboxPage = page('LiveChatInboxPage', () => import('@/pages/LiveChatInboxPage'));
const LiveChatVisitorsPage = page('LiveChatVisitorsPage', () => import('@/pages/LiveChatVisitorsPage'));
const LiveChatRepliesPage = page('LiveChatRepliesPage', () => import('@/pages/LiveChatRepliesPage'));
const LiveChatKnowledgePage = page('LiveChatKnowledgePage', () => import('@/pages/LiveChatKnowledgePage'));
const LiveChatAgentPage = page('LiveChatAgentPage', () => import('@/pages/LiveChatAgentPage'));
const LiveChatAnalyticsPage = page('LiveChatAnalyticsPage', () => import('@/pages/LiveChatAnalyticsPage'));
const HelpCenterPage = page('HelpCenterPage', () => import('@/pages/HelpCenterPage'));
const LeadFormsPage = page('LeadFormsPage', () => import('@/pages/LeadFormsPage'));
const LeadFormEditorPage = page('LeadFormEditorPage', () => import('@/pages/LeadFormEditorPage'));
const PublicFormPage = page('PublicFormPage', () => import('@/pages/PublicFormPage'));
const DomainsPage = page('DomainsPage', () => import('@/pages/DomainsPage'));
const FunnelsPage = page('FunnelsPage', () => import('@/pages/FunnelsPage'));
const FunnelEditorPage = page('FunnelEditorPage', () => import('@/pages/FunnelEditorPage'));
const PublicFunnelPage = page('PublicFunnelPage', () => import('@/pages/PublicFunnelPage'));
const SurveysPage = page('SurveysPage', () => import('@/pages/SurveysPage'));
const SurveyDetailPage = page('SurveyDetailPage', () => import('@/pages/SurveyDetailPage'));
const PublicSurveyPage = page('PublicSurveyPage', () => import('@/pages/PublicSurveyPage'));
const ContactsPage = page('ContactsPage', () => import('@/pages/ContactsPage'));
const CampaignsPage = page('CampaignsPage', () => import('@/pages/CampaignsPage'));
const CampaignEditorPage = page('CampaignEditorPage', () => import('@/pages/CampaignEditorPage'));
const UnsubscribePage = page('UnsubscribePage', () => import('@/pages/UnsubscribePage'));
const ApprovalsPage = page('ApprovalsPage', () => import('@/pages/ApprovalsPage'));
const GooglePage = page('GooglePage', () => import('@/pages/GooglePage'));
const RankingsPage = page('RankingsPage', () => import('@/pages/RankingsPage'));
const ListingsPage = page('ListingsPage', () => import('@/pages/ListingsPage'));
const ClientReportsPage = page('ClientReportsPage', () => import('@/pages/ClientReportsPage'));
const ProspectReportPage = page('ProspectReportPage', () => import('@/pages/ProspectReportPage'));
const SharedAuditPage = page('SharedAuditPage', () => import('@/pages/SharedAuditPage'));

function PageLoading() {
  return (
    <div className="flex items-center justify-center py-20" role="status" aria-label="Loading">
      <Loader2 className="w-6 h-6 text-sky-500 animate-spin" />
    </div>
  );
}

/** Page routes, remounted when the user switches business so no page shows the old one's data. */
function AppRoutes() {
  const { organization } = useLocationContext();
  return (
    <Suspense fallback={<PageLoading />}>
    <Routes key={organization?.id ?? 'none'}>
      <Route path="/" element={<DashboardPage />} />
      <Route path="/reviews" element={<ReviewsPage />} />
      <Route path="/seo" element={<SeoPage />} />
      <Route path="/social" element={<SocialPage />} />
      <Route path="/leads" element={<LeadsPage />} />
      <Route path="/bookings" element={<BookingsPage />} />
      <Route path="/customers/:id" element={<AdminRoute permission="leads.manage"><CustomerPage /></AdminRoute>} />
      <Route path="/deals" element={<AdminRoute permission="leads.manage"><DealsPage /></AdminRoute>} />
      <Route path="/invoices" element={<AdminRoute permission="invoices.manage"><InvoicesPage /></AdminRoute>} />
      <Route path="/invoices/:id" element={<AdminRoute permission="invoices.manage"><InvoiceEditorPage /></AdminRoute>} />
      <Route path="/quotes" element={<AdminRoute permission="invoices.manage"><QuotesPage /></AdminRoute>} />
      <Route path="/quotes/:id" element={<AdminRoute permission="invoices.manage"><QuoteEditorPage /></AdminRoute>} />
      <Route path="/revenue" element={<AdminRoute permission="invoices.manage"><RevenuePage /></AdminRoute>} />
      <Route path="/referrals" element={<AdminRoute permission="leads.manage"><ReferralsPage /></AdminRoute>} />
      <Route path="/tasks" element={<AdminRoute permission="leads.manage"><TasksPage /></AdminRoute>} />
      <Route path="/segments" element={<AdminRoute permission="leads.manage"><SegmentsPage /></AdminRoute>} />
      <Route path="/data-export" element={<AdminRoute permission="business.edit"><DataExportPage /></AdminRoute>} />
      <Route path="/widgets" element={<AdminRoute permission="business.edit"><WebsiteWidgetsPage /></AdminRoute>} />
      <Route path="/workflows" element={<AdminRoute permission="integrations.manage"><WorkflowsPage /></AdminRoute>} />
      <Route path="/workflows/:id" element={<AdminRoute permission="integrations.manage"><WorkflowEditorPage /></AdminRoute>} />
      <Route path="/whatsapp" element={<WhatsAppPage />} />
      <Route path="/review-sites" element={<ReviewSitesPage />} />
      <Route path="/testimonials" element={<TestimonialsPage />} />
      <Route path="/agency-invoices" element={<AgencyInvoicesPage />} />
      <Route path="/forms" element={<LeadFormsPage />} />
      <Route path="/forms/:id" element={<LeadFormEditorPage />} />
      <Route path="/funnels" element={<FunnelsPage />} />
      <Route path="/funnels/:id" element={<FunnelEditorPage />} />
      <Route path="/domains" element={<DomainsPage />} />
      <Route path="/surveys" element={<SurveysPage />} />
      <Route path="/surveys/:id" element={<SurveyDetailPage />} />
      <Route path="/contacts" element={<ContactsPage />} />
      <Route path="/campaigns" element={<CampaignsPage />} />
      <Route path="/campaigns/:id" element={<CampaignEditorPage />} />
      <Route path="/chat" element={<LiveChatInboxPage />} />
      <Route path="/chat/visitors" element={<LiveChatVisitorsPage />} />
      <Route path="/chat/replies" element={<LiveChatRepliesPage />} />
      <Route path="/chat/knowledge" element={<LiveChatKnowledgePage />} />
      <Route path="/chat/agent" element={<LiveChatAgentPage />} />
      <Route path="/chat/analytics" element={<LiveChatAnalyticsPage />} />
      <Route path="/chat/settings" element={<WebsiteChatPage />} />
      <Route path="/ads" element={<AdminRoute permission="ads.view"><AdsPage /></AdminRoute>} />
      <Route path="/agency" element={<AgencyPage />} />
      <Route path="/integrations" element={<AdminRoute permission="integrations.manage"><IntegrationsPage /></AdminRoute>} />
      <Route path="/prospects" element={<AdminRoute permission="prospects.manage"><ProspectsPage /></AdminRoute>} />
      <Route path="/client-reports" element={<AdminRoute permission="business.edit"><ClientReportsPage /></AdminRoute>} />
      <Route path="/listings" element={<ListingsPage />} />
      <Route path="/rankings" element={<RankingsPage />} />
      <Route path="/google" element={<GooglePage />} />
      <Route path="/approvals" element={<ApprovalsPage />} />
      <Route path="/templates" element={<AdminRoute permission="reviews.reply"><TemplatesPage /></AdminRoute>} />
      <Route path="/automations" element={<AdminRoute permission="integrations.manage"><AutomationsPage /></AdminRoute>} />
      <Route path="/activity" element={<AdminRoute permission="activity.view"><ActivityPage /></AdminRoute>} />
      <Route path="/access" element={<RoleAccessPage />} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="/team" element={<TeamPage />} />
      <Route path="/billing" element={<BillingPage />} />
      <Route path="/admin" element={<PlatformAdminPage />} />
    </Routes>
    </Suspense>
  );
}

/** A crashed page shows a message (and is reported) instead of a blank screen; moving on clears it. */
function RoutedBoundary({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  return <ErrorBoundary resetKey={pathname}>{children}</ErrorBoundary>;
}

/** A short page for connected domains with nothing to show (yet). */
function DomainMessage({ title, text }: { title: string; text: string }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
      <div className="card p-8 max-w-sm text-center">
        <h1 className="text-base font-bold text-slate-900">{title}</h1>
        <p className="text-sm text-slate-500 mt-1">{text}</p>
      </div>
    </div>
  );
}

/** A page on a connected domain (D3): the funnel, form, survey or help centre its route shows. */
function SitePage({ site }: { site: SiteRoute }) {
  const id = `${site.type}-${site.slug ?? site.key}`;
  switch (site.type) {
    case 'funnel': return <PublicFunnelPage key={id} />;
    case 'form': return <PublicFormPage key={id} />;
    case 'survey': return <PublicSurveyPage key={id} mode="link" />;
    case 'help': return <HelpCenterPage key={id} />;
    default: return <DomainMessage title="Page not found" text={site.business ? `This page isn’t on ${site.business}’s site.` : 'This page doesn’t exist.'} />;
  }
}

function App() {
  // Customer domains and platform subdomains show a business’s pages instead of the app
  const host = useHostSite();
  if (host.state === 'loading') return <PageLoading />;
  if (host.state === 'pending') return <DomainMessage title="This site is being set up" text="The address is connected but not live yet. Please check back soon." />;
  if (host.state === 'site') {
    return (
      <Suspense fallback={<PageLoading />}>
        <SiteContext.Provider value={host.site}>
          {/* Booking, invoice and testimonial pages work on every connected domain (funnels embed them) */}
          <Routes>
            <Route path="/book/m/:token" element={<ManageBookingPage />} />
            <Route path="/book/:key" element={<PublicBookingPage />} />
            <Route path="/i/:token" element={<PublicInvoicePage />} />
            <Route path="/quote/:token" element={<PublicQuotePage />} />
            <Route path="/my/b/:key" element={<PortalRequestPage />} />
            <Route path="/my/:token" element={<CustomerPortalPage />} />
            <Route path="/ref/:code" element={<PublicReferralPage />} />
            <Route path="/t/w/:key" element={<TestimonialWallPage />} />
            <Route path="/t/:key" element={<RecordTestimonialPage />} />
            <Route path="*" element={<SitePage site={host.site} />} />
          </Routes>
        </SiteContext.Provider>
      </Suspense>
    );
  }
  return (
    <Suspense fallback={<PageLoading />}>
    <>
    <BrandingEffect />
    <Routes>
      {/* An agency's branded client portal (sign-in) */}
      <Route path="/p/:slug" element={<PortalPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/signup" element={<SignupPage />} />
      {/* Public: customers open this from a review-request email */}
      <Route path="/r/:token" element={<ReviewLandingPage />} />
      {/* Public: a lead form's landing page (or ?embed=1 for websites) */}
      <Route path="/f/:slug" element={<PublicFormPage />} />
      {/* Public: a business's booking page (or ?embed=1 for websites and funnels), and the customer's own appointment */}
      <Route path="/book/m/:token" element={<ManageBookingPage />} />
      <Route path="/book/:key" element={<PublicBookingPage />} />
      {/* Public: published funnels */}
      <Route path="/s/:slug" element={<PublicFunnelPage />} />
      <Route path="/s/:slug/:step" element={<PublicFunnelPage />} />
      {/* Public: customer surveys (from the email, or the survey's public link / QR code) */}
      <Route path="/nps/:token" element={<PublicSurveyPage />} />
      <Route path="/nps/l/:key" element={<PublicSurveyPage mode="link" />} />
      {/* Public: an invoice's payment page, and a quote to accept */}
      <Route path="/i/:token" element={<PublicInvoicePage />} />
      <Route path="/quote/:token" element={<PublicQuotePage />} />
      {/* Public: a customer's own page (bookings, quotes, invoices), and "email me my link" */}
      <Route path="/my/b/:key" element={<PortalRequestPage />} />
      <Route path="/my/:token" element={<CustomerPortalPage />} />
      {/* Public: a friend's page from a customer's referral link */}
      <Route path="/ref/:code" element={<PublicReferralPage />} />
      {/* Public: record a video testimonial, and the wall of approved ones (?embed=1 for websites) */}
      <Route path="/t/w/:key" element={<TestimonialWallPage />} />
      <Route path="/t/:key" element={<RecordTestimonialPage />} />
      {/* Public: unsubscribe from campaigns (c), surveys (s) and workflow emails (w) */}
      <Route path="/u/:kind/:token" element={<UnsubscribePage />} />
      {/* Public: a business's help centre (Live chat knowledge base) */}
      <Route path="/help/:key" element={<HelpCenterPage />} />
      <Route path="/help/:key/:articleId" element={<HelpCenterPage />} />
      {/* Public: a prospect audit an agency shared */}
      <Route path="/a/:token" element={<SharedAuditPage />} />
      {/* Public: customers scan the business's counter QR code */}
      <Route path="/q/:key" element={<ReviewLandingPage mode="qr" />} />
      {/* Public legal pages (linked from the landing page footer) */}
      <Route path="/terms" element={<LegalPage page="terms" />} />
      <Route path="/privacy" element={<LegalPage page="privacy" />} />
      <Route path="/refunds" element={<LegalPage page="refunds" />} />
      {/* Print-ready report, without the app's sidebar */}
      <Route
        path="/report"
        element={
          <ProtectedRoute>
            <BusinessGate>
              <ReportPage />
            </BusinessGate>
          </ProtectedRoute>
        }
      />
      {/* A prospect audit report, full page (print-ready) */}
      <Route
        path="/prospects/:id"
        element={
          <ProtectedRoute>
            <BusinessGate>
              <AdminRoute permission="prospects.manage">
                <ProspectReportPage />
              </AdminRoute>
            </BusinessGate>
          </ProtectedRoute>
        }
      />
      {/* Print-ready QR code poster */}
      <Route
        path="/review-poster"
        element={
          <ProtectedRoute>
            <BusinessGate>
              <ReviewPosterPage />
            </BusinessGate>
          </ProtectedRoute>
        }
      />
      <Route
        path="/*"
        element={
          <ProtectedRoute>
            <BusinessGate>
              <div className="flex min-h-screen bg-slate-50">
                <LiveChatWatcher />
                <CallManager />
                <AppInstall />
                <Sidebar />
                <div className="flex-1 min-w-0 flex flex-col">
                  <MobileHeader />
                  <main className="flex-1 px-4 sm:px-6 lg:px-8 py-5 pb-24 lg:pb-8 max-w-7xl mx-auto w-full">
                    <RoutedBoundary><AppRoutes /></RoutedBoundary>
                  </main>
                </div>
                <BottomNav />
              </div>
            </BusinessGate>
          </ProtectedRoute>
        }
      />
    </Routes>
    </>
    </Suspense>
  );
}

export default App;
