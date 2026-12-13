# OpenArchive user guide

This guide shows you how to use OpenArchive, step by step. You do not need an account to search, read, download, cite or check links. You need a free account to upload, save favourites, make collections and archive web pages.

The screenshots come from a test copy of the site, so the addresses in them start with `127.0.0.1:3000`. On the real site they start with your own domain. The example member in the pictures is called Maria Santos, and the example web site is a made-up community library at `folkvalley.example`.

## Contents

1. [What OpenArchive is](#1-what-openarchive-is)
2. [Searching and filtering the library](#2-searching-and-filtering-the-library)
3. [Reading, playing and downloading items](#3-reading-playing-and-downloading-items)
4. [Citing an item](#4-citing-an-item)
5. [Your account, profile and two-step login](#5-your-account-profile-and-two-step-login)
6. [Uploading an item](#6-uploading-an-item)
7. [Favourites and collections](#7-favourites-and-collections)
8. [Archiving a web page](#8-archiving-a-web-page)
9. [Link Doctor](#9-link-doctor)
10. [Reading preferences and installing the app](#10-reading-preferences-and-installing-the-app)
11. [Reporting a problem](#11-reporting-a-problem)
12. [Administrator guide](#12-administrator-guide)

---

## 1. What OpenArchive is

OpenArchive is a free online library and web archive. It has two parts:

- **The library** holds openly licensed books, texts, audio, video, images and software that members upload. A moderator checks every upload before it goes public.
- **The web archive** keeps dated copies of public web pages, so a link in an essay or a reading list still works after the original page changes or disappears.

![OpenArchive home page with a large search box, links to the five categories and the latest uploads](images/01-home.png)

1. Open the home page.
2. Type what you are looking for in the big search box, or pick a category such as **Texts & Books** or **Audio**.
3. Use the links at the top of every page to move around: **Library**, **Collections**, **Web Archive**, **Aa** (reading preferences), and **Log in** or your name.

## 2. Searching and filtering the library

![Search results for "poem" with filters for category, language, licence and year on the left, and result cards on the right](images/02-search.png)

1. Type a word in the search box at the top of any page and press **Enter** (or select **Search**). OpenArchive looks in titles, creators, descriptions and tags.
2. While you type, up to six matching titles appear under the box. Use the **up and down arrow keys** to choose one and press **Enter** to open it, or click it. Press **Escape** to close the list.

   ![The header search box with "gett" typed and a list of suggested titles below it, the matching letters underlined](images/02-suggestions.png)

3. On the results page, narrow the list with the filters on the left: **Category**, **Language**, **Licence** and **Year** from and to.
4. Change the order with **Sort by**: Best match, Newest, Oldest, Most viewed or Title A–Z.
5. If nothing is found, the page suggests other words to try and a link to browse everything.

## 3. Reading, playing and downloading items

![An item page for "The Gettysburg Address": the text is shown on the left; on the right are the Download button, view and download counts, and the file details with the SHA-256 fingerprint](images/03-item.png)

1. Open an item from the search results or a category page.
2. Read or play it right on the page. Texts and PDFs show in a reader, audio and video have a player, and images are shown full width.
3. For an image, select **Zoom** (or click the picture) to open the full-screen viewer:
   - Use **+** and **−** (buttons or keys), the mouse wheel or a pinch to zoom.
   - Drag the picture, or use the **arrow keys**, to move around.
   - Press **0** to fit the picture again and **Escape** to close.

   ![The full-screen image viewer with a dark toolbar showing zoom out, 125%, zoom in, fit, open original and close buttons](images/03-image-viewer.png)

4. Select **Download** to save the file. The button shows the format and size.
5. To check that your download is the same file we hold, compare its **SHA-256 fingerprint** with the one under **File details**:
   - Windows (PowerShell): `Get-FileHash .\file.txt -Algorithm SHA256`
   - macOS: `shasum -a 256 file.txt`
   - Linux: `sha256sum file.txt`

   If the two long codes match, the file has not been changed.

## 4. Citing an item

![The Cite and share box: the permanent link with a Copy button, six citation styles (APA, MLA, Chicago, IEEE, BibTeX, RIS) with MLA chosen, the MLA citation and a Copy MLA button](images/04-cite.png)

1. On an item page, scroll to **Cite and share**.
2. Copy the **Permanent link** if you only need the address. It never changes.
3. Choose a **Citation style**: APA, MLA, Chicago, IEEE, BibTeX or RIS.
4. Select **Copy** and paste the citation into your document.
5. To use a reference manager:
   - **Zotero, Mendeley or EndNote:** choose **RIS**, download the `.ris` file and open it in your reference manager. The Zotero browser button also reads the item page directly.
   - **LaTeX:** choose **BibTeX** and paste it into your `.bib` file.
6. Archived web pages have a **Cite** button too (see [section 8](#8-archiving-a-web-page)).

## 5. Your account, profile and two-step login

### Create an account

![The "Create your account" form with Username, Email and Password fields and a Create account button](images/05-register.png)

1. Select **Join free** at the top right.
2. Choose a **username** (letters, numbers, dashes and underscores). It is shown on your uploads.
3. Enter your **email** and a **password** of at least 10 characters. A short phrase works well.
4. Select **Create account**, then open the link we email you to confirm your address.
5. Log in with your username or email and your password.

### Edit your profile

![The "Edit your profile" page with a profile picture section and display name and bio fields](images/05-profile.png)

1. Select your name at the top right, then **Edit profile**.
2. Under **Profile picture**, select **Choose a picture**, then **Save picture**. Without a picture, your initials are shown.
3. Under **About you**, add a **Display name** and a short **Bio**, then select **Save profile**.
4. Your public profile at `/u/your-username` lists your public uploads and collections.
5. On **My account** you can also select **Download my data** to get everything we hold about you, or **Delete my account**.

### Turn on two-step login

![The Security page: two-step login is Off, with a Set up two-step login button](images/05-security.png)

Two-step login asks for a 6-digit code from your phone after your password, so a stolen password alone cannot open your account. It is optional for members and required for administrators.

1. Install an authenticator app on your phone, such as Google Authenticator, Microsoft Authenticator or 2FAS.
2. Go to **My account → Security** and select **Set up two-step login**.
3. Scan the QR code with the app. If you cannot scan it, choose "enter a setup key" in the app and type the **Setup key** shown under the code.
4. Type the 6-digit code the app shows and select **Turn on two-step login**.
5. **Save the recovery codes** that appear (copy or download them). Each one lets you log in once if you lose your phone.
6. From now on, after your password you will be asked for the current code from the app.

## 6. Uploading an item

1. Log in and select **Upload** at the top.
2. **Choose a file**: drag it onto the box or select the box to pick one. PDF, EPUB, text, images, audio, video and ZIP files up to 50 MB are accepted. Photos are cleaned of hidden location data.

   ![Upload step 1 with the file "Folk Valley flood memories.txt" chosen and a Next button](images/06-upload-file.png)

3. Select **Next** and **describe it**: title, creator, year, category, language, a description and tags separated by commas.

   ![Upload step 2 with the title, creator, year, category, description and tags filled in](images/06-upload-describe.png)

4. Select **Next** and **choose a licence**, such as Creative Commons Attribution 4.0 or Public Domain. Tick the box to confirm you have the right to share the work.

   ![Upload step 3 with Creative Commons Attribution 4.0 chosen and the declaration ticked](images/06-upload-licence.png)

5. Select **Upload for review**. Your item opens with the label **Waiting for review**. Only you and the moderators can see it.

   ![The new item page with a yellow "Waiting for review" label](images/06-after-upload.png)

**What moderation means:** a moderator checks that the file is what it says, that the licence looks right and that it breaks no rules. When it is approved it becomes public and appears in search. If it is not accepted, the item page shows the moderator's reason. Select **Edit details**, fix them and send it for review again. All your uploads and their status are under **My account → My uploads**.

## 7. Favourites and collections

![An item page for a logged-in member: "Saved to favorites" is shown in red, and the "Add to collection" panel is open with the collection "Famous speeches" ticked](images/07-save.png)

1. Log in and open any item.
2. Select **Save to favorites**. The heart turns red. Select it again to remove it.
3. Select **Add to collection…**, then tick one of your collections or type a name under **New collection**, and select **Save**.
4. See all your collections under **My account → My collections**. Open one to remove items from it. Select **Edit** to change its title and description, choose **Public** (anyone can find it under **Collections**) or **Private** (only you), or delete it.

   ![The My collections page listing "Famous speeches" with one item](images/07-my-collections.png)

5. Your favourites are under **My account → Favorites**.

## 8. Archiving a web page

### Save a copy

![The Web Archive page "Save the web before it changes" with the address http://folkvalley.example/ in the box and an Archive now button](images/08-archive-now.png)

1. Log in and select **Web Archive**, then **Archive a page** (or go to `/archive`).
2. Paste the full address of a public page, for example `https://example.com/page`.
3. Select **Archive now**. A progress page shows each step. It usually takes under a minute.
4. When it is done, the saved copy opens.

We respect the site's `robots.txt` and "noarchive" settings, so some pages cannot be saved. Members can archive up to 10 pages a day. Your own captures are listed under **My account → My archived pages**.

### Look at a saved copy

![An archived copy of the Folk Valley Community Library page, with a dark bar on top showing when it was saved, buttons for Older, 2 copies, Newer, Compare with older and Cite](images/08-replay.png)

1. The dark bar at the top shows the page title, when it was saved and the original address.
2. Use **← Older** and **Newer →** to step between copies, or select the number of copies to see them all.
3. Select **Cite** for a ready-made citation of this exact copy.
4. Links inside the copy open other archived copies where we have them.

### The timeline

![The "Archived copies" page for http://folkvalley.example/ listing two copies with thumbnails, a Compare with previous button, an Archive again button and a "Keep this page archived" box](images/08-timeline.png)

1. Select **Web Archive**, type an address in **Web address** and select **Find copies**.
2. All copies are listed, newest first and grouped by year, with a small picture of each.
3. To save new copies automatically, choose **Every week** or **Every month** under **Keep this page archived** and select **Keep archiving**. Manage these under **My account → Scheduled archiving**.

### Compare two copies

![The "What changed?" page comparing two copies: added words such as "(extended)" and "February" are underlined in green and removed words such as "January" are struck through in red; badges say 5 words added and 2 words removed](images/08-compare.png)

1. On the timeline select **Compare with previous**, or on a saved copy select **Compare with older**.
2. Added words are **underlined in green** and removed words are **struck through in red**. The badges at the top count them.

## 9. Link Doctor

Link Doctor finds broken links in a reading list or bibliography and points you to archived copies.

![Link Doctor with a pasted reading list of three links, and a results table listing each link, its status and the closest archived copy](images/09-link-doctor.png)

1. Select **Link Doctor** in the footer (or go to `/link-doctor`).
2. Paste your text. It can be a whole bibliography: Link Doctor finds the links itself (up to 50). Select **Try an example** to see how it works.
3. Optional: under **Find copies closest to**, pick a date, such as the day you first cited the sources.
4. Select **Check links**.
5. Read the results table:
   - **Working** links are fine.
   - **Broken** and **Moved** links need fixing. Use the **Archived copy** column to replace them with a saved copy.
   - **Not responding** means the site did not answer at all. It may be down for good, so an archived copy helps here too.
   - **Could not check** means the site refused our check (some sites block robots), and **Not checkable** means the address is not a public web page. Open these links yourself to be sure.
6. Select **Download CSV** to keep the results in a spreadsheet.

Nothing you paste is stored. (In the screenshot, the test computer could not reach outside sites, so every link shows **Could not check**.)

## 10. Reading preferences and installing the app

![The Reading preferences page with choices for Colours, Text size, Typeface and Spacing, a Preview box and an "Install as an app" box](images/10-reading.png)

1. Select **Aa** at the top of any page.
2. Choose your **Colours**: Match my device, Light or Dark.
3. Choose a **Text size**: Standard, Large, Larger or Largest. Menus and buttons grow too.
4. Choose a **Typeface**: Standard, **Atkinson Hyperlegible** (keeps similar letters apart) or **OpenDyslexic**.
5. Choose **Spacing**: Standard or Wider.
6. Changes show at once in the **Preview**. Select **Save preferences**. They are kept on this device, with or without an account. **Back to standard** undoes them.

**Install as an app:**

1. **Chrome or Edge on a computer:** select the install icon at the right of the address bar.
2. **iPhone or iPad (Safari):** tap **Share**, then **Add to Home Screen**.
3. **Android (Chrome):** open the browser menu, then **Install app**.

The app opens in its own window, starts faster and shows a friendly page when you are offline.

## 11. Reporting a problem

![The "Report a problem" form about The Gettysburg Address with five reasons: Copyright, Harmful or abusive, Private information, Wrong details, Something else](images/11-report.png)

1. On an item page, select **Report a problem with this item** at the bottom of the right column. On an archived copy, select **Report** in the dark bar.
2. Choose what the problem is: **Copyright**, **Harmful or abusive**, **Private information**, **Wrong details** or **Something else**.
3. Describe what is wrong and where (for long texts or videos, give the page or time).
4. Optional: add your name and email so we can tell you the outcome.
5. Select **Send report**. You get a **reference number** at once. You do not need an account.
6. Select **Check its status** on the thank-you page, or go to `/report/status` later and enter your reference number. We aim to handle every report within 48 hours.

## 12. Administrator guide

Administrators reach these pages from **My account** (select your name at the top right), which has buttons for **Admin dashboard**, **Review uploads**, **Reports** and **Web archive settings**. The tabs at the top of each admin page move between them. Two-step login is required for every administrator account, and every action below is written to the audit log.

### Statistics

![The admin Statistics page with tiles for active members, published items, items waiting for review and other counts for the last 30 days](images/12-admin-stats.png)

1. Select **Admin dashboard**. The **Statistics** page shows the last 30 days compared with the 30 days before: members, items, downloads, captures, reports and more.
2. Select a tile to open the list behind it. No individual visitor is tracked.

### Moderation queue (uploads)

![The Review uploads page with one waiting upload, "Folk Valley flood memories", and Approve and publish and Reject buttons](images/12-admin-review.png)

1. Select **Uploads**. Waiting items are listed oldest first.
2. Open the title to check the file and details.
3. Select **Approve and publish** to make it public, or **Reject…**, write the reason the uploader will see, and confirm.

### Reports

![The Reports page with one open copyright report about "Dunes at Dusk", marked "Over 48 h", with Take down and Keep online buttons](images/12-admin-reports.png)

1. Select **Reports**. Open reports are listed oldest first. Reports older than 48 hours are marked **Over 48 h**.
2. Read the reporter's message and open the item or copy.
3. Select **Take down…** to hide it, or **Keep online…** to dismiss the report. Write a note: the reporter (and the uploader, for a take-down) can read it with the reference number.
4. Select **Show handled reports** to see past decisions.
5. Messages from the **Contact** form are under **Messages**.

### Accounts

![The Accounts page with a search box, filters for All, Active, Not confirmed, Suspended and Administrators, and a list of accounts](images/12-admin-accounts.png)

1. Select **Accounts**. Search by name or email, or use the filters.
2. Select **Suspend…**, write a reason and select **Suspend account** to log the member out everywhere and block log-in. Their uploads stay until you take them down. **Restore** lets them log in again.
3. **Reset two-step…** turns off two-step login for a member who lost their phone and their recovery codes. Check who they are first (for example, an email from the address on the account).

### Web archive exclusions

![The Web archive settings page with "Exclude a site" (domain and reason) and "Hide one copy" (copy number) forms](images/12-admin-archive.png)

1. Select **Web archive**.
2. When a site owner asks us not to archive their site, type the **Domain** (subdomains are covered too) and a **Reason**, then select **Exclude site**. Existing copies are hidden and new captures are refused.
3. To hide a single copy, enter its **Copy number** (or paste its address) under **Hide one copy**.
4. Excluded sites are listed below the forms. Select **Remove** to allow archiving again.
5. **Scheduled archiving** lists popular pages that nobody is saving regularly. Select **Schedule monthly** to keep them archived.
