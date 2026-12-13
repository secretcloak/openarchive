# Usability test

The proposal's usability goal is an average **System Usability Scale (SUS) score of at least 70**. This document is the kit for that test: the plan, the script, the six tasks, the SUS form and how to score it. The results sections at the end are filled in after the sessions.

**Status: ready to run. No sessions have been held yet, so there are no results below.**

## 1. Plan

| | |
| --- | --- |
| Participants | 5 people who have not used OpenArchive before (classmates, friends or family are fine). Try to include at least one person who rarely uses library or archive sites. |
| Length | About 30 minutes each: 5 minutes welcome, 20 minutes of tasks, 5 minutes for the SUS form and questions. |
| Where | In person or on a video call with screen sharing. Use a laptop with Chrome, Edge or Firefox at normal zoom. |
| Site | The deployed site, or a local copy started with `npm run build && node scripts/start-standalone.mjs` and filled with `npm run db:seed`. |
| Roles | One **facilitator** reads the script and the tasks. One **note-taker** fills in the observation sheet. With only one person, record the screen (with permission) and take notes afterwards. |
| What we measure | For each task: finished or not, time taken, number of wrong turns, and what the person said. After all tasks: the SUS score. |

### Before each session

1. Reset the test account or prepare a new email address for task 6.
2. Have this ready on the desk or in the chat: a text document to paste a citation into (task 2) and the reading list for task 4 (below).
3. Open the home page in a fresh browser window (private mode, so no earlier preferences or log-in).
4. Start the timer only when you have finished reading a task aloud.

### Material for task 4

Give the person this text to paste. Before the session, archive the first address yourself so Link Doctor finds a copy. Swap the addresses for ones that work on your test site if needed.

```text
Reading list for the history seminar
1. OpenArchive about page: https://<your-site>/about
2. Old course page (no longer online): https://<your-site>/pages/seminar-2019
3. A page that was archived before it disappeared: <an address you archived and then removed>
```

## 2. Facilitator script

Read this aloud at the start:

> Thank you for helping us. We are testing the website, not you, so there are no wrong answers. If something is confusing, that is exactly what we want to find out.
>
> I will read six short tasks, one at a time. Please think aloud while you work: say what you are looking for and what you expect to happen. I cannot help you during a task, but you can stop a task at any time by saying "I would give up here".
>
> With your permission, we will note what happens on the screen and how long each task takes. We will not write down your name in the results. Is that all right?

After each task, ask: **"How easy or hard was that, from 1 (very hard) to 5 (very easy)?"** and note the answer.

At the end, hand over the SUS form (section 4), then ask: **"What was the most confusing moment? What did you like?"**

## 3. Tasks

Read each task exactly as written. Do not use the words on the buttons (such as "Cite", "Archive now" or "Link Doctor") beyond what the task says.

| # | Task as read aloud | Finished when | Time limit |
| --- | --- | --- | --- |
| 1 | "Find a book that is in the public domain and download it to this computer." | A public-domain text file is downloaded. | 4 min |
| 2 | "You want to use that book in an essay. Copy a reference for it in APA style and paste it into this document." | An APA citation is pasted into the document. | 3 min |
| 3 | "Save a copy of this web page so it can be read later even if it changes: `<address>`. Then open the saved copy." | The archived copy of that address is open. | 4 min |
| 4 | "Here is a reading list with some links. Find out which links are broken, and find a saved copy of the broken one." | The person names the broken links and opens an archived copy. | 4 min |
| 5 | "The text is a bit small for you, and you prefer a dark screen. Make the website easier to read." | Text size is larger and the dark theme is on. | 3 min |
| 6 | "Create an account, then save any item into a new list called 'Essay sources'." | A collection called "Essay sources" contains an item. | 5 min |

### Observation sheet (copy once per participant)

Participant: P_ · Date: ____ · Device and browser: ________

| Task | Finished? (yes / with help / no) | Time (m:ss) | Wrong turns | Ease 1–5 | Notes: where they hesitated, what they said |
| --- | --- | --- | --- | --- | --- |
| 1 Download a public-domain book | | | | | |
| 2 Cite in APA | | | | | |
| 3 Archive a page and open it | | | | | |
| 4 Link Doctor | | | | | |
| 5 Larger text and dark mode | | | | | |
| 6 Account and new collection | | | | | |

## 4. SUS form

Give this form to each person after the tasks. They tick one box per line. Ask them to answer quickly and to tick the middle box if they are unsure. Do not skip lines.

| # | Statement | Strongly disagree 1 | 2 | 3 | 4 | Strongly agree 5 |
| --- | --- | :-: | :-: | :-: | :-: | :-: |
| 1 | I think that I would like to use this website frequently. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 2 | I found the website unnecessarily complex. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 3 | I thought the website was easy to use. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 4 | I think that I would need the support of a technical person to be able to use this website. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 5 | I found the various functions in this website were well integrated. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 6 | I thought there was too much inconsistency in this website. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 7 | I would imagine that most people would learn to use this website very quickly. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 8 | I found the website very cumbersome to use. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 9 | I felt very confident using the website. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 10 | I needed to learn a lot of things before I could get going with this website. | ☐ | ☐ | ☐ | ☐ | ☐ |

These are the standard SUS statements (Brooke, 1996) with "system" replaced by "website", which is the usual wording for web studies.

### Scoring

1. For the **odd** statements (1, 3, 5, 7, 9): score = answer − 1.
2. For the **even** statements (2, 4, 6, 8, 10): score = 5 − answer.
3. Add the ten scores (0 to 40) and multiply by **2.5**. The result is 0 to 100.
4. Average the five people's scores. The goal is **70 or more**.

Worked example: answers 4, 2, 4, 1, 5, 2, 4, 2, 4, 1 give odd scores 3 + 3 + 4 + 3 + 3 = 16 and even scores 3 + 4 + 3 + 3 + 4 = 17, so (16 + 17) × 2.5 = **82.5**.

You do not have to do this by hand. Type each person's answers as a row in [`usability/sus-results.csv`](usability/sus-results.csv) and run:

```sh
npm run sus
```

It prints each score and the average, and says whether the target of 70 is met. The same formula is in `src/lib/sus.ts` and checked by `tests/sus.test.ts`.

A SUS score is not a percentage. As a rough guide from published studies, about 68 is average, above 80 is good, and below 50 means people struggle.

## 5. Results

_To be filled in after the sessions. Do not edit these tables before real sessions have taken place._

### Task results

| Task | P1 | P2 | P3 | P4 | P5 | Finished | Average time |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 Download a public-domain book | | | | | | _ / 5 | |
| 2 Cite in APA | | | | | | _ / 5 | |
| 3 Archive a page and open it | | | | | | _ / 5 | |
| 4 Link Doctor | | | | | | _ / 5 | |
| 5 Larger text and dark mode | | | | | | _ / 5 | |
| 6 Account and new collection | | | | | | _ / 5 | |

Write ✓ (finished alone), ~ (finished with a hint) or ✗ (gave up or ran out of time), and the time.

### SUS scores

| Participant | SUS score |
| --- | --- |
| P1 | |
| P2 | |
| P3 | |
| P4 | |
| P5 | |
| **Average** | |
| **Target of 70 met?** | |

### Top problems seen

| # | Problem | Tasks | How many people | Severity (1 cosmetic – 4 blocks the task) | Suggested fix | Issue |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | | | | | | |
| 2 | | | | | | |
| 3 | | | | | | |
| 4 | | | | | | |
| 5 | | | | | | |

Open a GitHub issue for each problem worth fixing and link it in the last column.

### What went well

_A few lines on what people found easy or liked._

## 6. Ethics and privacy

- Take part only with the person's agreement, and tell them they can stop at any time.
- Do not record names in this document or in the CSV. Use P1 to P5.
- Delete screen recordings once the notes are written up.
- Use a test account for task 6, or delete the account afterwards (**My account → Delete my account**).
