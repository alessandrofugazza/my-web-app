# my-web-app

## Navigation

Organization contains To-do, Notebook, Life, and Warehouse; Extra contains
Background Music, Books, Recovery, and Extension Data. The gear opens Settings.
The sign-in status appears next to the gear; Settings shows the signed-in
account and offers logout. Sign in from Home when signed out.
Notebook keeps its existing `/note-keeping` address and links.

## Home

When signed in, the Home page shows a Dailies checklist that references other
parts of the website: the number of tasks left in the To-do page's ongoing and
daily lists (the plan is to clear both), followed by the next entry to complete
in Life's Priorities, Effort, Menial, and No hurry actions, then Training,
Decisions, Ideas, Think through, Explore, Proposals, Practical projects, and Things to
check out. The next entry is the one with the lowest priority rating (1 before
5), with unrated entries last and older entries first on ties; on-hold entries
are skipped. Completed sections show Done. Each row links to its section, and
rows with a next entry open it directly where supported.
Daily checkboxes are saved to the account for the local calendar day and reset
the next day. They track the group only; they do not complete or delete its
tasks or entries. Empty groups are automatically checked while empty.
Run `supabase/migrations/20261208110000_daily_completions.sql` after the planner
settings and cycles migration to enable the checkboxes.

Run `supabase/migrations/20261208090000_weekly_completions.sql`, then
`supabase/migrations/20261208100000_planner_settings_and_cycles.sql` in the Supabase
SQL editor to enable the Home planner and its settings. The second migration
preserves existing weekly completions and converts their weeks into cycles.
Weeklies schedules doing all non-held Try again and Follow up entries,
reviewing all Daily tasks (including completed tasks), reviewing all on-hold entries across Life and Notebook
(topics and subtopics), reviewing every Life subsection (including each
To do section), reviewing the entire Lists section, and reviewing each Notebook
project separately. A project review counts the project itself plus all
entries across its subsections, so projects with no entries are still included.
Reviews include held and completed entries; Lists counts lists plus their items,
and Protocols counts protocols plus their rules. Doing Try again and reviewing
Try again are separate weekly groups.
The on-hold review links to a read-only page collecting held Life entries,
Notebook topics, and subtopics with their details and links to their original
sections. It counts as one task in the weekly workload whenever entries are on
hold, rather than one task per entry. If none are on hold, it needs no work.

Settings contains three reorderable lists: Dailies, To do weekly, and Review
weekly. Drag a group's handle or use the Up/Down buttons, then save priorities to your account. Dailies
display in that order. All weekly actions take precedence over reviews; within
each list, higher-ranked unfinished groups get earlier workdays. New projects
are appended to the review list. Tags in Settings identify groups with a
corresponding daily, weekly action, or weekly review. These group priorities do not change the
priority ratings used to pick individual daily entries.

The planner balances contiguous priority-ordered groups by entry count. A group
is never split, so an unusually large subsection can make one day heavier.
It rebalances unfinished groups across today through the cycle's end when
opened, when the browser regains focus, at local midnight, or with Refresh
planner. Empty groups need no work. Check off a group only once the entire group
is finished; completion is saved to your account and remains done despite count
changes or renaming a project.
The entry count recorded when a group is finished counts toward that day's load,
so finishing a review does not simply refill today with more weekly work.

Use **Skip today and shift one day** when you cannot do today's plan. After
confirmation, today's dailies are hidden without creating a doubled catch-up
list, and unfinished weekly work is spread over tomorrow through a cycle end
extended by one day. Completed groups stay done. A date can only be skipped once,
even from multiple tabs. Higher-priority unfinished groups stay at the front
after repeated skips; skipping every day still means no work can be completed.
Skipping does not mark, delete, or duplicate the underlying entries.

The first cycle is Monday through Sunday in local time. Each new cycle starts
the day after the previous cycle ends and lasts seven days unless extended.
Thus, after a skip, completions do not reset on Monday: they reset when the
extended cycle ends. A new cycle starts a fresh checklist. On-hold review rows
link to each affected area.

## Search

Use the search field in the navigation bar to find text in saved and synced entries,
including To-do tasks and subtasks, Life actions, decisions, ideas and back-of-my-mind entries, Notebook, Books,
Warehouse, and Extension Data. Matching is case-insensitive; built-in reference
content is not searched. Suggestions appear as you type; open the full search
to see all results. Link fields and HTTP(S) or `www.` URLs in text are excluded
from matching by default; enable **Include links** under Advanced settings on
the full search page to search them. Results link directly to supported entries or to their
containing page or section otherwise. Windows topic results use the last synced
snapshot. Results update as you type. A warning identifies any areas that could
not be searched, so results may be incomplete. Search reads entries in batches and relies on
the existing Supabase permissions and migrations for each area.

## Site map

Every page shows a footer with a Site map link. The site map lists the whole
website structure as nested lists: pages, their subsections, and deeper
subsections. Entries with their own address link directly to that page or
section.

## Life

Run `supabase/migrations/20261206160000_life_todos.sql` followed by
`supabase/migrations/20261206170000_life_todo_sections.sql` and
`supabase/migrations/20261206190000_life_todo_comments.sql` and
`supabase/migrations/20261206200000_life_todo_priorities.sql` and
`supabase/migrations/20261206210000_life_decisions.sql` and
`supabase/migrations/20261206220000_life_ideas.sql` and
`supabase/migrations/20261206230000_life_idea_tags.sql` and
`supabase/migrations/20261207000000_life_back_of_mind.sql` and
`supabase/migrations/20261207010000_life_keep_in_mind.sql` and
`supabase/migrations/20261208010000_life_think_through.sql` and
`supabase/migrations/20261208020000_life_explore.sql` and
`supabase/migrations/20261208030000_life_follow_up.sql` and
`supabase/migrations/20261208040000_life_try_again.sql` and
`supabase/migrations/20261208050000_life_proposals.sql` and
`supabase/migrations/20261208060000_life_training.sql` and
`supabase/migrations/20261208070000_life_keep_in_mind_on_hold.sql` and
`supabase/migrations/20261208080000_life_practical_projects.sql` in the Supabase SQL
editor before using Life. The section grid starts with To do; these actions are
private to the signed-in account and separate from the existing To-do page.
Within To do, Effort, Menial, No hurry, and Priorities each have their own section. Add an
action in its section. Existing actions with a classification are placed in the
matching section; those without one appear in Unsorted. Add, edit, complete,
reopen, or delete actions, with an optional comment, an optional priority rating
from 1 to 5, and independent priority and on-hold flags. The Priorities section
is separate from the priority flag and does not automatically collect flagged actions.
The Decisions section holds separate entries with a title, optional comment and
priority (1 to 5), and an on-hold toggle. Add, edit, or delete decisions.
Ideas has the same fields and controls for things to realize in the future;
ideas and decisions are stored separately. Ideas can have multiple optional
tags. Create and assign tags while adding or editing an idea; newly created tags
are saved immediately even if the idea is not saved. Use Manage idea tags to
rename or delete tags. Remove a tag from all ideas before deleting it.
Back of my mind holds separate entries with a title, optional comment and
priority (1 to 5), and an on-hold toggle; add, edit, or delete them.
Keep in mind holds separate entries with a title, an optional comment, and an
on-hold toggle; add, edit, or delete them.
Think through holds separate entries for things to reason about, with a title,
optional comment and priority (1 to 5), and an on-hold toggle.
Explore holds separate entries for things to explore, with the same fields and
controls as Think through; the two are stored separately.
Follow up and Try again each hold separate entries with a title, an optional
comment, and an on-hold toggle.
Proposals and Training each hold separate entries with a title, optional
comment and priority (1 to 5), and an on-hold toggle.
Practical projects holds separate entries with the same fields and controls as
Proposals and Training.
The **Things to check out** section (moved from Notebook) is separate from
topics. Run `supabase/migrations/20261207020000_check_out_optional_category.sql`
and `supabase/migrations/20261207030000_check_out_on_hold.sql` to make its
category optional and add the on-hold toggle. Add entries with a title and
optional category, priority (1–5), details, HTTP(S) link, and an on-hold
toggle. Create, rename, and delete its own
categories; assigned categories cannot be deleted. Entries remain until
deleted. These entries are separate from each topic's things-to-check-out list
in Notebook.

## Notebook

Run `supabase/migrations/20261205140000_windows_topic_workspace.sql` and then
`supabase/migrations/20261205150000_note_keeping_buffer.sql` and
`supabase/migrations/20261205160000_website_note_topics.sql` and
`supabase/migrations/20261205170000_topic_resources.sql` and
`supabase/migrations/20261205180000_note_topic_classification.sql` and
`supabase/migrations/20261205190000_create_classified_website_topic.sql` and
`supabase/migrations/20261205200000_topic_relevance_and_hold.sql` and
`supabase/migrations/20261205210000_create_topic_with_status.sql` and
`supabase/migrations/20261205220000_rename_website_note_topics.sql` and
`supabase/migrations/20261205230000_topic_subtopics.sql` and
`supabase/migrations/20261206000000_delete_website_note_topics.sql` and
`supabase/migrations/20261206010000_topic_workspace_counts.sql` and
`supabase/migrations/20261206020000_windows_topic_deletion.sql` and
`supabase/migrations/20261206030000_windows_topic_detachment.sql` and
`supabase/migrations/20261206040000_things_to_check_out.sql` and
`supabase/migrations/20261206050000_topic_check_out.sql` and
`supabase/migrations/20261206060000_resource_up_next.sql` and
`supabase/migrations/20261206070000_remove_buffer_sorting.sql` and
`supabase/migrations/20261206180000_topic_resource_sources.sql` once in
the Supabase SQL editor. Create website-only topics on the Notebook page;
they have the same workspace as Windows topics, but
do not appear in the Windows app. To see Windows topics, sign in with the same account used by the Windows app
and sync the Windows app first. Topics found in the last synced Windows snapshot
are marked with a computer icon; this does not guarantee they still exist in
the app if the snapshot is stale. Notebook displays the cloud snapshot,
including topic notes, details, browser data, and activity, read-only. Refresh
to pick up later Windows syncs. The Windows app's existing snapshot tables and
permissions are required.
Website topic names can be edited on the page. Rename Windows topics in the
Windows app and sync to update them here. Website topics can also be deleted
after reviewing their saved contents; their workspace and topic details are
permanently deleted. Windows topics can also be deleted here: their cloud
snapshot and website workspace are removed, while shared-buffer notes are kept
and detached. Install the updated Windows app on every computer and load cloud
data before saving. Confirming the load permanently removes the topic and its
local notes, saved tabs, and history, including unsynced changes. Active topics
must be finished first, and at least one Windows topic must remain.
The website topic creation form is collapsed by default; expand it using
Add topic.
Topics are listed alphabetically by default, regardless of Windows app priority.
Sort by relevance, high to low or low to high, for both Windows-associated and
other topics. Unrated topics appear last, with ties sorted alphabetically.
Use **Manage categories and tags** within Topics to manage account-private
categories and tags. Each Windows or website
topic can have one optional category and multiple tags. An assigned category or
tag cannot be deleted until it is removed from every topic. New categories and
tags can also be added and assigned while creating a website topic. When editing
an existing topic, save its topic details to apply changes.
The topic list shows saved categories and tags and can be filtered by category,
tag, name, and Windows association together, including topics without a category
or tags. Windows association is based on the last synced snapshot.
Clear filters resets all of these filters together without changing the sort order.
Above the list, a warning counts all topics without a Windows association that
have no saved relevance rating, regardless of the active filters.
Topic previews show icons and counts for subtopics, Learn, resources, and
things to check out; the
notepad icon shows 1 when it contains text and 0 when it is empty.
The selected topic's navigation list jumps to its subsections, whose headings show
the corresponding icons. For a Windows topic,
the information icon opens its ID and read-only Windows data.
Comments support pasted web links, including linked text copied from a web page.
Copied links are stored as `[label](https://...)`; plain HTTP(S) URLs also become
clickable. Link previews are available while editing, and links open in a new tab.
Multiline comments appear in an indented block with the label above the text.
Each topic can also have a relevance from 1 to 5 and an on-hold status with an
optional reason, including when creating a website topic. The reason is retained
when the hold is turned off.
Each topic also has a separate subtopics-to-learn list, with optional priority
(1–5), comment, and on-hold status with an optional reason. Hold reasons are
retained when the hold is turned off.
Each topic also has its own things-to-check-out list with a title and optional
comment and HTTP(S) link. These entries are separate from the Life page's
Things to check out section and are deleted with the topic.
Use the icon grid to switch between Notebook sections; Topics is shown first.
Drafts and filters are retained when switching sections, and the grid indicates
unsaved changes, load errors, and notes in the buffer.
The notes buffer tile is outlined when it contains notes.

The notes buffer is shared across topics. Add, edit, or delete notes, with an
optional comment on each note.
Previously buffered topic entries retain their original topic information.
Notepad changes require saving. Workspaces
are private to the signed-in user and follow the Windows topic's stable ID,
including after a rename. After a Windows topic is removed in the updated
Windows app and saved to the cloud, it remains on the website without the
Windows icon, and its website workspace is preserved. The removal is offered
for loading on other updated Windows computers. Deletions made before the app
was updated cannot be inferred automatically; use **Remove Windows association**
on a topic to repair its stale snapshot while keeping its website workspace.
This also removes its cloud Windows data and prompts other updated computers
to remove their local copies. Deleting the topic on the website also deletes
its workspace. Website workspaces
are not synchronized into the Windows application. Successful saves,
deletions, and refreshes show a confirmation toast; errors remain visible.
Resources have a title, optional comment, relevance (1–5), HTTP(S) link, quote,
and source. Each topic has its own editable source list; add sources directly
while entering or editing a resource. Removing a source from the list preserves
its name on existing entries. Less important resources have their own subsection
without a relevance rating. The resource count includes both lists.
Mark one resource per topic as **Up next**; selecting another replaces it.
Only regular resources can be marked **Up next**. You can clear the selection.
Deleting the resource also clears it. This selection is saved privately to your account.
Added and last-edited times are shown; editing history for older entries is not
available. Resource details remain with previously buffered entries.

## To-do list

Run `supabase/migrations/20261202030000_todo_tasks.sql` in the Supabase SQL
editor, followed by `supabase/migrations/20261202032500_todo_task_notes.sql`,
`supabase/migrations/20261202051000_daily_todo_tasks.sql`,
`supabase/migrations/20261202060000_todo_subtasks.sql`,
`supabase/migrations/20261206080000_todo_important.sql`,
`supabase/migrations/20261206090000_todo_from_home.sql`,
`supabase/migrations/20261206100000_todo_from_home_default.sql`, and
`supabase/migrations/20261206110000_todo_manual_order.sql`,
before using the To-do page. Each signed-in user has separate ongoing and daily
lists. The daily list never resets automatically: its Reset completed tasks button
returns completed daily tasks to To do, leaving in-progress tasks and all task
details unchanged. The ongoing list is unaffected. Add and edit tasks with optional notes, set their status,
and sort by added date, title, notes, complexity, priority, or status in either direction.
The default sort is Manual order. Drag a task's handle or use its arrow buttons to reorder
tasks within the remaining or done section. The saved order is also used to
break ties in the other sorts, regardless of sort direction. In those sorts,
only tasks with the same sort value can be moved relative to each other. Filters can be
used while reordering; hidden tasks keep their relative order. New tasks are
added at the end of the manual order.
Mark tasks important when adding or editing them, or toggle the Important button
in the list. Important tasks are highlighted and counted, and the Only important
tasks filter works alongside the priority and complexity filters in both lists.
New tasks default to From home; change this when adding or editing them, or
toggle it in the list. Existing tasks keep their saved setting.
The Only tasks from home filter combines with the other filters in both lists.
Tasks can have subtasks, which can be added, edited, checked, and deleted.
A task can be marked Done only when all its subtasks are done. Adding or
unchecking an unfinished subtask reopens a completed parent. Daily reset leaves
subtask completion unchanged.
Check In progress or Done to set the status; uncheck it to return to To do.
Newly completed tasks briefly fade before moving to Done; failed saves leave them in place.
Successful task and subtask changes and daily resets show confirmation toasts;
errors remain visible.
Done tasks appear in a separate section. The remaining-task summary counts
both To do and In progress tasks by status, priority, and complexity, including TBD.
Complexity and priority are optional values from 1 to 5; unspecified values
are shown as TBD and sorted last. Move or select a slider to set a value; use
its Clear button to return to TBD.

## Chrome extension data

The Extension Data page lets signed-in users view, edit, and delete their existing
extension pages, page notes, and reading locations. Sign in with the same
Supabase account as the extension. Search URLs in any section; the filter
also applies to notes' associated page URLs. IDs, ownership, and creation timestamps are
read-only. Page URLs and reading-location URLs are independent; changing one
does not change the other. The extension matches URLs exactly.
Each section can be sorted by creation date and time, newest or oldest first.
The Pages section shows the number of accessible notes for each page.
Deleting a page may also delete its notes if the database cascades deletions;
otherwise existing notes may prevent deletion. Reading locations are separate.
Deletions require confirmation in the app.

This page uses the extension's existing tables and requires authenticated
select, update, and delete grants and row-level security policies for the user's own
records, including notes belonging to their pages. No schema changes are
required if those permissions are already configured.

## Smoking and alcohol recovery

Signed-in users can track smoking and alcohol recovery independently from the
Recovery page, see reached milestones and the countdown to the next one, reset
either timer, or start over using the current time or a past local date and time.
Major milestone tags highlight selected entries in both the next and reached
milestones; they indicate significance, not confirmed individual outcomes.
Run `supabase/migrations/20261126140000_smoking_recovery.sql` in the Supabase SQL
editor (or apply it with the Supabase CLI) before using the page. The start
time is saved to the signed-in account and is available across devices. If the
account has no recovery record, visiting the page in a browser with an older
local start time imports it. An account's existing record, including a reset,
takes precedence over old browser data.
Also run `supabase/migrations/20261126150000_alcohol_recovery.sql` to enable the
separate alcohol tracker.
The two-week timeline is approximate and is not medical advice.

## Warehouse setup

Run the warehouse migrations in `supabase/migrations` in timestamp order in the
Supabase SQL editor for the project configured by `VITE_SUPABASE_URL`, or apply
them with the Supabase CLI. Run each migration only once. The migrations create
the warehouse tables and per-user row-level security policies, and enable
moving locations with their contents.

Signed-in users can create buildings, rooms within buildings, and numbered
containers within rooms. Create container types and select one for each new
container. Existing containers without a type are highlighted for assignment
in the location manager. A type in use cannot be deleted. Buildings, rooms,
containers and types can be edited; moving a room or container also moves its
contents. Database changes show a green success or red failure notification.
Deletions require confirmation in the app.
Add inventory to a container with a non-negative whole-number
quantity. Each inventory entry can optionally have a non-negative whole-number
item number, which must be unique within the user's warehouse, regardless of
quantity or location. Items can be edited, deleted, searched by name, and
filtered by location; inventory results are paginated on the server. Locations cannot be
deleted while they contain other locations or items.
