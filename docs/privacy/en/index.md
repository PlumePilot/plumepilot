---
layout: default
title: "PlumePilot Privacy Policy"
---

# PlumePilot Privacy Policy

[Versione italiana](../)

Last updated: 14 December 2026.

## 1. Controller and contact details

PlumePilot is a free and open-source project.

Privacy contact: [plumepilot@gmail.com](mailto:plumepilot@gmail.com).

## 2. Purpose of PlumePilot

PlumePilot is an independent extension that adds local tools for accessing, organising and studying Pegaso, Mercatorum and San Raffaele courses that the user is already authorised to access.

PlumePilot is not affiliated with, endorsed by or distributed by Multiversity or the supported universities.

## 3. Information processed

When required by features selected by the user, PlumePilot may read and process:

- course structure, lessons, chapters, percentages and activity status;
- questions, answers and the status of self-assessment Tests and Objectives;
- links to course materials, images and other resources already available to the user;
- information displayed in the online exams section, such as course, date, grade, result, examination-board status and any reason communicated by the platform;
- preferences and interactions with the extension's controls;
- local data relating to Achievements, EXP and cosmetic rewards.

PlumePilot does not directly request the user's name, email address, student ID or payment information. Any personal information contained in content from supported platforms is processed only within the browser to provide the requested features.

## 4. Authentication and requests to supported platforms

For features that require a signed-in session, PlumePilot can use the authorisation header already used by the page. It holds the token in memory in the supported page context and uses it for HTTPS requests to the current platform's service.

PlumePilot does not save the token in extension storage, include it in exports, record it in logs or send it to the developer. It discards the token when the page closes or reloads, on observable context or session retirement, or after 15 minutes without valid activity that renews its retention. The provider determines session validity. PlumePilot can observe only the context changes, logout signals and rejections made visible to the page.

Requests may include reading course structure, activities and test sources, as well as completing Tests or Objectives when expressly enabled by the user.

## 5. Examination-board monitoring

When the user enables examination-board monitoring, PlumePilot makes explicit periodic reads of the platform's exam service from a supported tab with a session available. It keeps selected fields shown to the user, snapshots needed to detect changes and notification state. Changes can trigger badges and a sound alert according to the user's preferences.

History is scoped to the platform and the normal, private or container browsing context where supported. History in normal profiles and containers can survive logout. It can therefore remain visible after an account change in the same browsing context. Private records are held in memory and cleared at the end of private browsing or the browser session. The user can delete exam data from the menu. PlumePilot does not change examination records held by the provider or send them to the developer.

## 6. PDF, EPUB and HTML materials

When the user starts an export, PlumePilot downloads only materials and images already accessible through the account on the current platform. Processing and file generation take place locally in the browser.

PlumePilot does not upload generated documents to its own servers or to third-party servers.

## 7. Data stored locally

Persistent extension storage in the browser profile can hold preferences, autoplay limit settings and state, Achievement data, EXP, rewards and records used to avoid duplicate rewards. It also holds non-private exam history as described in section 5. These records can remain in the profile until the user deletes them or uninstalls PlumePilot.

Data needed to prepare an export, such as material references and test content, can be held temporarily in the browser's extension-only session memory. The state is removed after verified completion or cancellation. If the outcome is uncertain, temporary state can remain until cleanup is verified or the browser session ends. Files the user has already saved remain at the chosen destination.

PlumePilot can reuse read-only data such as course structure, metadata and material references from volatile page caches. Reuse is limited to the active context and to valid data. Reloading or closing the page and observable context or session changes invalidate the relevant caches.

## 8. Recipients and external services

PlumePilot communicates only with services required by its declared features:

- Multiversity services hosted on `*.pegaso.multiversity.click`, `*.mercatorum.multiversity.click` and `*.utsr.multiversity.click`, used for courses, activities and exams;
- CloudFront and Amazon S3 resources authorised in the extension package and used by the platform to provide course materials and images.

PlumePilot has no developer-operated servers. The developer does not receive data processed by the extension.

## 9. No tracking or data monetisation

PlumePilot does not use:

- remote analytics or telemetry;
- advertising;
- profiling;
- fingerprinting;
- the sale or commercial sharing of data;
- affiliate systems inserted into visited pages.

Donations to the project are voluntary and do not unlock features or result in different data processing.

## 10. Deletion

The user can:

- use **Delete exam data** to remove examination-board history, badges and temporary data for the current browsing context;
- reset Achievements to remove Achievements, EXP and rewards;
- uninstall PlumePilot to request that the browser remove the local storage associated with the extension.

Local deletion does not modify data stored by the current platform.

## 11. Security

PlumePilot limits permissions and accessible domains to those required, uses HTTPS connections and does not execute remote code. No system can guarantee absolute security; vulnerabilities can be reported privately to [plumepilot@gmail.com](mailto:plumepilot@gmail.com).

## 12. Changes to this policy

This policy will be updated when the extension's features or data-processing practices change substantially. The latest update date will always be shown at the beginning of this page.

For questions about this policy or local data processing, contact [plumepilot@gmail.com](mailto:plumepilot@gmail.com).

## Documentation hosting

PlumePilot's documentation and privacy policy are hosted through GitHub Pages. When these pages are visited, GitHub may process technical information such as the visitor's IP address under its own privacy policy and for security purposes. This processing is separate from the operation of the PlumePilot extension.

## Limited Use compliance

PlumePilot uses processed information exclusively to provide visible, user-requested features, in accordance with the Chrome Web Store User Data Policy, including its Limited Use requirements.

Data is not used or transferred for personalised advertising, profiling, credit assessment or sale to third parties. The developer does not receive and cannot read data processed by the extension. PlumePilot does not transfer it to parties other than the services technically required to provide the requested features.
