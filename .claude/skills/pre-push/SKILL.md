---
name: pre-push
description: Check unpushed commits against this repo's written rules (comments, tests, docs, PR size) and fix what breaks them. Use before every push with new commits, also when the PR is already open.
---

# Pre-push checklist

Check the commits as a reviewer who didn't write them. The rules were read before the work started, so reread them now instead of relying on memory.

Before a branch's first push, check the whole diff: `git fetch origin`, then `git diff origin/main...`. For a later push, check only the commits that aren't pushed yet: `git diff @{upstream}...`. If the checklist has already run on some of them, check only the ones added since, such as its own fixes.

Do every step, and write out the lists. A step without its list hasn't been done.

1. **Comments.** List every comment the diff adds or changes, with what a reader would lose without it. Apply the comment rule in the root `CLAUDE.md`: delete or shorten each one without a good answer.
2. **Tests.** Reopen the testing guide of each part touched: `app/docs/TESTING.md` or `api/docs/TESTING_STRATEGY.md`. List every test the diff adds or changes, with its level, the bug it catches and any other test that covers the same behavior. Then go through the guide section by section and fix what deviates from it, including in helpers and test data.
3. **Other rules.** Reread the root `CLAUDE.md` and the one in each part touched. Quote every rule the diff breaks, and fix it.
4. **Docs.** Check that the spec, the roadmap and the architecture doc match what was built.
5. **Size.** Run the command under "Pull requests" in the root `CLAUDE.md`. Over the target, stop and ask the user, unless they have already agreed to this PR going over.
6. **Checks.** After the fixes, run the commands the root `CLAUDE.md` lists for each part touched.

Commit the fixes separately, on top of the existing commits.

Finish with a short report in the chat: the lists from steps 1 and 2, the broken rules from step 3, what you changed, and anything the user should decide.
