/**
 * The guided usability test (issue #10): the six tasks of docs/USABILITY.md, shown to each
 * participant one at a time in a bar that follows them around the site.
 */
export const STUDY_COOKIE = 'oa_study';
export const STUDY_TASK_COUNT = 6;

/** The web page participants archive in task 3 and find again in task 4. */
export const STUDY_ARCHIVE_URL = 'https://example.org/';
export const STUDY_COLLECTION = 'Essay sources';
/** From this task on the bar shows the test account: archiving a page (task 3) needs a log-in. */
export const STUDY_ACCOUNT_FROM_TASK = 3;

export type StudyContext = { appUrl: string; username: string | null; password: string | null };

export type StudyTaskDef = {
  title: string;
  /** Read by the participant. Never uses the names of buttons, so the test shows whether people find them. */
  text: (ctx: StudyContext) => string;
  /** Extra material shown with the task, such as a list to copy. */
  material?: (ctx: StudyContext) => string;
  /** What the participant enters when they finish: a pasted reference or an answer to pick. */
  input?: 'paste' | 'broken-link';
};

const site = (appUrl: string) => appUrl.replace(/\/+$/, '');

export const STUDY_TASKS: StudyTaskDef[] = [
  {
    title: 'Download a public-domain book',
    text: () => 'Find a book that is in the public domain and download it to this device.',
  },
  {
    title: 'Cite in APA',
    text: () => 'You want to use that book in an essay. Copy a reference for it in APA style and paste it into the box below.',
    input: 'paste',
  },
  {
    title: 'Archive a page and open it',
    text: () => `Save a copy of this web page, so it can still be read later even if it changes: ${STUDY_ARCHIVE_URL} Then open the saved copy. If the site asks you to log in, use the test account below.`,
  },
  {
    title: 'Find a broken link',
    text: () => 'Here is the reading list for a seminar. Find out which of its links is broken, and whether the site has a saved copy of any of them. Copy the list from here if you need it.',
    material: ({ appUrl }) =>
      [
        'Reading list for the history seminar',
        `1. About the archive: ${site(appUrl)}/about`,
        `2. Old course page: ${site(appUrl)}/pages/seminar-2019`,
        `3. Example Domain: ${STUDY_ARCHIVE_URL}`,
      ].join('\n'),
    input: 'broken-link',
  },
  {
    title: 'Larger text and dark mode',
    text: () => 'The text is a bit small for you, and you prefer a dark screen. Make the website easier to read.',
  },
  {
    title: 'Log in and make a list',
    text: ({ username, password }) =>
      `Save any item into a new list called "${STUDY_COLLECTION}". Log in with the test account below first if you are not logged in yet. Account: ${username ?? '(missing)'}, password: ${password ?? '(missing)'}`,
  },
];

/** The broken link in task 4's reading list. */
export const STUDY_BROKEN_LINK = '2';

/**
 * Does the pasted text look like an APA reference from this site? It must name the site's
 * publisher, have a year (or n.d.) in brackets, and link to an item.
 */
export function looksLikeApa(text: string, appUrl: string): boolean {
  const t = text.trim();
  return /\((\d{4}|n\.d\.)\)/.test(t) && t.includes('OpenArchive') && t.includes(`${site(appUrl)}/items/`);
}

/** A rough device label from the user agent, for the results table. No other detail is kept. */
export function deviceLabel(ua: string | null | undefined): string {
  const s = ua ?? '';
  const kind = /iPad|Tablet/i.test(s) ? 'Tablet' : /Mobi|Android|iPhone/i.test(s) ? 'Phone' : 'Computer';
  const browser = /Edg\//.test(s) ? 'Edge' : /Firefox\//.test(s) ? 'Firefox' : /Chrome\//.test(s) ? 'Chrome' : /Safari\//.test(s) ? 'Safari' : 'other browser';
  return `${kind}, ${browser}`;
}

/** m:ss for the results table. */
export function formatSeconds(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
