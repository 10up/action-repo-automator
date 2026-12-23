const core = require("@actions/core");

import GitHub from "./github";
const { ACTION_COMMENT_MARKER_PREFIX, getInputs } = require("./utils.js");

// Hidden marker to recognise the comment on later runs.
export const CO_AUTHORS_COMMENT_MARKER = `${ACTION_COMMENT_MARKER_PREFIX}co-authors -->`;

// The noreply address GitHub gives each account: "ID+login@users.noreply.github.com",
// or "login@users.noreply.github.com" for accounts created before July 2017.
const NOREPLY_EMAIL = /^(?:(\d+)\+)?([^@+\s]+)@users\.noreply\.github\.com$/i;

const TRAILER = /^co-authored-by:\s*(.+?)\s*<([^<>\s]+)>\s*$/gim;

const isBot = (user) => user.type === "Bot" || /\[bot\]$/i.test(user.login);

const isActionComment = ({ body }) =>
  !!body && body.includes(ACTION_COMMENT_MARKER_PREFIX);

/**
 * Work out who contributed to a pull request, other than its author.
 * Looks at the authors and co-authors of its commits, the people who reviewed or commented
 * on it, and the authors and commenters of the issues it closes.
 *
 * @param {object} data What the GitHub REST API returns about the pull request
 * @param {object} data.pullRequest The pull request
 * @param {object[]} data.commits Its commits
 * @param {object[]} data.reviews Its reviews
 * @param {object[]} data.comments Its conversation comments
 * @param {object[]} data.reviewComments Its review (line) comments
 * @param {object[]} data.issues The issues it closes, each as `{ issue, comments }`
 * @param {string[]} ignoreUsers GitHub usernames to leave out, or the name or email of a commit author without an account
 * @returns {object[]} Contributors as `{ name, email, sources }`, in the order commits, reviews, comments, linked issues
 */
export function collectContributors(data, ignoreUsers = []) {
  const {
    pullRequest,
    commits = [],
    reviews = [],
    comments = [],
    reviewComments = [],
    issues = [],
  } = data;
  const authorLogin = pullRequest?.user?.login?.toLowerCase();
  const ignored = new Set(
    ignoreUsers.map((entry) => entry.trim().toLowerCase()).filter(Boolean)
  );
  const contributors = new Map();

  const add = (key, name, email, source) => {
    if (!contributors.has(key)) {
      contributors.set(key, { name, email, sources: [] });
    }
    const contributor = contributors.get(key);
    if (!contributor.sources.includes(source)) {
      contributor.sources.push(source);
    }
    return contributor;
  };

  const isLeftOut = (login) =>
    login.toLowerCase() === authorLogin || ignored.has(login.toLowerCase());

  const addUser = (user, source) => {
    if (!user?.login || isBot(user) || isLeftOut(user.login)) {
      return;
    }
    // Credit with the noreply address, so it does not depend on a public email address.
    const contributor = add(`login:${user.login.toLowerCase()}`, user.login, "", source);
    contributor.name = user.login;
    contributor.email = `${user.id}+${user.login}@users.noreply.github.com`;
  };

  // The commit emails of GitHub users, so that a trailer with the same email is the same person.
  const usersByEmail = new Map();
  const changes = commits.filter((item) => (item.parents?.length || 0) < 2);
  for (const { author, commit } of changes) {
    if (author?.login && commit?.author?.email) {
      usersByEmail.set(commit.author.email.toLowerCase(), author);
    }
  }

  const addIdentity = (name, email, source) => {
    const user = usersByEmail.get(email.toLowerCase());
    if (user) {
      addUser(user, source);
      return;
    }

    const [, id, login] = NOREPLY_EMAIL.exec(email) || [];
    if (id) {
      addUser({ login, id: Number(id), type: "User" }, source);
      return;
    }
    if (/\[bot\]/i.test(`${name} ${email}`)) {
      return;
    }
    if (login) {
      // An older noreply address has no ID in it, so keep the trailer as it was written.
      if (!isLeftOut(login)) {
        add(`login:${login.toLowerCase()}`, name, email, source);
      }
      return;
    }
    if (ignored.has(name.toLowerCase()) || ignored.has(email.toLowerCase())) {
      return;
    }
    add(`email:${email.toLowerCase()}`, name, email, source);
  };

  for (const { author, commit } of changes) {
    if (author?.login) {
      addUser(author, "commits");
    } else if (commit?.author?.name && commit.author.email) {
      addIdentity(commit.author.name, commit.author.email, "commits");
    }
    for (const [, name, email] of (commit?.message || "").matchAll(TRAILER)) {
      addIdentity(name, email, "commits");
    }
  }

  for (const review of reviews) {
    addUser(review.user, "reviews");
  }

  for (const comment of [...reviewComments, ...comments]) {
    if (!isActionComment(comment)) {
      addUser(comment.user, "comments");
    }
  }

  for (const { issue, comments: issueComments = [] } of issues) {
    addUser(issue?.user, "linked issues");
    for (const comment of issueComments) {
      if (!isActionComment(comment)) {
        addUser(comment.user, "linked issues");
      }
    }
  }

  return [...contributors.values()];
}

/**
 * Build the comment that lists a `Co-authored-by` trailer for each contributor.
 *
 * @param {object[]} contributors Contributors, as returned by collectContributors
 * @returns {string} Comment body, or an empty string when there is nobody to credit
 */
export function buildCoAuthorsComment(contributors) {
  if (!contributors.length) {
    return "";
  }

  return [
    "The people below contributed to this pull request or to an issue it closes. When squash merging, add the trailers for everyone who should be credited to the end of the commit description, after a blank line. The PR author is left out, as they are already the author of the squash commit.",
    "",
    "```",
    ...contributors.map(({ name, email }) => `Co-authored-by: ${name} <${email}>`),
    "```",
    "",
    "| Contributor | Contributed through |",
    "| --- | --- |",
    ...contributors.map(
      ({ name, sources }) =>
        `| ${name.replace(/\|/g, "\\|")} | ${sources.join(", ")} |`
    ),
    "",
    CO_AUTHORS_COMMENT_MARKER,
  ].join("\n");
}

export default class CoAuthors {
  constructor(owner, repo) {
    this.repo = repo;
    this.owner = owner;
    this.gh = new GitHub({
      owner: this.owner,
      repo: this.repo,
    });
  }

  /**
   * Keep the comment with `Co-authored-by` trailers on a pull request up to date.
   *
   * @param {number} prNumber Pull request number
   * @returns void
   */
  async run(prNumber) {
    const { coAuthoredByIgnoreUsers } = getInputs();

    try {
      const pullRequest = await this.gh.getPullRequestDetails(prNumber);
      if (
        pullRequest.state !== "open" ||
        pullRequest.draft ||
        "Bot" === pullRequest.user?.type ||
        pullRequest.head?.ref?.startsWith("release/")
      ) {
        core.info("Skipping the Co-authored-by comment for this PR");
        return;
      }

      const [commits, reviews, reviewComments, comments, closingIssues] =
        await Promise.all([
          this.gh.getPullRequestCommits(prNumber),
          this.gh.getPullRequestReviews(prNumber),
          this.gh.getPullRequestReviewComments(prNumber),
          this.gh.getComments(prNumber),
          this.gh.getClosingIssues(prNumber),
        ]);

      const issues = [];
      for (const { id, number } of closingIssues) {
        const issue = await this.gh.getIssue(number);
        // A PR can close an issue of another repository. Reading that number here gives a different issue.
        if (issue?.node_id !== id) {
          continue;
        }
        issues.push({ issue, comments: await this.gh.getComments(number) });
      }

      const contributors = collectContributors(
        { pullRequest, commits, reviews, reviewComments, comments, issues },
        coAuthoredByIgnoreUsers
      );
      core.debug(`Contributors: ${JSON.stringify(contributors)}`);

      const isCoAuthorsComment = ({ body }) =>
        !!body && body.includes(CO_AUTHORS_COMMENT_MARKER);

      if (!contributors.length) {
        await this.gh.removeComments(prNumber, isCoAuthorsComment);
        return;
      }

      await this.gh.upsertComment(
        prNumber,
        buildCoAuthorsComment(contributors),
        isCoAuthorsComment
      );
    } catch (error) {
      // Keep the comment as it is rather than rewrite it from incomplete data.
      core.warning(
        `Could not update the Co-authored-by comment on PR #${prNumber}: ${error}`
      );
    }
  }
}
