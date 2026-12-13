'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

const standalone = () => window.matchMedia('(display-mode: standalone)').matches;
const subscribe = (cb: () => void) => {
  const mq = window.matchMedia('(display-mode: standalone)');
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
};

/** "Install as an app" (FR-31): uses the browser's own install prompt where there is one. */
export default function InstallApp() {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [installed, setInstalled] = useState(false);
  const isApp = useSyncExternalStore(subscribe, standalone, () => false);

  useEffect(() => {
    const onPrompt = (e: Event) => { e.preventDefault(); setPrompt(e as InstallPrompt); };
    const onInstalled = () => { setInstalled(true); setPrompt(null); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  return (
    <section className="side-card install-card" aria-labelledby="install-heading">
      <h2 id="install-heading">Install as an app</h2>
      {isApp || installed ? (
        <p role="status">OpenArchive is installed. Open it from your home screen or app list.</p>
      ) : (
        <>
          <p>Add OpenArchive to your home screen or desktop. It opens in its own window, starts faster, and shows a friendly page when you are offline.</p>
          {prompt ? (
            <button type="button" className="btn btn-block" onClick={async () => {
              await prompt.prompt();
              const { outcome } = await prompt.userChoice;
              if (outcome === 'accepted') setInstalled(true);
              setPrompt(null);
            }}>Install OpenArchive</button>
          ) : (
            <ul className="install-steps">
              <li><strong>Chrome or Edge:</strong> use the install icon at the right of the address bar.</li>
              <li><strong>iPhone or iPad:</strong> tap Share, then Add to Home Screen.</li>
              <li><strong>Android:</strong> open the browser menu, then Install app.</li>
            </ul>
          )}
        </>
      )}
    </section>
  );
}
