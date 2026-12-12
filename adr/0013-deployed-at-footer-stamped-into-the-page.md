# ADR 0013: "Deployed at" footer stamped into the page

## Context

A visitor looking at a web-project cannot tell how old it is, or what change
produced the version in front of them. The wish was for a footer line naming the
deploy date **and the pull request that caused it**, so a reader can jump from the
live page to the change that made it.

The site has no build step (ADR 0002). When this decision was first taken,
classic GitHub Pages published it straight from the `main` branch, and nothing
ran between the merge and the page going live.

The first design read the facts from the GitHub API at load time, because they
already exist in the repository's history. It worked, and then it was wrong three
times in a row:

1. **It went blank.** GitHub did not answer, and the line drew nothing. A blank
   line is indistinguishable from a missing feature, so the reader had nothing to
   act on. Fixed by adding fallbacks: the commit, then the page's own
   `Last-Modified` header.
2. **It named the previous pull request for hours.** The answer was cached in
   `localStorage` for six hours to protect the 60 anonymous API calls an hour. A
   reader who loaded the page shortly before a deploy kept seeing the old number
   long after the new one shipped, and reloading did not help, because a reload
   does not clear `localStorage`. Fixed by storing the page's publish stamp
   beside the answer and re-asking when it changed.
3. **It could name a pull request the reader was not running.** The stamp check
   asks the server, so it sees what is published now. The browser may still be
   serving files it cached up to ten minutes earlier, because Pages sends
   `max-age=600` and this site has no hashed filenames to force a refetch. Old
   page, new number.

The third one has no fix inside that design. The line describes the server, and
the reader is looking at their browser's copy. Every patch made the machinery
larger: two source files and two test files had grown to 995 lines, holding a
cache, a backoff, a three-source fallback chain and a rate-limit budget, to print
one sentence.

The second design wrote the number into the page **inside the pull request**:
a second "stamp" commit after the pull request existed, and a step of the
required `test` check that refused any other number. The stamp was right, but
the flow cost more than it looked (issue #258):

- Every pull request rewrote the same two lines in every stamped page. When one
  pull request merged, every other open one conflicted.
- A conflicting pull request has no merge commit, so GitHub starts no workflow
  and shows "no checks reported", not a failure. Nothing merged until someone
  merged `main` by hand and stamped again. This happened twice in one day.
- Every pull request needed the second commit, pushed by a person or an agent.

No flow that commits the number can avoid the conflict: two pull requests that
write different numbers on the same line always conflict. So the number must be
written after the merge, and outside the repository.

Rejected alternatives:

- **Ask the API at load time.** The three failures above are inherent: an answer
  fetched at run time describes the site, not the file being read.
- **Commit the number inside each pull request.** The second design. It
  conflicts between open pull requests, as described above.
- **Write the stamp from a workflow on push to `main`.** It puts a machine
  commit on `main` after every merge, the ruleset on `main` refuses a direct
  push, and it needs care to avoid a loop.
- **Keep GitHub auto-merge, turned on with an App token or a personal token.**
  A merge made with such a token does start the `push` workflow. But it is a
  secret that the repository must own and renew, to do what a job can do with
  the built-in token.
- **Read the number from classic Pages' own Jekyll build.** That build knows the
  commit, not the pull request, so the line could not name the pull request.

## Decision

**The deploy writes the pull request number and its date into the page's own
`<head>`, in the files it publishes. The repository holds a placeholder. Nothing
is fetched at run time.**

- GitHub Pages publishes through `.github/workflows/deploy.yml` (Pages source:
  "GitHub Actions"), not from the branch. The workflow checks out `main`, stamps
  the pages, runs the same Jekyll build that classic Pages ran, and deploys the
  result.
- `scripts/generateDeployStamp.js --subject <commit subject> --date ISO` reads
  the number from the subject of the newest commit on `main` ("Merge pull
  request #N from ..."), and writes two meta tags into a
  `<!-- BEGIN GENERATED:DEPLOY -->` block, using the marker convention of ADR
  0010. Every page under `web-projects/` that carries the marker is stamped.
- The committed pages carry a placeholder (`0` and 1970) that the page reads as
  "no stamp". A test in `scripts/generateDeployStamp.test.js` fails when a
  committed page carries a number, so no pull request can bring the conflict
  back.
- A commit that names no pull request leaves the placeholder. The stamp step
  may fail without failing the deploy (`continue-on-error`), so the footer
  never stops a publish.
- `deployStamp.js` reads the two tags and writes the line. It is pure, it makes
  no request, and it stores nothing.
- A page with no stamp still names the branch and links the folder's history, so
  the line is never blank.

**A workflow merges the pull request and starts the deploy.** GitHub starts no
workflow from a push made with the built-in `GITHUB_TOKEN`. GitHub auto-merge,
when a workflow turns it on, merges with that token, so no `push` workflow
would run and nothing would deploy. So the `merge` job in `test.yml` runs after
the `test` job, merges the pull request itself, and then starts `deploy.yml`
with `workflow_dispatch`, which that token is allowed to start. `deploy.yml`
also runs on `push` to `main`, for a merge that a person or an app makes.

**The stamp must live in the same file as the page it describes.** A separate
`deploy.json` fetched at load would be cached independently of the HTML, which
brings back failure 3 exactly.

**The date is the date of the merge commit.** The deploy runs seconds after the
merge, so the line says when this version went live.

## Consequences

**Positive:**

- The number is a property of the file. A browser serving a cached page serves
  that page's own stamp, so the line cannot describe a version the reader is not
  looking at. All three failures above become impossible rather than mitigated.
- The page makes **no network requests at all** now. For a tool whose selling
  point is that your picture never leaves your device, the claim is absolute
  again instead of carrying an exception for the footer.
- 995 lines of code and tests are deleted, along with the cache, the backoff, the
  fallback ranking and the rate-limit budget. What replaces them is roughly 100
  lines that read two meta tags.
- No API allowance to spend, so a popular page cannot exhaust it for its readers.
- No pull request touches the stamp lines, so two open pull requests cannot
  conflict on them, and no pull request needs a second "stamp" commit.

**Negative:**

- **The repository owns its deploy.** A workflow replaces a built-in service. A
  broken `deploy.yml` stops the site from updating until someone fixes it, and
  the Pages source setting must stay "GitHub Actions".
- **A merge can land with no deploy.** The deploy starts with one API call
  after the merge. The job tries it again when GitHub refuses it, but if every
  try fails, the site stays on the old version until the next merge or a manual
  run of `deploy.yml`.
- **The merge is a job, not GitHub auto-merge.** Only a pull request into `main`
  merges this way. A pull request merges only at
  the end of a `test.yml` run. A draft that turns ready starts a new run
  (`ready_for_review`), which costs one more test run.
- **The line is now site-wide, not per project.** Every stamped page gets the
  number of whichever pull request last shipped, even one that changed nothing in
  that project. The old design reported the last change to *that* folder. This
  says "the version you are reading came from #N", which is the more useful of
  the two for a reader and the only one a cached page can answer honestly.
- The committed page always carries the placeholder, so a developer who opens
  `index.html` locally sees the "published from the main branch" fallback, not
  a number.
