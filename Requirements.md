# SwordSmith Requirements

This document lists what SwordSmith must do. It describes the app as it works today.

It starts with the requirements for the whole app, then covers each part in turn. Each section builds on the ones before it.

Every requirement has a number, such as 3.2, so it can be referred to.

New terms are in **bold** where they are explained. Names for parts of the window link to [UITerminology.md](UITerminology.md), which describes them and shows where they are.

## 1. The whole app

**USFM** (Unified Standard Format Markers) is a way of writing Bible text in plain text files.

A **marker** is a short code in a USFM file that says what the text around it is. Every marker starts with a backslash. For example, `\p` starts a paragraph and `\v 1` marks the start of verse 1.

A **USFM file** is a file whose name ends in `.usfm` or `.sfm`.

**1.1** The app must let the user read and edit USFM files.

**1.2** The app must run as a desktop app on Windows, macOS and Linux.

**1.3** The app must work without an internet connection.

**1.4** The app must work on the user's files where they already are, with no import or export.

**1.5** The app must change a file only when the user saves it.

**1.6** The app must ask the user before closing anything that has unsaved changes.

**1.7** The app must show both the USFM text and how that text looks to a reader.

**1.8** The app must point out mistakes in the USFM, but must not stop the user from editing or saving because of them.

**1.9** The app must stay quick to type in, even with the longest books of the Bible.

**1.10** The app must open and change only USFM files, [character palettes](#17-the-character-palette), [reviews](#18-reviews) and the file that holds its own settings. It must also be able to save the schema in 18.14.

## 2. The window

**2.1** The window must have three main parts: the [sidebar](UITerminology.md#shell-whole-window) for finding files, entering special characters and reviewing, the [workspace](UITerminology.md#workspace-editing-area) for working on them, and the [bottom bar](UITerminology.md#shell-whole-window) for problems found in them, by the app or by a reviewer.

**2.2** The user must be able to collapse the sidebar and the bottom bar to give the workspace more room.

**2.3** The title of the window must show the name of the app, and the name of the active file if there is one.

## 3. Choosing a folder

**3.1** The user must be able to choose a folder of USFM files to work in.

**3.2** The sidebar must show the name of the current folder, in the [folder selector](UITerminology.md#sidebar-panels).

**3.3** The folder selector must list the folders used before, with the most recent first, so the user can return to one.

**3.4** Changing to another folder must not close files that are already open.

## 4. The list of files

Each USFM file normally holds one book of the Bible.

A **book code** is the short name that a file gives for its book, using the `\id` marker. For example, `\id GEN` means Genesis.

A **standard book** is one whose book code is in the official USFM list. The list also covers books outside the Old and New Testaments, and extra material such as a glossary.

**4.1** The sidebar must show the USFM files in the current folder, in the [file list](UITerminology.md#sidebar-panels). Files in folders inside it are not included.

**4.2** The file list must show each file by its file name.

**4.3** The file list must be split into four groups, in this order: Old Testament, New Testament, other standard books, and all other files.

**4.4** Standard books must be in the official USFM order, whatever their files are called.

**4.5** A file with no book code, or with an unknown one, must still be listed, in the last group. This includes empty files.

## 5. Opening files in tabs

**5.1** Clicking a file in the file list must open it in a [tab](UITerminology.md#workspace-editing-area) in the workspace.

**5.2** The user must be able to have many files open at once and switch between their tabs.

**5.3** Clicking a file that is already open must switch to its tab instead of opening it again.

**5.4** The user must be able to change the order of the tabs by dragging them.

**5.5** When there are too many tabs to see, the user must be able to pick one from a [list of all the tabs](UITerminology.md#workspace-editing-area).

**5.6** The user must be able to close one tab, all the other tabs, or all of them.

**5.7** If a file cannot be opened without damaging its text, or cannot be read at all, the app must not open it, and must give the reason.

A **standalone file** is an open file that is not in the current folder.

**5.8** The user must be able to open a single USFM file from anywhere on the computer, with or without a current folder. This must not change the current folder.

**5.9** Standalone files must work like any other open file. Only features that use the whole folder, such as searching it, leave them out.

**5.10** The tab of a standalone file must show the name of the file's folder, so files with the same name can be told apart.

## 6. Working side by side

**6.1** The user must be able to divide the workspace into up to four [tab groups](UITerminology.md#workspace-editing-area), in up to two rows and two columns. Each group has its own tabs.

**6.2** The user must be able to change the size of the tab groups by dragging the space between them.

**6.3** Reducing the number of tab groups must move their tabs into the groups that remain, not close them.

**6.4** One tab group must be the [active tab group](UITerminology.md#workspace-editing-area), which is the one the user last clicked in. Files clicked in the file list must open there.

**6.5** The user must be able to drag a file from the file list into any tab group.

**6.6** The user must be able to drag a tab from one tab group to another.

**6.7** The user must be able to have the same file open in more than one tab group, but only once in each.

**6.8** When a file is open in more than one tab group, a change made in one must appear in the others at once.

The **active file** is the file whose tab is showing in the active tab group.

**6.9** The file list must highlight the active file.

## 7. Ways to view a file

**7.1** Each open file must have an [editor](UITerminology.md#editor-and-preview), which shows the USFM text and lets the user change it.

**7.2** Each open file must have a [preview](UITerminology.md#editor-and-preview), which shows how the text looks to a reader. The preview cannot be edited.

**7.3** The user must be able to choose between the editor alone, the preview alone, or both side by side.

**7.4** A file must open with both side by side.

**7.5** When both are showing, the user must be able to drag the divider between them to change their widths.

## 8. Editing

**8.1** The editor must show line numbers.

**8.2** The editor must show markers, chapter numbers and verse numbers in different colors from the rest of the text.

**8.3** The user must be able to undo and redo changes.

**8.4** When the user starts typing a marker, the editor must suggest markers that match, with a short description of each.

**8.5** When the user types a book code after `\id`, the editor must suggest book codes that match.

**8.6** The user must be able to choose whether long lines wrap. They must wrap unless the user turns this off.

## 9. The preview

**9.1** The preview must show headings, paragraphs, poetry, tables, chapter numbers and verse numbers, each with a suitable layout.

**9.2** The preview must show a symbol where each footnote and cross-reference is. Pointing at the symbol must show its text.

**9.3** The preview must update by itself shortly after the user stops typing.

**9.4** The user must be able to show each verse on its own line. This ignores the breaks between paragraphs and lines of poetry.

**9.5** If part of a file has mistakes, or uses something the preview does not support, the preview must still show the rest.

## 10. Moving around in a file

**10.1** The app must show which chapter the user is looking at, in the [chapter navigator](UITerminology.md#file-pane-a-usfm-file-tabs-content).

**10.2** The user must be able to go to the next chapter, the previous chapter, or any chapter picked from a list.

**10.3** The list must show the chapters as they are written in the file, in the same order.

**10.4** When the editor and the preview are side by side, scrolling one must scroll the other to about the same place.

**10.5** The user must be able to turn off this shared scrolling.

## 11. Saving

**11.1** The user must be able to save a file with a button or a keyboard shortcut.

**11.2** A tab must show clearly when its file has unsaved changes.

**11.3** When the user closes a tab with unsaved changes, the app must offer three choices: save them, discard them, or cancel and keep the tab open.

**11.4** When the user closes the app, it must offer the same choices for each file with unsaved changes. Canceling must keep the app open.

**11.5** If a file cannot be saved, the app must say so and give the reason. The changes must stay in the open tab.

**11.6** Saving a file must change only what the user changed. For example, it must keep the kind of line endings the file had, which differ between Windows and other systems.

## 12. Finding text in one file

**12.1** The user must be able to find text in the open file, using the [find bar](UITerminology.md#editor-and-preview), and move between the matches.

**12.2** The user must be able to replace one match or all of them.

**12.3** The user must be able to limit matches to the same upper and lower case, or to whole words.

**12.4** The user must be able to search with a **search pattern**, which describes the kind of text to find instead of the exact text. For example, the pattern `[0-9]+` finds any whole number. These patterns are also called regular expressions.

## 13. Searching the whole folder

**13.1** The user must be able to search all the USFM files in the current folder at once, using the [search panel](UITerminology.md#sidebar-panels).

**13.2** This search must offer the same choices as finding text in one file: upper and lower case, whole words and search patterns.

**13.3** Each result must show the file, the position in the file and the line of text it is in.

**13.4** Clicking a result must open the file and select the matching text.

**13.5** The search must include changes that have not been saved yet.

**13.6** The app may limit the number of results, so that a very common word does not slow it down.

**13.7** The search must name any files it could not read.

## 14. Showing mistakes

Some markers come in pairs, with an **end marker** that closes what the first one started. For example, `\nd` starts a name of God and `\nd*` ends it.

**14.1** The app must check each open file for mistakes in its USFM, and check it again by itself whenever it is edited.

**14.2** The mistakes found must include markers that are not part of USFM, and end markers with nothing to close.

**14.3** The editor must underline each mistake where it occurs.

**14.4** The [errors panel](UITerminology.md#bottom-panel-contents) must list the mistakes in the active file, each with its position and a short explanation.

**14.5** The bottom bar must show how many mistakes the active file has, even when it is collapsed.

**14.6** Clicking a mistake in the errors panel must move to it in the editor. If only the preview is showing, the editor must appear as well.

## 15. Settings

**15.1** The user must be able to open a [settings page](UITerminology.md#settings), which appears in a tab like a file does.

**15.2** The user must be able to choose light colors, dark colors, or whichever the computer is set to use.

**15.3** Until the user chooses, the app must use the computer's setting.

**15.4** The user must be able to enter a name for review comments. It must be empty at first, and the app must not add a name to comments until the user enters one.

**15.5** A change to a setting must take effect at once.

## 16. Remembering between uses

**16.1** When the app starts, it must open the folder that was in use last time.

**16.2** The app must remember the list of recent folders and the user's settings.

**16.3** The app used to be called BibleEdit. The first time SwordSmith starts, it must bring over the folders and settings saved under the old name.

## 17. The character palette

A **character palette** is a collection of characters that the user's keyboard may not have. It is shown in the [character palette panel](UITerminology.md#sidebar-panels).

A **palette file** holds the characters of a palette. It is a UTF-8 text file in JSON format, and its name ends in `.charpal`:

```json
{
  "version": 1,
  "characters": ["é", "ñ", "ʼ", "\u0301", "\u00a0"]
}
```

**17.1** Clicking a character in the palette must insert it at the cursor in the editor of the active file, in place of any selected text.

**17.2** Inserting a character must work like typing it. For example, the user can undo it.

**17.3** Pointing at a character must show its Unicode code, so characters that look alike can be told apart.

**17.4** Characters that cannot be seen on their own, such as combining accents and the no-break space, must be shown in a way that the user can recognize.

**17.5** The user must be able to add characters, remove them and change their order.

**17.6** The user must be able to start a new palette, load one from a palette file, and save it to the same file or another one. Palettes can be loaded from and saved to any folder.

**17.7** Each entry in the list of a palette file must count as one character, because some letters are made of several Unicode characters.

**17.8** Characters that people could not read in a palette file, such as spaces, invisible characters and combining accents on their own, must be saved as codes such as `\u0301`.

**17.9** If the current folder has exactly one palette file, the app must load it when the folder is opened. If it has several, the app must load none and let the user pick one from a list. If it has none, there must be no palette. 17.10 gives an exception.

**17.10** A palette that the user loaded or started must stay when the user changes to a folder with no palette file or with several.

**17.11** The app must ask the user before a palette with unsaved changes is replaced or closed.

**17.12** If a palette file cannot be loaded or saved, the app must say so and give the reason. This includes files that are not UTF-8 text, have the wrong structure or were made by a newer version of the app.

## 18. Reviews

A **review** is a list of findings about the USFM files in a folder. A **finding** says what someone noticed, and where. It can be about a verse, a chapter, a book or the whole Bible.

A **review file** holds a review. Its name ends in `.usfmrev`, and [ReviewFileFormat.md](ReviewFileFormat.md) describes what is in it.

**18.1** The user must be able to start a new review, load one from a review file, and save it to the same file or another one, in the [review panel](UITerminology.md#sidebar-panels).

**18.2** The app must load the review file of the current folder in the same way as a palette file, as in 17.9 and 17.10.

**18.3** The app must ask the user before a review with unsaved changes is replaced or closed.

**18.4** If a review file cannot be loaded or saved, the app must say so and give the reason. It must refuse a file that has anything it does not know, because saving would lose that.

**18.5** The user must be able to add and remove findings. A new finding must start at the verse where the cursor is. The app must ask before removing a finding that has comments.

**18.6** The user must be able to change the place and the type of a finding. A type is optional, and can be any text.

**18.7** A finding must be able to have any number of comments. The user must be able to add, change and remove them. A new comment must get the date and time, and the name that the user entered in the settings.

**18.8** The user must be able to mark a finding as resolved, and to undo that.

**18.9** The [findings panel](UITerminology.md#bottom-panel-contents) must list the findings in the order of their places, with each one's place, type and first comment, and whether it is resolved.

**18.10** The user must be able to leave out the resolved findings, and to show only findings of certain types. The app must show how many findings are hidden, and the user must be able to clear the filters in one step.

**18.11** Clicking a finding in the findings panel must show its details in the review panel, and go to its place in the text, opening the file if needed. A finding about a verse goes to that verse, or to the group of verses that it is in, such as verses 1-2. A finding about a chapter goes to the start of the chapter, and one about a book to the start of the file.

**18.12** The app must find the file by the book code in it, not by its name, and only in the folder that the review file is in. If another folder is open, the app must say so and offer to open the right one.

**18.13** If the place of a finding cannot be found, the app must say why.

**18.14** The user must be able to save a schema of the review file format, which explains every field, for people who write review files by hand or make tools for them.

A **fix** is a change to the text that a finding proposes. It has the current text and the proposed text. The proposed text is empty if the current text should be removed.

**18.15** The user must be able to add a fix to a finding about a verse, change it and remove it. If text within one verse is selected when a finding or a fix is added, that text must become the current text.

**18.16** The app must show the words that differ between the current and the proposed text.

**18.17** The user must be able to apply a fix, which replaces the current text by the proposed text in the verse of the finding, and nowhere else. The app must only replace text that is exactly the same, including upper and lower case.

**18.18** If the current text occurs more than once in the verse, the user must be able to go through the places, and apply the fix to one or to all of them.

**18.19** Applying a fix must work like typing it: the user can undo it, and the file changes only when the user saves it.

**18.20** If the current text is not in the verse, the app must say so, and say whether the proposed text is already there.

**18.21** After applying a fix, the app must offer to mark the finding as resolved, but must not do that by itself.

**18.22** If a review file has a fix on a finding that is not about a verse, the app must show it and keep it, but not apply it.
