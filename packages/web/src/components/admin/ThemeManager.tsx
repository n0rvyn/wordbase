import { useEffect, useRef, useState } from 'preact/hooks';
import { adminFetch } from '../../lib/admin-api';
import './theme-manager.css';

type Action = 'preview' | 'activate';
type Job = {
  id: string;
  action: Action;
  theme: string;
  status: 'requested' | 'building' | 'success' | 'failed';
  error?: string;
};
type Theme = { id: string; name: string; version: string; description: string };
type State = { active: string | null; previous: string | null; themes: Theme[]; job: Job | null };
type Page = { html: string; styles: Record<string, string> };
const endpoint = '/api/settings/themes';

// A visual preview is inert. Do not execute site scripts or expose an admin key to it.
function Preview({ job, close }: { job: Job; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [path, go] = useState('/');
  const [src, setSrc] = useState('');
  const [error, fail] = useState('');
  const [dark, setDark] = useState(false);
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  useEffect(() => {
    const abort = new AbortController();
    fail('');
    setSrc('');
    adminFetch<Page>(endpoint + '/preview?' + new URLSearchParams({ id: job.id, path }), { signal: abort.signal })
      .then(({ html, styles }) => {
        if (abort.signal.aborted) return;
        const doc = new DOMParser().parseFromString(html, 'text/html');
        doc
          .querySelectorAll('script,iframe,object,embed,base,meta[http-equiv],link[rel=preload]')
          .forEach((el) => el.remove());
        doc.querySelectorAll('link[rel=stylesheet]').forEach((el) => {
          const css = styles[el.getAttribute('href') || ''];
          if (!css) return;
          const style = doc.createElement('style');
          style.textContent = css;
          el.replaceWith(style);
        });
        doc.documentElement.dataset.theme = dark ? 'dark' : 'light';
        doc.querySelectorAll('a').forEach((a) => {
          const href = a.getAttribute('href') || '';
          if (href.startsWith('#')) return;
          a.removeAttribute('target');
          a.removeAttribute('href');
          if (/^\/(?!\/|api\/|admin|uploads\/)/.test(href) && !/\.(xml|png|pdf|json)$/.test(href)) {
            a.dataset.preview = href;
            a.href = '#';
          }
        });
        setSrc('<!doctype html>' + doc.documentElement.outerHTML);
      })
      .catch((e) => {
        if (!abort.signal.aborted) fail(e.message);
      });
    return () => abort.abort();
  }, [path, dark]);
  return (
    <dialog ref={dialog} onClose={close} class="design-preview">
      <div class="design-bar">
        <strong>Private preview</strong>
        <span>
          {job.theme} · {path}
        </span>
        <button onClick={() => go('/')}>Home</button>
        <button aria-pressed={phone} onClick={() => setPhone(!phone)}>
          {phone ? 'Desktop' : 'Phone'}
        </button>
        <button onClick={() => setDark(!dark)}>{dark ? 'Light' : 'Dark'}</button>
        <button onClick={close}>Close</button>
      </div>
      <p>Browse page links. Scripts, forms and external links are disabled in preview.</p>
      {error ? (
        <p role="alert">{error}</p>
      ) : src ? (
        <iframe
          sandbox="allow-same-origin"
          title="Private site preview"
          style={{ width: phone ? '390px' : '100%' }}
          srcDoc={src}
          onLoad={(e) => {
            const doc = e.currentTarget.contentDocument;
            doc?.addEventListener('click', (event) => {
              const a = (event.target as Element)?.closest('a[data-preview]');
              if (!a) return;
              event.preventDefault();
              const url = new URL(a.getAttribute('data-preview')!, location.origin);
              if (url.origin === location.origin) go(decodeURIComponent(url.pathname));
            });
          }}
        />
      ) : (
        <p>Loading page…</p>
      )}
    </dialog>
  );
}

export default function ThemeManager({ covers }: { covers: Record<string, string> }) {
  const [state, set] = useState<State>();
  const [busy, lock] = useState(false);
  const [error, fail] = useState('');
  const [preview, open] = useState<Job | null>(null);
  const wanted = useRef('');
  const [tick, refresh] = useState(0);
  useEffect(() => {
    let disposed = false;
    let timer: number;
    async function load() {
      try {
        const data = await adminFetch<State>(endpoint, { cache: 'no-store' });
        if (disposed) return;
        set(data);
        fail('');
        const job = data.job;
        if (job && ['requested', 'building'].includes(job.status)) timer = window.setTimeout(load, 1800);
        else if (job && wanted.current === job.id) {
          wanted.current = '';
          if (job.status === 'success' && job.action === 'preview') open(job);
        }
      } catch (e: any) {
        if (!disposed) fail(e.message);
      }
    }
    load();
    return () => {
      disposed = true;
      window.clearTimeout(timer);
    };
  }, [tick]);
  async function request(action: Action, t: Theme) {
    lock(true);
    fail('');
    try {
      const job = await adminFetch<Job>(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ theme: t.id, action }),
      });
      wanted.current = job.id;
      set((s) => s && { ...s, job: { ...job, status: 'requested' } });
      refresh((n) => n + 1);
    } catch (e: any) {
      fail(e.message);
    } finally {
      lock(false);
    }
  }
  const job = state?.job;
  const working = busy || job?.status === 'building' || job?.status === 'requested';
  const name = state?.themes.find((t) => t.id === job?.theme)?.name;
  return (
    <section class="design-manager">
      <h2>Appearance · Themes</h2>
      <p>
        Preview with published content. Activation changes the public site after validation. Visitors keep their
        language and appearance preferences.
      </p>
      {error && (
        <p role="alert">
          {error} <button onClick={() => refresh((n) => n + 1)}>Refresh</button>
        </p>
      )}
      {!state && !error && <p>Loading themes…</p>}
      {job && (
        <p role="status">
          {job.status === 'failed' ? (
            'Build failed. ' + job.error
          ) : working ? (
            (job.action === 'preview' ? 'Preparing private preview' : 'Publishing') +
            ' · ' +
            name +
            ' · ' +
            job.status
          ) : job.action === 'preview' ? (
            <button onClick={() => open(job)}>Open last preview · {name}</button>
          ) : state?.active === job.theme ? (
            name + ' is live.'
          ) : (
            'Check the active build.'
          )}
        </p>
      )}
      <div class="design-cards">
        {state?.themes.map((t) => (
          <article key={t.id}>
            {covers[t.id] && <img src={covers[t.id]} alt="" />}
            <div>
              <h3>
                {t.name} <small>v{t.version}</small>
                {state.active === t.id && <strong>Active</strong>}
              </h3>
              <p>{t.description}</p>
              <button disabled={working} onClick={() => request('preview', t)}>
                Preview
              </button>
              {state.active !== t.id && (
                <button class="publish" disabled={working} onClick={() => request('activate', t)}>
                  {state.previous === t.id ? 'Switch back' : 'Activate'}
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
      {preview && <Preview job={preview} close={() => open(null)} />}
    </section>
  );
}
