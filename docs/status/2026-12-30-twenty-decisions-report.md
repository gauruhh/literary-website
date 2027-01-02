# The 20 decisions of 30 December 2026: report

Phase 7, P7-8 B. Built and tested on this computer, with fabricated data only. **Nothing was pushed, merged or deployed; no
migration was applied to a hosted database; no real email was sent; no deletion was switched on; nothing real was read,
changed or deleted. Phase 7 is not accepted and Phase 8 has not begun.** The policies are drafts and not legally approved.

**In short.** All 20 decisions are built and pass their tests in Chromium and in the database. Most of them wait for the
migrations on the real project. **Not everything is green:** Firefox and WebKit on this laptop still have failures, one
WebKit run could not be finished because the laptop ran out of memory, and a rare wrong tab title is unexplained
(sections 7 and 8). What only the owner can decide is in the audit, section 15.

## 1. The 20 decisions

| No | Decision | What it does now | Needs | Status | Note |
|---|---|---|---|---|---|
| 1 | Nepali wording, “म” for personal statements, neutral system messages | The approved words are used in every place found; Gauruh and Gaurab Subedi stay in English | — | VERIFIED | Words Claude chose wait for the owner’s reading (E4) |
| 2 | Who reacted: picture, name, emoji | Signed-in readers with access see picture, name and reaction; not a link; a letter when there is no picture; guests see totals only; earlier reactions stay unnamed | Migration 19, 20 | IMPLEMENTED BUT NOT ACTIVATED | — |
| 3 | Honest deletion texts | Says what goes at once, what stays and for how long | — | VERIFIED | — |
| 4 | Kept words of removed comments | 90 days; longer only while a restriction, investigation or appeal is open; administrator only; in the writer’s own download | Migration 24, 26, 30; deletion switched on | IMPLEMENTED BUT NOT ACTIVATED | — |
| 5 | Backups 30 and 90 days, newest working copy stays, warnings | Automatic files end after 30 days (original media: 15); own copies are recorded by hand, the newest cannot be marked as deleted; a warning after two days without a backup | Migration 29 | IMPLEMENTED BUT NOT ACTIVATED | — |
| 6 | Daily totals 25 months | Totals are deleted 25 months after the day | Migration 15, 23, 30; deletion switched on | IMPLEMENTED BUT NOT ACTIVATED | — |
| 7 | One appeal, 90 days or while the decision applies | One per decision; the administrator can open it again | Migration 24 | IMPLEMENTED BUT NOT ACTIVATED | — |
| 8 | Signs of unusual activity 90 days, never a punishment | Five thresholds; only the administrator decides; longer only while a case is open | Migration 24, 30; deletion switched on | IMPLEMENTED BUT NOT ACTIVATED | — |
| 9 | Temporary technical information disclosed | Network code 1 h; counters 2 days; word code 1 day; visitor code until the end of the next day; not called anonymous | Migration 15, 24, 25, 30; regular job | IMPLEMENTED BUT NOT ACTIVATED | — |
| 10 | Wider download | One ZIP: account, comments, removed comments’ words, reactions, reports made, notices, decisions, appeals, requests with pictures, Terms, age, access, sign-ins; README says what is left out and why | Migration 30 for all of it | IMPLEMENTED BUT NOT ACTIVATED | — |
| 11 | Groups of providers | Five groups, no names; the real list is kept by the owner outside the repository | — | PROFESSIONAL LEGAL REVIEW REQUIRED | Question 13: names or countries may have to be said (Australian Privacy Principle 1.4(f), (g)) |
| 12 | Age 13, confirmed with its time | A box, never ticked beforehand; the confirmation and its time are kept; earlier accounts have none; no birth date | Migration 27 | IMPLEMENTED BUT NOT ACTIVATED | Question 15 |
| 13 | Deleted things stay deleted after a restore | List of deletions in a sealed file of its own; a restored database is closed until the newest list was applied and checked; repeatable | Migration 29 | IMPLEMENTED BUT NOT ACTIVATED | The logical restore test runs with the next approved push |
| 14 | No new account after a permanent suspension | Same neutral answer for everybody; the mailbox is told once a day at most; free again when the decision is reversed; no device recognition | Migration 28; secret key | IMPLEMENTED BUT NOT ACTIVATED | Off until the professional answer to question 14 |
| 15 | Privacy requests after 7, 14, 21 days | Counted from arrival; high from 14, urgent from 21 days; others 30, 60, 90 days without news; nothing is closed by time | Migration 30 | IMPLEMENTED BUT NOT ACTIVATED | Question 16 |
| 16 | A removed comment takes its replies | All replies go with it, also those of other readers; no sentence is left | Migration 24, 27 | IMPLEMENTED BUT NOT ACTIVATED | — |
| 17 | Semi-bold headings on phones | Weight 600 below 1024 px on account pages; 400 on computers, policies, help and public pages | — | VERIFIED | For the owner’s eyes |
| 18 | Own deletion keeps other readers’ replies | Neutral sentence where the comment was, only while a reply is there | Migration 27 | IMPLEMENTED BUT NOT ACTIVATED | — |
| 19 | Protected code of a suspended address | HMAC with a key kept outside backups; 12 months; removed when the suspension is reversed | Migration 28; secret key | IMPLEMENTED BUT NOT ACTIVATED | Question 14 |
| 20 | Unused accounts stay | No deletion and no reminder for inactivity | — | VERIFIED | Question 12 |

*Implemented but not activated* means: built and tested here, waiting for a migration, a key or a switch on the real
project. Every requirement of the project, not only these: `docs/plans/requirements-register.md`.

## 2. English wording, before and now

Policies (24 changed places). An empty first column means a new sentence.

| Policy | Why | Before | Now |
|---|---|---|---|
| Privacy Policy | 1. Reading and cookies: what else the browser remembers (found while checking the site) | Cookies and browser storage help keep you signed in and remember choices such as language and theme. You can clear them in your browser. | Cookies and browser storage help keep you signed in and remember choices such as language and theme. The place where you stopped reading and a comment you have not sent yet are kept in your browser only and are not sent to me. You can clear all of this in your browser. |
| Privacy Policy | 1. Reading and cookies: the referring website is counted too (found while checking the site) | group visits by country and by phone, tablet or computer, and estimate how often readers finish a work. | group visits by country and by phone, tablet or computer, see which website led readers here, and estimate how often readers finish a work. |
| Privacy Policy | 1. Reading and cookies: how long the totals stay, and temporary technical information (decisions 6 and 9) | Visits already counted stay in the daily totals, which contain no name, account or address. | Visits already counted stay in the daily totals for 25 months. The totals contain no name, account or address.  **Temporary technical information.** Protecting the site and counting visits need a few short-lived technical records.  - When a guest sends a help request, a scrambled code made from their network address — 1 hour, so that one network cannot send too many requests. - For signed-in readers, counters of recent comments, reactions, reports and attempts to enter an access key — up to 2 days, to stop misuse. - A scrambled code of the words of each new comment — 1 day, to recognise copies. - Only if you agree to optional analytics, a scrambled code made from your network address and browser, with the works it opened — until the end of the next day, so that a visitor is counted once.  The first three protect the site and do not depend on your choice about analytics. While such a code exists, it could in principle be connected with you. That is why I do not call these records completely anonymous. |
| Privacy Policy | 2. Your reader account: no provider names, sign-in records, emails (decisions 9 and 11) | Supabase handles sign-in, email verification and password recovery. | A service provider handles sign-in, email verification and password recovery for me. It keeps the time, network address and browser of a sign-in for as long as that sign-in lasts, and security log entries for up to 90 days. |
| Privacy Policy | 2. Your reader account: which emails are sent (found while checking the site) | Account emails may include confirmation and reset links. Keep those links private. | Account emails may include confirmation and reset links. Keep those links private. The site also emails you about replies to your comments, unless you switch this off in your preferences. Emails about your account’s security, decisions, policy changes and your own requests are always sent. |
| Privacy Policy | 2. Your reader account: the age confirmation (decision 12) | Accounts are for readers aged 13 or older, subject to any higher local minimum. | Accounts are for readers aged 13 or older, subject to any higher local minimum. When you register, you confirm this, and the site records the confirmation with its date and time. It does not ask for your date of birth and does not check your age in any other way. Accounts made before this record existed have none. |
| Privacy Policy | 2. Your reader account: “I”, not “the author” (decision 1) | The author can change or end that access. | I can change or end that access. |
| Privacy Policy | 3. Who can see what you share?: deleting and removing a comment (decisions 16 and 18) | Others may copy what they see before you remove it. | Others may copy what they see before you delete it. If you delete a comment that others have answered, their replies stay under a note that the comment is no longer available. If I permanently remove a comment, the replies to it are removed as well. |
| Privacy Policy | 3. Who can see what you share?: earlier reactions (decision 2) | On a protected work only readers with access to it can see any of this. | On a protected work only readers with access to it can see any of this. Reactions given before names were shown are only counted. |
| Privacy Policy | 3. Who can see what you share?: “I”, not “the author” (decision 1) | If you report a comment, the author can review the report and the relevant conversation. | If you report a comment, I can review the report and the relevant conversation. |
| Privacy Policy | 5. Service providers and storage: categories instead of names (decision 11) | I use service providers to run Gauruh. These include Supabase for accounts, the database and media storage, and Gmail for the contact inbox. Hosting, email delivery and backup providers may also process information needed for their tasks. | I use service providers to run Gauruh. They fall into these groups.  - Website hosting - Database, sign-in and media storage - Email delivery and the mailbox for contact messages - Storage of encrypted backup copies - Other technical infrastructure needed to run the site  Each may process the information needed for its task. Some of them may store or process information in countries other than yours. |
| Privacy Policy | 6. Keeping and deleting information: the download, what stays, unused accounts (decisions 3, 10, 18 and 20) | You can download your data before deleting your account under **Account → Privacy**. Deletion is permanent. | You can download a copy of the personal information kept with your account under **Account → Privacy** before you delete it. The file also says what it does not contain and why. Deletion is permanent. |
| Privacy Policy | 6. Keeping and deleting information: what stays after a deletion (decisions 3 and 18) | It does not recall email already delivered or copies that others have made. | Replies that other readers wrote stay. Some records are kept for a limited time, as listed below. Deletion does not recall email already delivered or copies that others have made. |
| Privacy Policy | 6. Keeping and deleting information: unused accounts (decision 20) | I keep account details while the account is active and remove replaced profile pictures promptly. The following periods apply to separate records. | I keep account details for as long as the account exists and remove replaced profile pictures promptly. An account is not deleted because it has not been used, and no reminders about that are sent. The following periods apply to separate records. |
| Privacy Policy | 6. Keeping and deleting information: privacy requests are looked at earlier (decision 15) | I look again at those without a new message after 30, 60 and 90 days. I do not close one only because time has passed. | I am reminded of open privacy requests after 7, 14 and 21 days, and of others without a new message after 30, 60 and 90 days. I do not close one only because time has passed. |
| Privacy Policy | 6. Keeping and deleting information: reports, kept words, signs of misuse, sent emails (decisions 4 and 8) | - Notifications in your account — 90 days. | - Notifications in your account — 90 days. - Reports about comments — 90 days after I have decided about them. - The words of a comment that I hid or removed — 90 days after that, longer only while a restriction, an investigation or an appeal about the account is open. Only I can see them. If I removed your comment, its words are in your own download as well. - Signs of unusual activity — 90 days, longer only while an investigation or an appeal about the account is open. - The record that an email was sent — 30 days, without its address. |
| Privacy Policy | 6. Keeping and deleting information: the address of a suspended account, the list of deletions (decisions 13 and 19) | After it is deleted, only a record without a name, address or text, for up to 90 days. | After it is deleted, only a record without a name, address or text, for up to 90 days. - If a permanently suspended account is deleted, a protected code of its email address — 12 months, so that the same address cannot register again. I do not keep the address itself. The code is removed earlier if the suspension is reversed. - A list of deletions with the kind of item, its internal number and the date — at least 90 days, and as long as an older backup copy exists. It contains no name, address or text. |
| Privacy Policy | 6. Keeping and deleting information: backups and what happens after a restore (decisions 5 and 13) | - Backup copies of deleted information — up to 30 days in automatic backups and up to 90 days in my own encrypted copies. | - Backup copies of deleted information — up to 30 days in automatic backups and up to 90 days in my own encrypted copies. I always keep the latest working copy, even if it is older, until a newer one has been checked. If a backup has to be restored, I use the list of deletions to delete those items again before the site opens. |
| Privacy Policy | 6. Keeping and deleting information: statistics (decision 6) | - Statistics that contain only totals — no fixed end date. | - Statistics that contain only daily totals — 25 months. |
| Privacy Policy | 7. Your choices and privacy concerns: the download (decision 10) | You can edit your name and picture in your profile, change preferences and download account data from **Account → Privacy**. | You can edit your name and picture in your profile, change preferences and download a copy of your information from **Account → Privacy**. |
| Terms of Use | 5. Comments and replies: removing and deleting a comment (decisions 16 and 18) | - Do not manipulate reactions, submit knowingly false reports or use multiple accounts to evade restrictions. | - Do not manipulate reactions, submit knowingly false reports or use multiple accounts to evade restrictions.  **When I remove a comment.** If a comment breaks these rules, I may remove it permanently. When a comment is permanently removed, all replies associated with it are also removed, including replies written by other readers.  **When you delete your own.** If you delete your comment or your account, replies written by other readers stay. A note in place of your comment says that it is no longer available. |
| Terms of Use | 6. Safety, moderation and review: how long a decision can be appealed (decision 7) | You can appeal each decision once from its notice in your account, or through **Help & Support** without signing in. | You can appeal each decision once, within 90 days of the decision or while it still applies, whichever is longer. Appeal from its notice in your account, or through **Help & Support** without signing in. I may open an appeal again when there is a good reason. |
| Terms of Use | 6. Safety, moderation and review: no new account with a suspended address (decisions 14 and 19) | A suspended reader can still sign in, read public works, download their data and delete their account. | A suspended reader can still sign in, read public works, download their data and delete their account. During a permanent suspension, and for 12 months after such an account is deleted, its email address cannot be used to register again. If the suspension is reversed, the address can be used again. |
| Terms of Use | 7. Availability, outside links and your rights: unused accounts (decision 20) | You can stop using Gauruh at any time and delete your account under **Account → Privacy**. | You can stop using Gauruh at any time and delete your account under **Account → Privacy**. An account is not deleted because it has not been used. |

Interface, emails and Studio (29 texts):

| Text | Before | Now |
|---|---|---|
| `Reactions.notice` | Signed-in readers can see your name and reaction. | Signed-in readers can see your name, picture and reaction. |
| `Account.exportIntro` | Download everything this site stores about your account as a JSON file. | Download a copy of the personal information this site keeps with your account: a ZIP file with your details, your words, your choices, your records and your pictures. It also says what is not included, and why. |
| `Account.deleteIntro` | This permanently removes your account and everything you wrote here. The next page shows what goes and what stays before anything happens. | Deleting your account permanently removes your profile, comments, replies and reactions. Some records may be retained temporarily as explained in our Privacy Policy. |
| `Account.deleteExceptions` | Replies written by other readers stay. Your help requests are closed and kept without your account for up to 12 months. Automatic backup copies may remain for up to 30 days. See the <policy>privacy policy</policy> for other exceptions. | Replies written by other readers stay. Your help requests are closed and kept without your account for up to 12 months. Automatic backup copies may remain for up to 30 days, and the author’s own encrypted copies usually for up to 90 days. See the <policy>Privacy Policy</policy> for other exceptions. |
| `Comments.removeConfirmText` | This cannot be undone. | This cannot be undone. Replies written by other readers stay. |
| `Comments.gone` |  | This comment is no longer available. |
| `Decision.appealOnce` | You can appeal each decision once. Gaurab will read it and answer here and by email. | You can appeal each decision once, within 90 days or while it still applies, whichever is longer. Gaurab will read it and answer here and by email. |
| `Mail.appealHow` | Think we made a mistake? You can appeal once: open the notice and choose “Appeal decision”. | Think we made a mistake? You can appeal once, within 90 days or while the decision still applies, whichever is longer: open the notice and choose “Appeal decision”. |
| `Mail.refusedSubject` |  | About an attempt to register at Gauruh |
| `Mail.refusedText` |  | Someone, perhaps you, tried to create an account with this email address. An account with this address was permanently suspended, so no new account was created. |
| `Mail.refusedHelp` |  | If you think the suspension was wrong, you can ask for a review through Help & Support. You can read public works without an account. |
| `Mail.refusedNotYou` |  | If it was not you, there is nothing you need to do. |
| `Mail.refusedButton` |  | Open Help & Support |
| `Export.title` |  | A copy of your personal information from Gauruh |
| `Export.made` |  | Made on {date} |
| `Export.files` |  | What is in this file |
| `Export.data` |  | account-data.json: your account and profile, your age confirmation, preferences, comments, replies, reactions, reports you sent, notifications, decisions and appeals, accepted Terms, your access to protected works, and your requests for help. Any text editor opens it. |
| `Export.pictures` |  | pictures: your profile picture and the pictures in your requests for help. |
| `Export.missing` |  | These pictures could not be added this time. Try again later, or ask through Help & Support: |
| `Export.noPictures` |  | There are no pictures. |
| `Export.notTitle` |  | What is not included, and why |
| `Export.not.reporters` |  | Whether other readers reported something of yours, and who they are: this protects the people who report. |
| `Export.not.safety` |  | Signs of unusual activity and the site’s security records: showing them would make it easier to get around the protection. |
| `Export.not.signIns` |  | The login service’s technical records of your sign-ins (time, network address, browser). Ask through Help & Support if you want to see them. |
| `Export.not.contact` |  | Messages you sent with the contact form: they are in the author’s mailbox, not on the site. Ask through Help & Support. |
| `Export.not.statistics` |  | Visitor statistics: they are not connected to your account, so none can be found for it. |
| `Export.not.secrets` |  | Your password and access keys: the site keeps only a scrambled form of them. |
| `Export.not.backups` |  | Backup copies: they hold older states of the same information and are deleted after a limited time. |
| `Export.more` |  | If you miss something or want something corrected, write to us through Help & Support: {address} |

## 3. Nepali wording, before and now

| Policy | Why | Before | Now |
|---|---|---|---|
| Privacy Policy | 1. Reading and cookies: what else the browser remembers (found while checking the site) | कुकी र ब्राउजरमा राखिएका विवरणले तपाईंलाई साइन इन गरिराख्न र भाषा तथा रङको छनोट सम्झन मद्दत गर्छन्। ब्राउजरबाट ती विवरण हटाउन सक्नुहुन्छ। | कुकी र ब्राउजरमा राखिएका विवरणले तपाईंलाई साइन इन गरिराख्न र भाषा तथा रङको छनोट सम्झन मद्दत गर्छन्। पढ्दै गर्दा रोकिएको ठाउँ र नपठाइएको टिप्पणी तपाईंको ब्राउजरमा मात्र रहन्छन्, मकहाँ आउँदैनन्। ब्राउजरबाट यी सबै विवरण हटाउन सक्नुहुन्छ। |
| Privacy Policy | 1. Reading and cookies: the referring website is counted too (found while checking the site) | देशअनुसार र फोन, ट्याब्लेट वा कम्प्युटरअनुसार भ्रमण छुट्याउन र कति पटक रचना अन्त्यसम्म हेरियो भन्ने अनुमान गर्न सक्छ। | देशअनुसार र फोन, ट्याब्लेट वा कम्प्युटरअनुसार भ्रमण छुट्याउन, पाठक कुन वेबसाइटबाट आए हेर्न र कति पटक रचना अन्त्यसम्म हेरियो भन्ने अनुमान गर्न सक्छ। |
| Privacy Policy | 1. Reading and cookies: how long the totals stay, and temporary technical information (decisions 6 and 9) | गनिसकिएका भ्रमण दैनिक जम्मा सङ्ख्यामा रहन्छन्। तिनमा नाम, खाता वा ठेगाना हुँदैन। | गनिसकिएका भ्रमण दैनिक जम्मा सङ्ख्यामा २५ महिनासम्म रहन्छन्। तिनमा नाम, खाता वा ठेगाना हुँदैन।  **अस्थायी प्राविधिक विवरण।** वेबसाइटको सुरक्षा र भ्रमणको गणनाका लागि केही प्राविधिक अभिलेख छोटो समय राखिन्छन्।  - खाता नभएको व्यक्तिले सहायताको अनुरोध पठाउँदा उहाँको नेटवर्क ठेगानाबाट बनेको साङ्केतिक कोड — १ घण्टा, एउटै नेटवर्कबाट अत्यधिक अनुरोध आउन नदिन। - साइन इन गरेका पाठकले भर्खरै पठाएका टिप्पणी, प्रतिक्रिया, उजुरी र पहुँच कुञ्जी हाल्ने प्रयासको गणना — बढीमा २ दिन, दुरुपयोग रोक्न। - हरेक नयाँ टिप्पणीका शब्दबाट बनेको साङ्केतिक कोड — १ दिन, दोहोरिएका टिप्पणी चिन्न। - वैकल्पिक विश्लेषणमा सहमत भएमा मात्र, तपाईंको नेटवर्क ठेगाना र ब्राउजरबाट बनेको साङ्केतिक कोड र त्यसबाट खोलिएका रचना — भोलिपल्टको अन्त्यसम्म, एउटा आगन्तुकलाई एकै पटक गन्न।  पहिला तीन वटा सुरक्षाका लागि हुन् र विश्लेषणसम्बन्धी तपाईंको छनोटमा निर्भर हुँदैनन्। यस्तो कोड रहुन्जेल सिद्धान्ततः तपाईंसँग जोड्न सकिने हुनाले म यी अभिलेखलाई पूर्ण रूपमा बेनामी भन्दिनँ। |
| Privacy Policy | 2. Your reader account: no provider names, sign-in records, emails (decisions 9 and 11) | साइन इन, इमेल पुष्टि र पासवर्ड पुनः सेट गर्ने काम Supabase मार्फत हुन्छ। | साइन इन, इमेल पुष्टि र पासवर्ड पुनः सेट गर्ने काम एउटा सेवा प्रदायकमार्फत हुन्छ। उसले साइन इन गरेको समय, नेटवर्क ठेगाना र ब्राउजरको विवरण साइन इन रहुन्जेल र सुरक्षासम्बन्धी अभिलेख बढीमा ९० दिन राख्छ। |
| Privacy Policy | 2. Your reader account: which emails are sent (found while checking the site) | इमेलमा आउने पुष्टि र पासवर्ड परिवर्तनका लिङ्क गोप्य राख्नुहोस्। | इमेलमा आउने पुष्टि र पासवर्ड परिवर्तनका लिङ्क गोप्य राख्नुहोस्। तपाईंका टिप्पणीमा जवाफ आउँदा पनि इमेल पठाइन्छ। यसलाई प्राथमिकताबाट बन्द गर्न सक्नुहुन्छ। खाताको सुरक्षा, निर्णय, नीतिका परिवर्तन र तपाईंका आफ्नै अनुरोधसम्बन्धी इमेल भने सधैँ पठाइन्छन्। |
| Privacy Policy | 2. Your reader account: the age confirmation (decision 12) | खाता खोल्न कम्तीमा १३ वर्ष पुगेको हुनुपर्छ। स्थानीय नियमले बढी उमेर तोकेमा सोही लागू हुन्छ। | खाता खोल्न कम्तीमा १३ वर्ष पुगेको हुनुपर्छ। स्थानीय नियमले बढी उमेर तोकेमा सोही लागू हुन्छ। खाता खोल्दा तपाईं यो कुरा पुष्टि गर्नुहुन्छ र वेबसाइटले पुष्टि गरेको मिति र समय अभिलेखमा राख्छ। जन्ममिति सोधिँदैन र उमेर अरू कुनै तरिकाले जाँचिँदैन। यो अभिलेख सुरु हुनुअघि खोलिएका खातामा यस्तो पुष्टि हुँदैन। |
| Privacy Policy | 2. Your reader account: “I”, not “the author” (decision 1) | लेखकले त्यो अनुमति बदल्न वा हटाउन सक्छन्। | म त्यो अनुमति बदल्न वा हटाउन सक्छु। |
| Privacy Policy | 3. Who can see what you share?: deleting and removing a comment (decisions 16 and 18) | तपाईंले हटाउनुअघि नै अरूले प्रतिलिपि राख्न सक्छन्। | तपाईंले मेटाउनुअघि नै अरूले प्रतिलिपि राख्न सक्छन्। अरूले जवाफ दिइसकेको टिप्पणी मेटाउँदा तिनका जवाफ रहन्छन् र त्यस ठाउँमा टिप्पणी अब उपलब्ध नभएको जानकारी देखिन्छ। मैले कुनै टिप्पणी स्थायी रूपमा हटाएमा त्यसका जवाफ पनि हट्छन्। |
| Privacy Policy | 3. Who can see what you share?: earlier reactions (decision 2) | सुरक्षित रचनामा भने यी कुरा त्यहाँ पहुँच भएका पाठकले मात्र देख्छन्। | सुरक्षित रचनामा भने यी कुरा त्यहाँ पहुँच भएका पाठकले मात्र देख्छन्। नाम देखाउन थाल्नुअघि दिइएका प्रतिक्रियाको सङ्ख्या मात्र गनिन्छ। |
| Privacy Policy | 3. Who can see what you share?: “I”, not “the author” (decision 1) | कुनै टिप्पणीबारे उजुरी गर्दा लेखकले उजुरी र सम्बन्धित संवाद हेर्न सक्छन्। | कुनै टिप्पणीबारे उजुरी गर्दा म उजुरी र सम्बन्धित संवाद हेर्न सक्छु। |
| Privacy Policy | 5. Service providers and storage: categories instead of names (decision 11) | Gauruh सञ्चालन गर्न म विभिन्न सेवा प्रदायकको सहयोग लिन्छु। खाता, डाटाबेस र तस्बिरलगायतका फाइलका लागि Supabase र सम्पर्क सन्देश पाउन Gmail प्रयोग गर्छु। होस्टिङ, इमेल र जगेडा प्रतिलिपि राख्ने सेवाले पनि आफ्नो कामका लागि आवश्यक विवरण प्रशोधन गर्न सक्छन्। | Gauruh सञ्चालन गर्न म विभिन्न सेवा प्रदायकको सहयोग लिन्छु। तिनका प्रकार यी हुन्।  - वेबसाइट होस्टिङ - डाटाबेस, साइन इन र तस्बिरलगायतका फाइलको भण्डारण - इमेल पठाउने सेवा र सम्पर्क सन्देश आउने इमेल सेवा - गोप्य सङ्केतमा राखिएका जगेडा प्रतिलिपिको भण्डारण - वेबसाइट चलाउन चाहिने अन्य प्राविधिक पूर्वाधार  हरेक सेवाले आफ्नो कामका लागि आवश्यक विवरण प्रशोधन गर्न सक्छ। तीमध्ये केहीले तपाईं बसेको देशबाहिर पनि विवरण राख्न वा प्रशोधन गर्न सक्छन्। |
| Privacy Policy | 6. Keeping and deleting information: the download, what stays, unused accounts (decisions 3, 10, 18 and 20) | **खाता → गोपनीयता** बाट खाता हटाउनुअघि आफ्ना विवरण डाउनलोड गर्न सक्नुहुन्छ। हटाएको खाता फिर्ता ल्याउन सकिँदैन। | खाता मेटाउनुअघि **खाता → गोपनीयता** बाट खातासँग राखिएका आफ्ना व्यक्तिगत विवरणको प्रतिलिपि डाउनलोड गर्न सक्नुहुन्छ। त्यसमा के समावेश छैन र किन भन्ने पनि लेखिएको हुन्छ। मेटाएको खाता फिर्ता ल्याउन सकिँदैन। |
| Privacy Policy | 6. Keeping and deleting information: what stays after a deletion (decisions 3 and 18) | खाता, प्रोफाइल तस्बिर, प्राथमिकता, टिप्पणी, जवाफ, प्रतिक्रिया, सूचना, स्वीकार गरेका सर्तको अभिलेख र सुरक्षित रचनामा पहुँच दिने अनुमति हट्छन्। पठाइसकेका इमेल वा अरूले राखेका प्रतिलिपि भने फिर्ता आउँदैनन्। | खाता, प्रोफाइल तस्बिर, प्राथमिकता, टिप्पणी, जवाफ, प्रतिक्रिया, सूचना, स्वीकार गरेका सर्तको अभिलेख र सुरक्षित रचनामा पहुँच दिने अनुमति मेटिन्छन्। अरू पाठकले लेखेका जवाफ रहन्छन्। तल दिइएअनुसार केही अभिलेख सीमित अवधिका लागि राखिन्छन्। पठाइसकेका इमेल वा अरूले राखेका प्रतिलिपि भने फिर्ता आउँदैनन्। |
| Privacy Policy | 6. Keeping and deleting information: unused accounts (decision 20) | खाता कायम रहँदासम्म म खाताका विवरण राख्छु र फेरिएका पुराना प्रोफाइल तस्बिर चाँडै हटाउँछु। अन्य अभिलेख राखिने अवधि यसप्रकार छन्। | खाता कायम रहँदासम्म म खाताका विवरण राख्छु र फेरिएका पुराना प्रोफाइल तस्बिर चाँडै मेटाउँछु। धेरै समय प्रयोग नगरेकै कारणले खाता मेटाइँदैन र त्यसबारे सम्झाउने इमेल पनि पठाइँदैन। अन्य अभिलेख राखिने अवधि यसप्रकार छन्। |
| Privacy Policy | 6. Keeping and deleting information: privacy requests are looked at earlier (decision 15) | नयाँ सन्देश नआएका अनुरोध म ३०, ६० र ९० दिनपछि फेरि हेर्छु। | गोपनीयतासम्बन्धी खुला अनुरोधबारे मलाई ७, १४ र २१ दिनपछि र नयाँ सन्देश नआएका अन्य अनुरोधबारे ३०, ६० र ९० दिनपछि सम्झाइन्छ। |
| Privacy Policy | 6. Keeping and deleting information: reports, kept words, signs of misuse, sent emails (decisions 4 and 8) | - तपाईंको खाताका सूचना — ९० दिन। | - तपाईंको खाताका सूचना — ९० दिन। - टिप्पणीसम्बन्धी उजुरी — मैले निर्णय गरेपछि ९० दिन। - मैले लुकाएका वा हटाएका टिप्पणीका शब्द — त्यसपछि ९० दिन। सम्बन्धित खातामा रोक, जाँच वा पुनरवलोकन बाँकी रहुन्जेल मात्र त्योभन्दा लामो। ती शब्द म मात्र देख्न सक्छु। मैले तपाईंको टिप्पणी हटाएको भए त्यसका शब्द तपाईंको आफ्नै डाउनलोडमा पनि हुन्छन्। - असामान्य गतिविधिका सङ्केत — ९० दिन। सम्बन्धित खाताको जाँच वा पुनरवलोकन बाँकी रहुन्जेल मात्र त्योभन्दा लामो। - इमेल पठाइएको अभिलेख — ३० दिन, इमेल ठेगानाबिना। |
| Privacy Policy | 6. Keeping and deleting information: the address of a suspended account, the list of deletions (decisions 13 and 19) | खाता हटाएपछि नाम, ठेगाना र लेखेका कुरा नभएको अभिलेख मात्र बढीमा ९० दिन। | खाता मेटाएपछि नाम, ठेगाना र लेखेका कुरा नभएको अभिलेख मात्र बढीमा ९० दिन। - स्थायी रूपमा निलम्बित खाता मेटाइएमा त्यसको इमेल ठेगानाबाट बनेको सुरक्षित कोड — १२ महिना, त्यही ठेगानाबाट फेरि खाता खोल्न नदिन। ठेगाना नै भने राखिँदैन। निलम्बन फिर्ता लिइएमा कोड त्यसअघि नै मेटाइन्छ। - मेटाइएका कुराको सूची, जसमा प्रकार, आन्तरिक नम्बर र मिति मात्र हुन्छ — कम्तीमा ९० दिन र त्योभन्दा पुरानो जगेडा प्रतिलिपि रहुन्जेल। यसमा नाम, ठेगाना वा लेखेका कुरा हुँदैनन्। |
| Privacy Policy | 6. Keeping and deleting information: backups and what happens after a restore (decisions 5 and 13) | - हटाइएका विवरणका जगेडा प्रतिलिपि — स्वचालित प्रतिलिपिमा बढीमा ३० दिन र मेरा आफ्नै गोप्य सङ्केतमा राखिएका प्रतिलिपिमा बढीमा ९० दिन। | - मेटाइएका विवरणका जगेडा प्रतिलिपि — स्वचालित प्रतिलिपिमा बढीमा ३० दिन र मेरा आफ्नै गोप्य सङ्केतमा राखिएका प्रतिलिपिमा बढीमा ९० दिन। काम गर्ने सबैभन्दा नयाँ प्रतिलिपि भने पुरानो भए पनि अर्को नयाँ प्रतिलिपि नजाँचिएसम्म राख्छु। जगेडा प्रतिलिपि फेरि प्रयोग गर्नुपरेमा वेबसाइट खोल्नुअघि मेटाइएका कुराको सूचीअनुसार ती कुरा फेरि मेटाउँछु। |
| Privacy Policy | 6. Keeping and deleting information: statistics (decision 6) | - जम्मा सङ्ख्या मात्र भएको तथ्याङ्क — निश्चित अन्तिम मिति छैन। | - दैनिक जम्मा सङ्ख्या मात्र भएको तथ्याङ्क — २५ महिना। |
| Privacy Policy | 7. Your choices and privacy concerns: the download (decision 10) | प्रोफाइलमा नाम र तस्बिर बदल्न, प्राथमिकता छान्न र **खाता → गोपनीयता** बाट खाताका विवरण डाउनलोड गर्न सक्नुहुन्छ। | प्रोफाइलमा नाम र तस्बिर बदल्न, प्राथमिकता छान्न र **खाता → गोपनीयता** बाट आफ्ना विवरणको प्रतिलिपि डाउनलोड गर्न सक्नुहुन्छ। |
| Terms of Use | 5. Comments and replies: removing and deleting a comment (decisions 16 and 18) | - प्रतिक्रिया सङ्ख्या कृत्रिम रूपमा नबढाउनुहोस्, जानीजानी झुटो उजुरी नदिनुहोस् र प्रतिबन्ध छल्न धेरै खाता प्रयोग नगर्नुहोस्। | - प्रतिक्रिया सङ्ख्या कृत्रिम रूपमा नबढाउनुहोस्, जानीजानी झुटो उजुरी नदिनुहोस् र प्रतिबन्ध छल्न धेरै खाता प्रयोग नगर्नुहोस्।  **मैले टिप्पणी हटाउँदा।** यी नियम उल्लङ्घन गर्ने टिप्पणी म स्थायी रूपमा हटाउन सक्छु। कुनै टिप्पणी स्थायी रूपमा हटाइएमा त्यससँग सम्बन्धित सबै जवाफहरू पनि हटाइनेछन्, जसमा अन्य पाठकहरूले लेखेका जवाफहरू समेत समावेश छन्।  **तपाईंले आफ्नो टिप्पणी मेटाउँदा।** तपाईंले आफ्नो टिप्पणी वा खाता मेटाउँदा अरू पाठकले लेखेका जवाफ रहन्छन्। तपाईंको टिप्पणीको ठाउँमा त्यो अब उपलब्ध नभएको जानकारी देखिन्छ। |
| Terms of Use | 6. Safety, moderation and review: how long a decision can be appealed (decision 7) | हरेक निर्णयमा एक पटक खातामा आएको सूचनाबाट वा साइन इन नगरी **सहायता केन्द्र** मार्फत पुनरवलोकन माग्न सक्नुहुन्छ। | हरेक निर्णयमा एक पटक पुनरवलोकन माग्न सक्नुहुन्छ: निर्णय भएको ९० दिनभित्र वा निर्णय लागू रहुन्जेल, जुन अवधि लामो हुन्छ। खातामा आएको सूचनाबाट वा साइन इन नगरी **सहायता केन्द्र** मार्फत माग्नुहोस्। उचित कारण भए म पुनरवलोकन अनुरोध फेरि खोल्न सक्छु। |
| Terms of Use | 6. Safety, moderation and review: no new account with a suspended address (decisions 14 and 19) | निलम्बित पाठकले पनि साइन इन गर्न, सार्वजनिक रचना पढ्न, आफ्नो डाटा डाउनलोड गर्न र खाता हटाउन सक्छन्। | निलम्बित पाठकले पनि साइन इन गर्न, सार्वजनिक रचना पढ्न, आफ्नो डाटा डाउनलोड गर्न र खाता मेटाउन सक्छन्। स्थायी निलम्बन रहुन्जेल र त्यस्तो खाता मेटाइएको १२ महिनासम्म त्यसको इमेल ठेगानाबाट फेरि खाता खोल्न मिल्दैन। निलम्बन फिर्ता लिइएमा त्यो ठेगाना फेरि प्रयोग गर्न सकिन्छ। |
| Terms of Use | 7. Availability, outside links and your rights: unused accounts (decision 20) | जुनसुकै बेला Gauruh प्रयोग गर्न छोड्न र **खाता → गोपनीयता** बाट खाता हटाउन सक्नुहुन्छ। | जुनसुकै बेला Gauruh प्रयोग गर्न छोड्न र **खाता → गोपनीयता** बाट खाता मेटाउन सक्नुहुन्छ। धेरै समय प्रयोग नगरेकै कारणले खाता मेटाइँदैन। |

Interface, emails and Studio (62 texts):

| Text | Before | Now |
|---|---|---|
| `Reactions.notice` | साइन इन गरेका पाठकले तपाईंको नाम र प्रतिक्रिया देख्न सक्छन्। | साइन इन गरेका पाठकले तपाईंको नाम, तस्बिर र प्रतिक्रिया देख्न सक्छन्। |
| `Account.preferencesTitle` | रोजाइहरू | प्राथमिकताहरू |
| `Account.preferredTheme` | रङ्ग | रङ |
| `Account.exportIntro` | यो साइटले तपाईंको खाताबारे राखेका सबै कुरा JSON फाइलका रूपमा डाउनलोड गर्नुहोस्। | यो साइटले तपाईंको खातासँग राखेका व्यक्तिगत विवरणको प्रतिलिपि डाउनलोड गर्नुहोस्। ZIP फाइलमा तपाईंका विवरण, लेखाइ, प्राथमिकता, अभिलेख र तस्बिर हुन्छन्। के समावेश छैन र किन भन्ने पनि त्यसैमा लेखिएको हुन्छ। |
| `Account.deleteIntro` | यसले तपाईंको खाता र यहाँ लेखेका सबै कुरा सधैँका लागि हटाउँछ। केही हुनुअघि अर्को पृष्ठमा के हट्छ र के रहन्छ देखाइन्छ। | खाता मेटाउँदा तपाईंको प्रोफाइल, टिप्पणी, जवाफ र प्रतिक्रियाहरू स्थायी रूपमा मेटिनेछन्। हाम्रो गोपनीयता नीतिमा उल्लेख गरिएअनुसार केही अभिलेखहरू सीमित अवधिका लागि राखिन सक्छन्। |
| `Account.deleteButton` | मेरो खाता सधैँका लागि मेटाउनुहोस् | मेरो खाता स्थायी रूपमा मेटाउनुहोस् |
| `Account.preferencesHint` | हरेक उपकरणमा तपाईंको खाता यिनै रोजाइमा खुल्छ। | हरेक उपकरणमा तपाईंको खाता यिनै प्राथमिकताअनुसार खुल्छ। |
| `Account.deleteRemoves` | खाता मेटाउँदा यी कुरा हट्छन् | खाता मेटाउँदा यी कुरा मेटिन्छन् |
| `Account.deleteExceptions` | अरू पाठकले लेखेका जवाफ रहन्छन्। तपाईंका सहायता अनुरोध बन्द हुन्छन् र तपाईंको खाताबिना बढीमा १२ महिना रहन्छन्। स्वचालित जगेडा प्रतिलिपि बढीमा ३० दिन रहन सक्छन्। अन्य अपवाद <policy>गोपनीयता नीति</policy> मा हेर्नुहोस्। | अरू पाठकले लेखेका जवाफ रहन्छन्। तपाईंका सहायताका अनुरोध बन्द हुन्छन् र तपाईंको खाताबिना बढीमा १२ महिना रहन्छन्। स्वचालित जगेडा प्रतिलिपि बढीमा ३० दिन र लेखकका आफ्नै गोप्य सङ्केतमा राखिएका प्रतिलिपि सामान्यतया बढीमा ९० दिन रहन सक्छन्। अन्य अपवाद <policy>गोपनीयता नीति</policy> मा हेर्नुहोस्। |
| `Account.notificationsTitle` | सूचना | सूचनाहरू |
| `Account.supportTitle` | सहायताका अनुरोध | सहायताका अनुरोधहरू |
| `Comments.removeConfirmText` | यो फर्काउन सकिँदैन। | यो फर्काउन सकिँदैन। अरू पाठकले लेखेका जवाफ रहन्छन्। |
| `Comments.report` | रिपोर्ट गर्नुहोस् | उजुरी गर्नुहोस् |
| `Comments.reportSend` | रिपोर्ट पठाउनुहोस् | उजुरी पठाउनुहोस् |
| `Comments.reported` | रिपोर्ट गरियो। धन्यवाद। | उजुरी पठाइयो। धन्यवाद। |
| `Comments.gone` |  | यो टिप्पणी अब उपलब्ध छैन। |
| `Legal.privacy6` | विवरण राख्ने र हटाउने | विवरण राख्ने र मेटाउने |
| `Consent.acceptAll` | सबै स्वीकार्छु | सबै स्वीकार गर्नुहोस् |
| `Decision.changed.upheld` | तपाईंको पुनरवलोकन: निर्णय कायम रह्यो | तपाईंको पुनरवलोकन अनुरोध: निर्णय कायम रह्यो |
| `Decision.changed.overturned` | तपाईंको पुनरवलोकन: निर्णय फिर्ता लिइयो | तपाईंको पुनरवलोकन अनुरोध: निर्णय फिर्ता लिइयो |
| `Decision.changed.appealReduced` | तपाईंको पुनरवलोकन: रोक घटाइयो | तपाईंको पुनरवलोकन अनुरोध: रोक घटाइयो |
| `Decision.changed.reopened` | तपाईंको पुनरवलोकन फेरि हेरिँदै छ | तपाईंको पुनरवलोकन अनुरोध फेरि हेरिँदै छ |
| `Decision.appealOnce` | हरेक निर्णयमा एक पटक पुनरवलोकन माग्न सक्नुहुन्छ। Gaurab ले पढेर यहीँ र इमेलमा जवाफ दिनेछन्। | हरेक निर्णयमा एक पटक पुनरवलोकन माग्न सक्नुहुन्छ: ९० दिनभित्र वा निर्णय लागू रहुन्जेल, जुन अवधि लामो हुन्छ। जवाफ यहीँ र इमेलमा आउनेछ। |
| `Decision.appealWaiting` | जवाफ पर्खिँदै। जवाफ यहीँ देखिनेछ। | तपाईंको पुनरवलोकन अनुरोधमाथि निर्णय हुन बाँकी छ। जवाफ यहीँ देखिनेछ। |
| `Decision.appealYours` | तपाईंको अनुरोध | तपाईंको पुनरवलोकन अनुरोध |
| `Decision.reopened` | Gaurab ले यो अनुरोध फेरि हेर्दै छन्। | यो पुनरवलोकन अनुरोध फेरि हेरिँदै छ। |
| `Decision.back` | सूचना | सूचनाहरू |
| `Mail.allNotices` | सबै सूचना हेर्नुहोस् | सबै सूचनाहरू हेर्नुहोस् |
| `Mail.repliesPreferences` | सूचनाका रोजाइ | सूचनाका प्राथमिकताहरू |
| `Mail.appealHow` | हामीबाट गल्ती भयो जस्तो लाग्छ? एक पटक पुनरवलोकन माग्न सक्नुहुन्छ: सूचना खोलेर “पुनरवलोकन माग्नुहोस्” छान्नुहोस्। | हामीबाट गल्ती भयो जस्तो लाग्छ? ९० दिनभित्र वा निर्णय लागू रहुन्जेल, जुन अवधि लामो हुन्छ, एक पटक पुनरवलोकन माग्न सक्नुहुन्छ: सूचना खोलेर “पुनरवलोकन माग्नुहोस्” छान्नुहोस्। |
| `Mail.supportReplyText` | Gaurab ले तपाईंको अनुरोधको जवाफ दिएका छन्। पढ्न र फेरि लेख्न अनुरोध खोल्नुहोस्। | तपाईंको अनुरोधको जवाफ आएको छ। पढ्न र फेरि लेख्न अनुरोध खोल्नुहोस्। |
| `Mail.refusedSubject` |  | Gauruh मा खाता खोल्ने प्रयासबारे |
| `Mail.refusedText` |  | कसैले, सायद तपाईंले नै, यो इमेल ठेगानाबाट खाता खोल्ने प्रयास गर्नुभयो। यस ठेगानाको खाता स्थायी रूपमा निलम्बन गरिएको थियो, त्यसैले नयाँ खाता बनाइएन। |
| `Mail.refusedHelp` |  | निलम्बन गल्तीले भएको जस्तो लाग्छ भने सहायता केन्द्रमार्फत पुनरवलोकन माग्न सक्नुहुन्छ। सार्वजनिक रचना खाता नखोली पढ्न सक्नुहुन्छ। |
| `Mail.refusedNotYou` |  | यो प्रयास तपाईंले गर्नुभएको होइन भने केही गर्नुपर्दैन। |
| `Mail.refusedButton` |  | सहायता केन्द्र खोल्नुहोस् |
| `Terms.waiting` | अद्यावधिक सर्त तपाईंको स्वीकृति पर्खिरहेका छन्। | अद्यावधिक सर्तहरू स्वीकार गर्न बाँकी छ। |
| `Notifications.appealWaiting` | तपाईंको पुनरवलोकनले जवाफ पर्खिरहेको छ। | तपाईंको पुनरवलोकन अनुरोधमाथि निर्णय हुन बाँकी छ। |
| `Notifications.allRead` | सबै पढिसकियो। | सबै सूचनाहरू पढिसक्नुभयो। |
| `Notifications.older` | पुराना सूचना | पुराना सूचनाहरू |
| `Notifications.newest` | नयाँ सूचना | नयाँ सूचनाहरू |
| `Notifications.back` | सूचना | सूचनाहरू |
| `Stop.preferences` | सूचनाका रोजाइ | सूचनाका प्राथमिकताहरू |
| `Support.category.concern` | सुरक्षासम्बन्धी जानकारी | समस्याबारे जानकारी दिनुहोस् |
| `Support.category.feedback` | प्रतिक्रिया र सुझाव | सुझाव र विचार |
| `Support.mine` | सहायताका अनुरोध | सहायताका अनुरोधहरू |
| `Export.title` |  | Gauruh मा रहेका तपाईंका व्यक्तिगत विवरणको प्रतिलिपि |
| `Export.made` |  | तयार गरिएको मिति: {date} |
| `Export.files` |  | यस फाइलमा के छ |
| `Export.data` |  | account-data.json: तपाईंको खाता र प्रोफाइल, उमेरको पुष्टि, प्राथमिकता, टिप्पणी, जवाफ, प्रतिक्रिया, पठाएका उजुरी, सूचना, निर्णय र पुनरवलोकन अनुरोध, स्वीकार गरेका सर्त, सुरक्षित रचनामा पहुँच र सहायताका अनुरोध। यो जुनसुकै टेक्स्ट एडिटरमा खुल्छ। |
| `Export.pictures` |  | pictures: तपाईंको प्रोफाइल तस्बिर र सहायताका अनुरोधमा रहेका तस्बिर। |
| `Export.missing` |  | यी तस्बिर यसपटक राख्न सकिएन। पछि फेरि प्रयास गर्नुहोस् वा सहायता केन्द्रमार्फत माग्नुहोस्: |
| `Export.noPictures` |  | कुनै तस्बिर छैन। |
| `Export.notTitle` |  | के समावेश छैन र किन |
| `Export.not.reporters` |  | तपाईंले लेखेका कुराबारे अरू पाठकले उजुरी गरे कि गरेनन् र कसले गरे: उजुरी गर्नेको सुरक्षाका लागि। |
| `Export.not.safety` |  | असामान्य गतिविधिका सङ्केत र साइटका सुरक्षासम्बन्धी अभिलेख: ती देखाउँदा सुरक्षा व्यवस्था छल्न सजिलो हुन्छ। |
| `Export.not.signIns` |  | साइन इन सेवाले राख्ने प्राविधिक अभिलेख (समय, नेटवर्क ठेगाना, ब्राउजर)। हेर्न चाहनुहुन्छ भने सहायता केन्द्रमार्फत माग्नुहोस्। |
| `Export.not.contact` |  | सम्पर्क फारामबाट पठाएका सन्देश: ती लेखकको इमेलमा हुन्छन्, साइटमा होइन। सहायता केन्द्रमार्फत माग्नुहोस्। |
| `Export.not.statistics` |  | आगन्तुकसम्बन्धी तथ्याङ्क: ती तपाईंको खातासँग जोडिएका हुँदैनन्, त्यसैले खाताबाट भेट्टाउन सकिँदैन। |
| `Export.not.secrets` |  | तपाईंको पासवर्ड र पहुँच कुञ्जी: साइटले तिनको पढ्न नसकिने रूप मात्र राख्छ। |
| `Export.not.backups` |  | जगेडा प्रतिलिपि: तिनमा यिनै विवरणका पुराना अवस्था हुन्छन् र ती सीमित अवधिपछि मेटिन्छन्। |
| `Export.more` |  | केही छुटेको लागेमा वा सच्याउनुपर्ने भए सहायता केन्द्रमार्फत लेख्नुहोस्: {address} |

## 4. Policy discrepancies

No known contradiction between the site and the policies is left. 23 were found and corrected
(`docs/status/2026-12-30-consistency-audit.md`, sections 10 and 11). What remains:

- **Nothing of migrations 17 to 30 works on your real project yet.** Until they are applied the site there keeps its earlier behaviour.
- **The recovery test with a real database dump runs on GitHub only.** It was changed for decision 13 and has not run since, because nothing may be pushed. The parts were tested on the laptop (section 16).
- **After a recovery, decisions, opt-outs and accepted Terms made after the backup are lost.** The runbook says so. Deletions are not lost, except those of the last day if the old database is gone completely.
- **Pictures of readers and of help requests are in no backup.** After a complete loss readers see a letter and can upload again.
- **The mark of a suspended address** does not see that `name+1@…` and `name@…` can be the same mailbox. It stays off until the legal answer.
- **While a restored database is closed**, the sign-in service of the new project still answers by itself. The site must not point to it before it is opened.
- **Somebody who writes to the sign-in service directly**, without the website, can register without confirming the age. No confirmation is then recorded, and none is invented.
- **An account that was never confirmed is never removed** (owner decision E1).
- **The list of support requests in the account shows the newest 200.**
- **Not measured:** the reaction time of pages with real readers (INP), and everything that needs real devices, screen readers or the hosting.

## 5. Questions for a professional

| Question | Number in `docs/plans/policy-corrections.md` |
|---|---|
| Which laws apply. The Australian Privacy Act has an exemption for small businesses (turnover of 3 million dollars or less), with exceptions; readers in Europe, the United Kingdom or Nepal may bring other rules | 1, 4 |
| Countries of the providers in the policy (Australian Privacy Principle 1.4(f) and (g)), and contracts with the providers | 6, 13 |
| Age. Is 13 with a box enough? Is a site with comments and reactions an “age-restricted social media platform” in Australia (16 years, since 10 December 2025)? eSafety expects every service to assess itself, and to presume “yes” when it is unsure whether interaction is a significant purpose | 1, 15 |
| Time for answering privacy requests: about 30 days in Australia as a guide, one month in the EU. Are 7, 14 and 21 days early enough? | 9, 16 |
| The mark of a suspended address for 12 months after the deletion | 14 |
| A comment hidden automatically after a serious report: does the rule about automated decisions (Australian Privacy Principle 1.7) apply, and must the policy say more? | 19 (new) |
| Reply emails switched on by default | 3 |
| Acceptance of the Terms: enough notice and evidence; consumer rights; the Terms have no limit of liability | 2, 20 (new) |
| Kept words of comments, reports and requests: basis, exceptions, disputes | 4, 5, 10, 11, 18 |
| Is a form enough, or must a name and an address be shown? | 7 |
| Permission for comments, and the clause about AI | 8 |
| Accounts that are never used | 12 |
| Codes from network addresses without consent | 17 |
| How often to ask again about statistics: 12 months here; the British authority recommends six | 21 (new) |

## 6. Migrations

All of 17 to 30 are prepared and none is applied. They must be applied in this order, by the owner, after a Backup, with
another Backup afterwards. Checksums and reviews: `docs/security/migrations-21-26-review.md` and
`docs/security/migrations-27-30-review.md`.

| Migration | For | Needs first |
|---|---|---|
| 17 home favourites | The author’s favourites on the home page | 16 |
| 18 work completion | Finished works | 17 |
| 19 one reaction | One reaction per reader and work | 18 |
| 20 reaction names | Who reacted, with pictures | 19 |
| 21 reader messages | Notifications, emails waiting, the regular job | 20 |
| 22 policies and Terms | Versions, acceptance | 21 |
| 23 countries and devices | Daily totals | 22 |
| 24 moderation | Reports, signs, five levels, appeals | 23 |
| 25 support | Requests, numbers, pictures, limits | 24 |
| 26 retention | Deletion of old records, switched off | 25 |
| 27 age and left threads | Decisions 12, 16, 18 | 26 |
| 28 addresses kept back | Decisions 14, 19; off without its key | 27 |
| 29 recovery | Decisions 5, 13 | 28 |
| 30 periods | Decisions 4, 6, 8, 9, 10, 15 | 29 |

## 7. Tests

| Check | Passed | Failed | Not run or skipped |
|---|---|---|---|
| Types, code rules, formatting | all | 0 | 0 |
| Unit tests (116 files) | 1,076 | 0 | 0 |
| Database rules, migrations 1 to 30 on an empty database | 1,601 | 0 | 0 |
| Signed-in, Chromium, all files | 300 | 0 | 5 skipped |
| Public, Chromium, computer | 217 | 1 (corrected) | 8 skipped |
| Public, Chromium, phone | 196 | 1 (corrected) and 1 open | 28 skipped |
| Public, Firefox | 185 | 4 open | 37 skipped |
| Public, WebKit | 142 | 47 open | 37 skipped |
| Signed-in, Firefox, 9 files | 50 | 1 (corrected) and 1 open | 6 not run |
| Signed-in, WebKit, 9 files | 6 | 8 open | the rest: **run stopped** |

- **Corrected:** three failures were faults of the tests, not of the site. One Chromium test, on both sizes, looked for the
  Nepali button's earlier words (decision 1). One new comments test did not wait for its own delayed scripts. Both pass now in
  Chromium; the second was not repeated in Firefox.
- **Skipped** tests are meant for another kind of device or browser, or make pictures only.
- After the full Chromium run one line under the reactions was reworded; the tests for reactions and comments ran again and pass.
- **Open, new: OI-S26.** The tab of a missing page once said only "Gauruh" instead of "Page not found | Gauruh". It did not happen
  again in 140 more loads. The cause is not known; that code has not changed in this round.
- **Not tested:** real phones, Safari on an iPhone, screen readers, real email, the hosting, and everything on GitHub.

## 8. Browsers

Compared with the version before this round (`0c6be8b`), built and run on the same laptop:

| | Now | The version before |
|---|---|---|
| Firefox: the test browser crashes during accessibility scans or page loads (the same 5 tests, 3 times each) | 5 crashes in 15 tries | 4 crashes in 15 tries |
| WebKit: the tests that still fail with one minute of patience | 8, besides the Tab key | the same ones, 9 of 9 |

**Firefox.** Every public failure is a crash of the test browser itself (findings 7, 11, 12 and 13). They move from page to page:
the Help page crashed in 4 of 4 tries now and in 1 of 3 before; the policies crashed in 2 of 3 tries before and passed in their one try now.
The same scans in Chromium find nothing wrong on these pages. **Open, not passed.** One signed-in test also failed: signing in took longer than 5 seconds;
the page still said "Signing in…". The same test passes in Chromium. It was not repeated, so I cannot say that it was only slowness, and
the 6 tests after it did not run.

**WebKit on Windows, public.** 16 of the 47 are the Tab key, which skips links in this browser on Windows (known). The other 31
come from scripts that start late (OI-S25); with one minute of patience 26 of 35 repeated tests pass. The rest fail on the version before
as well. **No sign of a new fault, but open, not passed.**

**WebKit on Windows, signed-in.** The laptop ran low on memory and the run was stopped after 14 tests: 6 had passed, 8 had reached their
time limit (up to 2½ minutes each) or found a form not ready. On 28 December 53 of 55 such tests passed. **Whether this is only the
laptop's lack of memory is not proven.** The run on GitHub has to answer it before Phase 7 is accepted.

## 9. Performance

Measured in Chromium with the finished build; no limit was raised.

| Page | Script (limit 164,352 B) | Room left |
|---|---|---|
| A work | 163,312 B | 1,040 B |
| A chapter | 163,339 B | 1,013 B |
| Home and lists | 159,938 B | 4,414 B |
| Search | 160,227 B | 4,125 B |

The manga reader has its own script (180,308 B in total, as an accepted reader page). The largest picture or text appears after 1.7 to 2.5
seconds in the slowed-down test (limit 2.5). Twice, while the laptop was busy with something else, it took 2.7 and 2.9 seconds; in the full
run after that every page stayed within the limit. **There is little room on both**, so the next addition to reading pages needs a look at this first.

## 10. Pictures before and now

They show invented readers and works, so they are not in this public project. They are in the owner's evidence folder,
under *P7-8 B 20 decisions and audit 2026-12-30 (fabricated data)*: `review.html` with 12 before-and-now sheets, and 198
single pages (phone, tablet and computer, light and dark, English and Nepali). No page was wider than its screen.

## 11. Privacy and deletion

Tried with invented readers, in the database and in the browser:

- Deleting an account removes the profile, picture, comments, reactions, notices, accepted Terms and access at once, and
  signs out everywhere. Replies of others stay under the neutral sentence, without a name. The help requests close, without
  a sender.
- A reader who does not accept new Terms can still download their data and delete their account.
- The download holds only one's own records. What is left out is named with the reason in its README.
- A suspended address gets the same answer as every other one. The mark that is kept is a code, not the address.
- The reaction list never names earlier reactions, and is closed on protected works to readers without access.
- Every period was tried with a moved clock: just before its end a record stays, after it the record goes, and an open case
  keeps what it needs. **On the real project deletion is off.**
- No new cookie, no tracking, no fingerprint of a device, and no new information about readers except the time of the age
  confirmation (decision 12) and the switched-off mark (decision 19).

## 12. Recovery from a backup

**On the laptop (30 December), with a real copy of the test database's files:** a copy was made; afterwards a reader
deleted their account, another one a comment and a reaction. The copy was started again and all of it was back. Then:

| Step | Result |
|---|---|
| The recovery script on an open database | Refused |
| The restored database after closing | Every visitor and reader is refused |
| A damaged list | Refused; nothing changed; still closed |
| The newest list | 1 account, 1 comment and 1 reaction had come back and were deleted again; the other reader and their reply stayed; opened |
| The same once more | Nothing left to delete, no harm |
| The original database | Unchanged |

The list held only kinds, numbers and times: no name, address or text (searched). 42 database tests cover the same rules.

**Not yet run:** the test with a real dump, encryption and restore on GitHub (`backup-restore-test.yml`). It was extended for this
and runs with the next push you allow. Because the backups changed, the rehearsal of 13 December with hosted data has to be
repeated before the launch, as you decided then. No real backup was opened, changed or deleted.

## 13. What has to be set up outside the site

| What | For | Before launch? |
|---|---|---|
| Hosting with its settings: keys, address and country headers, logs for 90 days at most and without the query part of three addresses | Statistics, limits, logs | Yes |
| Migrations 17 to 30, by you, between two Backups | Most of the new functions | Yes |
| Email provider and domain; the three account emails in the login service | Contact, notices, confirmation | Yes |
| A scheduler that calls the regular job every minute | Grouped emails, end of restrictions told, cleaning | Yes |
| Switching on the deletion of old records, after looking at the numbers | Every period of section 6 | Yes |
| The first nightly Backup after migration 29 | List of deletions, warnings | Yes |
| The key for the marks of addresses | Decisions 14 and 19 | Off until the advice. Before launch: switch it on, or take the two sentences out |
| Publishing the first version of both policies on the day of the launch | Dates, versions | Yes |
| Checks on real devices: iPhone, screen readers, an ordinary Firefox | Open findings | Yes |

## 14. Independent review

Claude built and checked this itself; that is not an independent review. Recommended before migrations 17 to 30 are applied:

- **Codex Desktop** (your independent reviewer): the two security reviews of the migrations, with a look at who may
  call each function, the rules for what stays after a deletion, and `reconcile-deletions.sh`.
- **A native reader of Nepali** other than Claude: the policies and the emails.
- **A professional:** the questions of section 5.

## 15. Ready for GitHub?

**Ready to be pushed when you allow it, but expect red checks.** Everything is in local commits on `design/p7-author-studio`.

- Before the push: a successful Backup less than 24 hours old (the last one checked was 29 December, 03:07 UTC, so a new one is needed),
  artifact storage below 300 MB (57.2 MB at the last look), and `scripts/ci/push-check.sh`.
- Expected to fail: Firefox, by the known crashes. To be watched: the signed-in WebKit tests, OI-S26, and the time limits of the moderation tests.
- Runs for the first time there: the database checks with migrations 27 to 30 on the real Supabase image, and the changed recovery test
  with a real dump.

## 16. What is missing for the acceptance of Phase 7

- **Your review** of the design, the wording and the pictures (P7-8 B). Only you can accept.
- **Your permission to push**, so that GitHub runs all checks on the final work.
- **The checks on GitHub**, among them the recovery test and Firefox and WebKit on other computers than this one.
- **Your answer to the open browser findings** (Firefox 7, 11, 12, 13; WebKit on Windows): repair, or accept as known limits.
- **The cover proportions** of the home page (4:3 for this review) and the text of the About page, which is still a placeholder.
- E4, your reading of the Nepali and English words Claude chose.

## 17. Phase 8

Not begun, and it may only begin after you have accepted Phase 7. Prepared for it: the migrations with their reviews, the list
of settings (hosting, email, scheduler, keys), the runbooks for backups, recovery and the regular job, and the maintenance
checklist. Before the launch it needs: the settings of the list above, migrations 17 to 30 between two Backups, a repeated
recovery rehearsal, the professional answers, checks on real devices, your explicit permission to deploy, and the first
published version of both policies.
