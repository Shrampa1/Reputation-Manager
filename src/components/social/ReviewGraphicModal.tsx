import { useEffect, useState } from 'react';
import { Download, Loader2, Send, Sparkles } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { GRAPHIC_TEMPLATES, graphicFileName, renderReviewGraphic, type GraphicTemplate } from '@/lib/reviewGraphic';
import { aiCaptions, displayName, readyCaptions, type NameStyle } from '@/lib/reviewCaptions';
import type { Review } from '@/types';

/** Turns a review into a downloadable image, or attaches it to a new post. */
export function ReviewGraphicModal({
  review,
  businessName,
  logoUrl,
  onClose,
  onUseInPost,
}: {
  review: Review | null;
  businessName: string;
  logoUrl?: string | null;
  onClose: () => void;
  onUseInPost: (image: File, caption: string) => void;
}) {
  const [template, setTemplate] = useState<GraphicTemplate>('ocean');
  const [blob, setBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nameStyle, setNameStyle] = useState<NameStyle>('short');
  const [ai, setAi] = useState<string[]>([]);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [caption, setCaption] = useState('');

  // A new review starts fresh: default style, short name, the first ready-made caption
  useEffect(() => {
    if (!review) return;
    setTemplate('ocean');
    setNameStyle('short');
    setAi([]);
    setAiError(null);
    setCaption(readyCaptions(review, businessName, 'short')[0]);
  }, [review?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Re-render the real image whenever the review or template changes
  useEffect(() => {
    if (!review) return;
    let cancelled = false;
    let url: string | null = null;
    setBlob(null);
    setError(null);
    renderReviewGraphic({
      content: review.content,
      authorName: displayName(review.author_name, nameStyle),
      rating: review.rating,
      businessName,
      template,
      logoUrl,
    })
      .then((b) => {
        if (cancelled) return;
        url = URL.createObjectURL(b);
        setBlob(b);
        setPreviewUrl(url);
      })
      .catch((err) => !cancelled && setError(err instanceof Error ? err.message : 'Couldn’t create the image.'));
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [review, businessName, template, nameStyle, logoUrl]);

  const download = () => {
    if (!blob || !review) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = graphicFileName(displayName(review.author_name, nameStyle));
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const useInPost = () => {
    if (!blob || !review) return;
    const file = new File([blob], graphicFileName(displayName(review.author_name, nameStyle)), { type: 'image/jpeg' });
    onUseInPost(file, caption.trim());
  };

  const writeWithAi = async () => {
    if (!review) return;
    setAiBusy(true);
    setAiError(null);
    try {
      const list = await aiCaptions(review.id);
      setAi(list);
      if (list[0]) setCaption(list[0]);
    } catch (e) {
      setAiError(e instanceof Error ? e.message : 'The AI writer isn’t available right now.');
    } finally {
      setAiBusy(false);
    }
  };
  const options = review ? [...ai.map((text) => ({ text, ai: true })), ...readyCaptions(review, businessName, nameStyle).map((text) => ({ text, ai: false }))] : [];

  return (
    <Modal isOpen={Boolean(review)} onClose={onClose} title="Review-to-Graphic" subtitle="A 1080×1080 image ready for Instagram, Facebook and Google" maxWidth="md">
      {review && (
        <div className="space-y-4">
          <div className="relative aspect-square max-w-sm mx-auto rounded-2xl overflow-hidden shadow-xl bg-slate-100">
            {previewUrl && <img src={previewUrl} alt={`Graphic of ${review.author_name}'s review`} className={`w-full h-full object-cover transition-opacity ${blob ? '' : 'opacity-50'}`} />}
            {!blob && !error && (
              <div className="absolute inset-0 flex items-center justify-center">
                <Loader2 className="w-6 h-6 text-white animate-spin drop-shadow" />
              </div>
            )}
          </div>
          {error && <p className="text-sm text-rose-600 text-center" role="alert">{error}</p>}

          <div>
            <p className="text-sm font-semibold text-slate-900 mb-2">Template Style</p>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Template style">
              {GRAPHIC_TEMPLATES.map((tmpl) => (
                <button
                  key={tmpl.key}
                  type="button"
                  role="radio"
                  aria-checked={template === tmpl.key}
                  onClick={() => setTemplate(tmpl.key)}
                  className={`p-2 rounded-xl border-2 transition-all ${
                    template === tmpl.key ? 'border-sky-400 bg-sky-50' : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className={`w-full aspect-square rounded-lg bg-gradient-to-br ${tmpl.preview} mb-1`} />
                  <p className="text-xs font-medium text-slate-700">{tmpl.name}</p>
                </button>
              ))}
            </div>
          </div>

          {displayName(review.author_name, 'short') !== displayName(review.author_name, 'full') && <div>
            <p className="text-sm font-semibold text-slate-900 mb-2">Customer’s name</p>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Customer’s name">
              {(['short', 'full'] as NameStyle[]).map((s) => (
                <button key={s} type="button" role="radio" aria-checked={nameStyle === s} onClick={() => setNameStyle(s)}
                  className={`px-3 py-2 rounded-xl border-2 text-sm text-left transition-all ${nameStyle === s ? 'border-sky-400 bg-sky-50' : 'border-slate-200 hover:border-slate-300'}`}>
                  <span className="block font-medium text-slate-800">{displayName(review.author_name, s)}</span>
                  <span className="block text-xs text-slate-500">{s === 'short' ? 'First name and initial' : 'Full name, as in the review'}</span>
                </button>
              ))}
            </div>
          </div>}

          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <p className="text-sm font-semibold text-slate-900 flex-1">Caption</p>
              <button type="button" onClick={writeWithAi} disabled={aiBusy || !review.content.trim()} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-50 text-violet-700 text-xs font-medium hover:bg-violet-100 disabled:opacity-50">
                {aiBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />} {ai.length ? 'Write new ones' : 'Write with AI'}
              </button>
            </div>
            {aiError && <p className="text-xs text-amber-700" role="status">{aiError}</p>}
            <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1" role="listbox" aria-label="Caption ideas">
              {options.map((o, i) => (
                <button key={`${o.ai ? 'ai' : 'r'}-${i}`} type="button" role="option" aria-selected={caption === o.text} onClick={() => setCaption(o.text)}
                  className={`shrink-0 w-48 text-left p-2.5 rounded-xl border-2 text-xs text-slate-600 leading-snug transition-all ${caption === o.text ? 'border-sky-400 bg-sky-50' : 'border-slate-200 hover:border-slate-300'}`}>
                  {o.ai && <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-violet-700 mb-1"><Sparkles className="w-3 h-3" /> AI</span>}
                  <span className="line-clamp-4 whitespace-pre-line">{o.text}</span>
                </button>
              ))}
            </div>
            <textarea className="input-field text-sm" rows={3} maxLength={2000} value={caption} onChange={(e) => setCaption(e.target.value)} aria-label="Caption (you can edit it)" />
          </div>

          <div className="flex items-center gap-2">
            <button onClick={useInPost} disabled={!blob} className="btn-primary flex-1">
              <Send className="w-4 h-4" />
              Use in a Post
            </button>
            <button onClick={download} disabled={!blob} className="btn-secondary">
              <Download className="w-4 h-4" />
              Download
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
