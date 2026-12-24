/*
 * Reputation Engine reviews widget (v2).
 *
 * Paste on any website (Reviews → Website widgets gives you the exact snippet):
 *   <div class="reputation-engine-reviews" data-key="WIDGET_KEY"></div>
 *   <script src="https://YOUR_APP/widget.js" data-api="https://YOUR_PROJECT.supabase.co/functions/v1/reviews-widget" async></script>
 *
 * Layouts: carousel, grid, list, badge, floating (corner badge that opens the reviews) and wall
 * (written reviews mixed with video testimonials). Snippets made before v2 keep working.
 * Renders inside a shadow root so the host site's CSS can't break it (and it can't break theirs).
 */
(function () {
  'use strict';
  var script = document.currentScript;
  var api = script && script.getAttribute('data-api');
  var appOrigin = script ? new URL(script.src, location.href).origin : '';

  var STAR = 'M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z';
  var uid = 0;

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function stars(rating, size) {
    var wrap = el('span', 'stars');
    wrap.setAttribute('role', 'img');
    wrap.setAttribute('aria-label', rating + ' out of 5 stars');
    for (var i = 1; i <= 5; i++) {
      var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('width', size);
      svg.setAttribute('height', size);
      svg.setAttribute('aria-hidden', 'true');
      var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', STAR);
      // Half stars for averages like 4.6
      var fill = rating >= i ? 1 : rating > i - 1 ? rating - (i - 1) : 0;
      if (fill > 0 && fill < 1) {
        var id = 'reg' + uid++;
        var defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
        var grad = document.createElementNS('http://www.w3.org/2000/svg', 'linearGradient');
        grad.setAttribute('id', id);
        [['0', 'var(--star)'], [String(fill), 'var(--star)'], [String(fill), 'var(--star-off)'], ['1', 'var(--star-off)']].forEach(function (s) {
          var stop = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
          stop.setAttribute('offset', s[0]);
          stop.setAttribute('style', 'stop-color:' + s[1]);
          grad.appendChild(stop);
        });
        defs.appendChild(grad);
        svg.appendChild(defs);
        path.setAttribute('style', 'fill:url(#' + id + ')');
      } else {
        path.setAttribute('style', fill ? 'fill:var(--star)' : 'fill:var(--star-off)');
      }
      svg.appendChild(path);
      wrap.appendChild(svg);
    }
    return wrap;
  }

  var PLATFORM = { google: 'Google', facebook: 'Facebook', trustpilot: 'Trustpilot', yelp: 'Yelp', tripadvisor: 'Tripadvisor' };

  function timeAgo(iso) {
    var days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
    if (days < 1) return 'Today';
    if (days < 2) return 'Yesterday';
    if (days < 30) return days + ' days ago';
    var months = Math.floor(days / 30);
    if (months < 12) return months === 1 ? 'A month ago' : months + ' months ago';
    var years = Math.floor(months / 12);
    return years === 1 ? 'A year ago' : years + ' years ago';
  }

  var LIGHT = '--bg:#ffffff;--card:#ffffff;--border:#e2e8f0;--text:#0f172a;--muted:#64748b;--star-off:#e2e8f0;--shadow:0 10px 30px rgba(15,23,42,.15);';
  var DARK = '--bg:#0f172a;--card:#1e293b;--border:#334155;--text:#f1f5f9;--muted:#94a3b8;--star-off:#475569;--shadow:0 10px 30px rgba(0,0,0,.5);';

  function css(theme, accent) {
    return [
      ':host{all:initial;display:block}',
      '*{box-sizing:border-box}',
      '.root{' + (theme === 'dark' ? DARK : LIGHT) + '--accent:' + accent + ';--star:#f59e0b}',
      // "auto" follows the visitor's light/dark setting
      theme === 'auto' ? '@media (prefers-color-scheme:dark){.root{' + DARK + '}}' : '',
      '.root{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:var(--text);font-size:14px;line-height:1.5}',
      '.stars{display:inline-flex;gap:2px;vertical-align:middle}',
      '.title{font-size:20px;font-weight:700;margin:0 0 10px}',
      '.summary{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px}',
      '.score{display:flex;align-items:center;gap:10px}',
      '.big{font-size:28px;font-weight:700;line-height:1}',
      '.muted{color:var(--muted);font-size:13px}',
      '.btn{display:inline-flex;align-items:center;gap:6px;background:var(--accent);color:#fff;text-decoration:none;font-weight:600;font-size:13px;padding:8px 14px;border-radius:10px;border:0;cursor:pointer;font-family:inherit}',
      '.btn:hover{filter:brightness(.95)}',
      '.track{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;padding:2px}',
      '.track::-webkit-scrollbar{display:none}',
      '.track .card{flex:0 0 min(300px,85%);scroll-snap-align:start}',
      '.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:12px}',
      '.list{display:flex;flex-direction:column;gap:10px}',
      '.wall{columns:3 240px;column-gap:12px}',
      '.wall .card{break-inside:avoid;margin-bottom:12px}',
      '.card{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:16px;display:flex;flex-direction:column;gap:8px}',
      '.head{display:flex;align-items:center;gap:10px}',
      '.avatar{width:36px;height:36px;border-radius:50%;background:var(--accent);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:14px;flex-shrink:0;overflow:hidden}',
      '.avatar img{width:100%;height:100%;object-fit:cover}',
      '.name{font-weight:600;font-size:14px}',
      '.text{margin:0;color:var(--text);font-size:14px;white-space:pre-line}',
      '.clamp{display:-webkit-box;-webkit-line-clamp:5;-webkit-box-orient:vertical;overflow:hidden}',
      '.more{background:none;border:0;padding:0;color:var(--accent);font:inherit;font-size:13px;font-weight:600;cursor:pointer;align-self:flex-start}',
      '.video{padding:0;overflow:hidden}',
      '.video video,.video .poster{display:block;width:100%;aspect-ratio:3/4;max-height:320px;background:#000;object-fit:cover}',
      '.video .poster{display:flex;align-items:center;justify-content:center;color:#fff;font-size:34px}',
      '.video .body{padding:12px 14px;display:flex;flex-direction:column;gap:4px}',
      '.nav{display:flex;gap:6px;align-items:center}',
      '.arrow{width:32px;height:32px;border-radius:50%;border:1px solid var(--border);background:var(--card);color:var(--text);cursor:pointer;font-size:16px;line-height:1}',
      '.badge{display:inline-flex;align-items:center;gap:10px;background:var(--card);border:1px solid var(--border);border-radius:999px;padding:8px 16px;text-decoration:none;color:var(--text);font-family:inherit;font-size:14px;cursor:pointer}',
      '.float{position:fixed;bottom:16px;z-index:2147483000;box-shadow:var(--shadow)}',
      '.float.left{left:16px}.float.right{right:16px}',
      '.panel{position:fixed;bottom:72px;z-index:2147483001;width:min(380px,calc(100vw - 32px));max-height:min(560px,calc(100vh - 100px));overflow:auto;background:var(--bg);border:1px solid var(--border);border-radius:16px;box-shadow:var(--shadow);padding:16px}',
      '.panel.left{left:16px}.panel.right{right:16px}',
      '.panel[hidden]{display:none}',
      '.close{position:sticky;top:0;float:right;width:30px;height:30px;border-radius:50%;border:1px solid var(--border);background:var(--card);color:var(--text);cursor:pointer;font-size:16px;line-height:1}',
      '.brand{margin-top:10px;text-align:right;font-size:11px}',
      '.brand a{color:var(--muted);text-decoration:none}',
      '.brand a:hover{text-decoration:underline}',
    ].join('\n');
  }

  function avatarFor(name, url) {
    var avatar = el('div', 'avatar');
    var initial = (name || '?').charAt(0).toUpperCase();
    if (url && /^https:\/\//.test(url)) {
      var img = el('img');
      img.src = url;
      img.alt = '';
      img.loading = 'lazy';
      img.referrerPolicy = 'no-referrer';
      img.onerror = function () { avatar.textContent = initial; };
      avatar.appendChild(img);
    } else {
      avatar.textContent = initial;
    }
    return avatar;
  }

  function textBlock(card, content) {
    var p = el('p', 'text', content);
    card.appendChild(p);
    // long reviews: a few lines, then "Read more"
    if (content.length > 220) {
      p.className = 'text clamp';
      var more = el('button', 'more', 'Read more');
      more.type = 'button';
      more.setAttribute('aria-expanded', 'false');
      more.onclick = function () {
        var open = p.className === 'text';
        p.className = open ? 'text clamp' : 'text';
        more.textContent = open ? 'Read more' : 'Show less';
        more.setAttribute('aria-expanded', String(!open));
      };
      card.appendChild(more);
    }
  }

  function reviewCard(r) {
    var card = el('div', 'card');
    var head = el('div', 'head');
    head.appendChild(avatarFor(r.author, r.avatar));
    var who = el('div');
    who.appendChild(el('div', 'name', r.author));
    who.appendChild(el('div', 'muted', timeAgo(r.date) + (PLATFORM[r.platform] ? ' · ' + PLATFORM[r.platform] : '')));
    head.appendChild(who);
    card.appendChild(head);
    card.appendChild(stars(r.rating, 16));
    if (r.content) textBlock(card, r.content);
    return card;
  }

  function videoCard(v) {
    var card = el('div', 'card video');
    if (v.url && /^https:\/\//.test(v.url)) {
      var video = el('video');
      video.src = v.url;
      video.controls = true;
      video.preload = 'metadata';
      video.setAttribute('playsinline', '');
      video.setAttribute('aria-label', 'Video from ' + v.name);
      card.appendChild(video);
    } else {
      // the editor's preview has no video links: show where the video goes
      var poster = el('div', 'poster', '▶');
      poster.setAttribute('role', 'img');
      poster.setAttribute('aria-label', 'Video from ' + v.name);
      card.appendChild(poster);
    }
    var body = el('div', 'body');
    body.appendChild(el('div', 'name', v.name + (v.title ? ' · ' + v.title : '')));
    if (v.rating) body.appendChild(stars(v.rating, 14));
    if (v.text) body.appendChild(el('p', 'text', v.text));
    card.appendChild(body);
    return card;
  }

  function reviewLabel(n) { return n + (n === 1 ? ' review' : ' reviews'); }

  function badgeContent(target, data, hasRating) {
    if (hasRating) {
      target.appendChild(el('strong', null, Number(data.rating).toFixed(1)));
      target.appendChild(stars(Number(data.rating), 16));
      target.appendChild(el('span', 'muted', reviewLabel(data.total)));
    } else {
      target.appendChild(el('span', null, 'Review ' + data.businessName));
    }
  }

  function summaryRow(data, s, link, hasRating, track) {
    var summary = el('div', 'summary');
    var score = el('div', 'score');
    if (s.showSummary !== false && hasRating) {
      score.appendChild(el('span', 'big', Number(data.rating).toFixed(1)));
      var detail = el('div');
      detail.appendChild(stars(Number(data.rating), 18));
      detail.appendChild(el('div', 'muted', 'Based on ' + reviewLabel(data.total)));
      score.appendChild(detail);
    }
    summary.appendChild(score);
    var right = el('div', 'nav');
    if (track && s.layout === 'carousel' && track.children.length > 1) {
      var prev = el('button', 'arrow', '‹');
      var next = el('button', 'arrow', '›');
      prev.type = next.type = 'button';
      prev.setAttribute('aria-label', 'Previous reviews');
      next.setAttribute('aria-label', 'Next reviews');
      prev.onclick = function () { track.scrollBy({ left: -track.clientWidth * 0.8, behavior: 'smooth' }); };
      next.onclick = function () { track.scrollBy({ left: track.clientWidth * 0.8, behavior: 'smooth' }); };
      right.appendChild(prev);
      right.appendChild(next);
    }
    if (link) {
      var cta = el('a', 'btn', 'Write a review');
      cta.href = link;
      cta.target = '_blank';
      cta.rel = 'noopener';
      right.appendChild(cta);
    }
    summary.appendChild(right);
    return summary;
  }

  function cards(data, layout) {
    var reviews = data.reviews || [];
    var videos = layout === 'wall' ? data.videos || [] : [];
    var out = [];
    // a video before every two written reviews, any left over at the end
    var vi = 0;
    reviews.forEach(function (r, i) {
      if (vi < videos.length && i % 2 === 0) out.push(videoCard(videos[vi++]));
      out.push(reviewCard(r));
    });
    while (vi < videos.length) out.push(videoCard(videos[vi++]));
    return out;
  }

  function render(host, data) {
    var s = data.settings || {};
    var layout = s.layout || 'carousel';
    var shadow = host.shadowRoot || host.attachShadow({ mode: 'open' });
    shadow.innerHTML = '';
    var style = el('style');
    style.textContent = css(s.theme, /^#[0-9a-fA-F]{6}$/.test(s.accent || '') ? s.accent : '#0ea5e9');
    shadow.appendChild(style);
    var root = el('div', 'root');
    shadow.appendChild(root);

    var link = data.reviewLink && /^https:\/\//.test(data.reviewLink) ? data.reviewLink : null;
    var hasRating = data.total > 0 && data.rating != null;
    var brandTarget = root;

    if (layout === 'badge') {
      var badge = el(link ? 'a' : 'div', 'badge');
      if (link) { badge.href = link; badge.target = '_blank'; badge.rel = 'noopener'; }
      badgeContent(badge, data, hasRating);
      root.appendChild(badge);
    } else if (layout === 'floating') {
      var side = s.position === 'bottom-right' ? ' right' : ' left';
      var pill = el('button', 'badge float' + side);
      pill.type = 'button';
      pill.setAttribute('aria-expanded', 'false');
      badgeContent(pill, data, hasRating);
      var panel = el('div', 'panel' + side);
      panel.hidden = true;
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-label', 'Reviews of ' + data.businessName);
      var close = el('button', 'close', '×');
      close.type = 'button';
      close.setAttribute('aria-label', 'Close reviews');
      panel.appendChild(close);
      if (s.title) panel.appendChild(el('p', 'title', s.title));
      panel.appendChild(summaryRow(data, { showSummary: true, layout: 'list' }, link, hasRating, null));
      var plist = el('div', 'list');
      cards(data, 'list').forEach(function (c) { plist.appendChild(c); });
      panel.appendChild(plist);
      var toggle = function (open) {
        panel.hidden = !open;
        pill.setAttribute('aria-expanded', String(open));
        if (open) close.focus(); else pill.focus();
      };
      pill.onclick = function () { toggle(panel.hidden); };
      close.onclick = function () { toggle(false); };
      panel.addEventListener('keydown', function (e) { if (e.key === 'Escape') toggle(false); });
      root.appendChild(pill);
      root.appendChild(panel);
      // the floating badge has no room under it: the credit goes in its panel
      brandTarget = panel;
    } else {
      if (s.title) root.appendChild(el('p', 'title', s.title));
      var track = el('div', layout === 'grid' ? 'grid' : layout === 'list' ? 'list' : layout === 'wall' ? 'wall' : 'track');
      cards(data, layout).forEach(function (c) { track.appendChild(c); });
      if (s.showSummary !== false || layout === 'carousel' || link) root.appendChild(summaryRow(data, s, link, hasRating, track));
      root.appendChild(track);
    }

    if (data.showBranding) {
      var brand = el('div', 'brand');
      var a = el('a', null, 'Reviews by Reputation Engine');
      a.href = appOrigin || 'https://reputation.engine';
      a.target = '_blank';
      a.rel = 'noopener';
      brand.appendChild(a);
      brandTarget.appendChild(brand);
    }
  }

  function load(host) {
    if (host.getAttribute('data-loaded')) return;
    host.setAttribute('data-loaded', '1');
    var key = host.getAttribute('data-key');
    if (!key || !api) return;
    fetch(api + (api.indexOf('?') >= 0 ? '&' : '?') + 'key=' + encodeURIComponent(key))
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (data) { if (data) render(host, data); })
      .catch(function (err) { console.warn('[reviews widget]', err); });
  }

  function init() {
    var hosts = document.querySelectorAll('.reputation-engine-reviews[data-key]');
    for (var i = 0; i < hosts.length; i++) load(hosts[i]);
  }

  // Pages that add widgets after load (single-page apps, online stores) call
  // window.ReputationEngineReviews.refresh() to render new ones. render(host, data) draws a widget
  // from data you already have (the app's live preview uses it).
  window.ReputationEngineReviews = { refresh: init, render: render };

  if (!api) {
    if (!(script && script.hasAttribute('data-preview'))) console.warn('[reviews widget] missing data-api on the <script> tag');
    return;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
