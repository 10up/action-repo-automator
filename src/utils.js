const core = require("@actions/core");

// Every hidden marker the action leaves in a comment it writes starts like this.
export const ACTION_COMMENT_MARKER_PREFIX = "<!-- repo-automator:";

/**
 * Get inputs from workflow file.
 *
 * @param {object} pullRequest Pull request payload
 * @returns object
 */
export function getInputs(pullRequest = {}) {
  // PR validation inputs
  const validateChangelog =
    core.getInput("validate-changelog") === "false" ||
    core.getInput("changelog-validation") === "false" // Check "changelog-validation" for backward compatibility.
      ? false
      : true;
  const validateCredits =
    core.getInput("validate-credits") === "false" ||
    core.getInput("credits-validation") === "false" // Check "credits-validation" for backward compatibility.
      ? false
      : true;
  const validateDescription =
    core.getInput("validate-description") === "false" ||
    core.getInput("description-validation") === "false" // Check "description-validation" for backward compatibility.
      ? false
      : true;
  const failLabel =
    core.getInput("fail-label") === "false"
      ? false
      : core.getInput("fail-label") || "needs:feedback";
  const passLabel =
    core.getInput("pass-label") === "false"
      ? false
      : core.getInput("pass-label") || "needs:code-review";
  const commentTemplate =
    core.getInput("comment-template") === "false"
      ? false
      : core.getInput("comment-template") ||
        "{author} thanks for the PR! Could you please fill out the PR template so that we can properly review and merge this?";

  // PR template section validation
  const rawTemplateSections = core.getMultilineInput("validate-pr-template-sections") || [];
  const validatePRTemplateSections = rawTemplateSections
    .map((s) => s.replace(/^#+\s*/, "").trim())
    .filter(Boolean);

  // `@since` placeholder validation. Off by default; "true" uses the "x.x.x" placeholder.
  const rawSincePlaceholder = core.getInput("since-placeholder").trim();
  const sincePlaceholder = ["", "false"].includes(rawSincePlaceholder)
    ? false
    : rawSincePlaceholder === "true"
      ? "x.x.x"
      : rawSincePlaceholder;

  // Welcome message inputs
  const issueWelcomeMessage =
    core.getInput("issue-welcome-message") === "false"
      ? false
      : core.getInput("issue-welcome-message") || false;
  const prWelcomeMessage =
    core.getInput("pr-welcome-message") === "false"
      ? false
      : core.getInput("pr-welcome-message") || false;

  // Issue/PR comment inputs
  const issueComment =
    core.getInput("issue-comment") === "false"
      ? false
      : core.getInput("issue-comment") || false;
  const prComment =
    core.getInput("pr-comment") === "false"
      ? false
      : core.getInput("pr-comment") || false;
  const ignoreUsers = core.getMultilineInput("comment-ignore-users") || [];

  // Co-authored-by comment inputs. Off by default.
  const coAuthoredByComment =
    core.getInput("co-authored-by-comment") === "true";
  const coAuthoredByIgnoreUsers = (
    core.getMultilineInput("co-authored-by-ignore-users") || []
  )
    .map((user) => user.trim())
    .filter(Boolean);

  // PR reviewer inputs
  const authorLogin = pullRequest?.user?.login;
  const reviewers = core.getMultilineInput("reviewers");
  let prReviewers = reviewers[0] === "false" ? false : reviewers;
  if (prReviewers.length === 0) {
    // Check "reviewer" for backward compatibility.
    const prReviewer =
      core.getInput("reviewer") === "false" ? false : core.getInput("reviewer");
    if (prReviewer === false) {
      prReviewers = false;
    } else {
      prReviewers = prReviewer ? [prReviewer] : ["team:open-source-practice"];
    }
  }
  core.debug("Remove PR author from PR reviewers.");
  if (prReviewers.length) {
    prReviewers = prReviewers.filter((reviewer) => reviewer !== authorLogin);
  }

  // General inputs
  const assignIssues =
    core.getInput("assign-issues") === "false" ? false : true;
  const assignPullRequest =
    core.getInput("assign-pr") === "false" ? false : true;
  const syncPRBranch = core.getBooleanInput("sync-pr-branch");
  const addMilestone =
    core.getInput("add-milestone") === "false" ? false : true;

  // PR conflict inputs
  const conflictLabel =
    core.getInput("conflict-label") === "false"
      ? false
      : core.getInput("conflict-label") || "needs:refresh";
  const conflictComment =
    core.getInput("conflict-comment") === "false"
      ? false
      : core.getInput("conflict-comment") ||
        "{author} thanks for the PR! Could you please rebase your PR on top of the latest changes in the base branch?";
  const waitMS = core.getInput("wait-ms") || 15000;
  const maxRetries = core.getInput("max-retries") || 5;

  // Add debug log of some information.
  core.debug(
    `Changelog Validation: ${validateChangelog} (${typeof validateChangelog})`
  );
  core.debug(
    `Credits Validation: ${validateCredits} (${typeof validateCredits})`
  );
  core.debug(
    `Description Validation: ${validateDescription} (${typeof validateDescription})`
  );
  core.debug(`Assign Issues: ${assignIssues} (${typeof assignIssues})`);
  core.debug(`Assign PR: ${assignPullRequest} (${typeof assignPullRequest})`);
  core.debug(`Fail Label: ${failLabel} (${typeof failLabel})`);
  core.debug(`Pass Label: ${passLabel} (${typeof passLabel})`);
  core.debug(
    `Comment Template: ${commentTemplate} (${typeof commentTemplate})`
  );
  core.debug(`PR reviewers: ${prReviewers} (${typeof prReviewers})`);
  core.debug(`Add Milestone: ${addMilestone} (${typeof addMilestone})`);
  core.debug(`Conflict Label: ${conflictLabel} (${typeof conflictLabel})`);
  core.debug(
    `Conflict Comment: ${conflictComment} (${typeof conflictComment})`
  );
  core.debug(`Wait Milliseconds: ${waitMS} (${typeof waitMS})`);
  core.debug(`Max Retries: ${maxRetries} (${typeof maxRetries})`);
  core.debug(`Issue Comment: ${issueComment} (${typeof issueComment})`);
  core.debug(
    `Issue Welcome Message: ${issueWelcomeMessage} (${typeof issueWelcomeMessage})`
  );
  core.debug(`PR Comment: ${prComment} (${typeof prComment})`);
  core.debug(
    `PR Welcome Message: ${prWelcomeMessage} (${typeof prWelcomeMessage})`
  );
  core.debug(`Ignore Users: ${ignoreUsers} (${typeof ignoreUsers})`);
  core.debug(
    `Co-authored-by Comment: ${coAuthoredByComment} (${typeof coAuthoredByComment})`
  );
  core.debug(
    `Co-authored-by Ignore Users: ${coAuthoredByIgnoreUsers} (${typeof coAuthoredByIgnoreUsers})`
  );
  core.debug(
    `Since Placeholder: ${sincePlaceholder} (${typeof sincePlaceholder})`
  );
  core.debug(
    `Validate PR Template Sections: ${validatePRTemplateSections} (${typeof validatePRTemplateSections})`
  );

  return {
    assignIssues,
    validatePRTemplateSections,
    addMilestone,
    assignPullRequest,
    coAuthoredByComment,
    coAuthoredByIgnoreUsers,
    validateChangelog,
    commentTemplate,
    conflictLabel,
    conflictComment,
    validateCredits,
    validateDescription,
    ignoreUsers,
    issueComment,
    issueWelcomeMessage,
    failLabel,
    maxRetries,
    passLabel,
    prComment,
    prReviewers,
    syncPRBranch,
    prWelcomeMessage,
    sincePlaceholder,
    waitMS,
  };
}

/**
 * Get PR description.
 *
 * @param {object} payload Pull request payload
 * @returns string
 */
export function getDescription(payload) {
  let description = "";
  const cleanBody = removeHtmlComments(payload?.body || "");
  const matches = /#\s*Description of the Change.*\r?\n([^#]+)/.exec(cleanBody);
  if (matches !== null) {
    description = matches[1]
      .replace(/\r?\n|\r/g, "")
      .replace("Closes", "")
      .trim();
  }

  return description;
}

/**
 * Get Credits
 *
 * @param {object} payload Pull request payload
 * @returns array
 */
export function getCredits(payload) {
  const cleanBody = removeHtmlComments(payload?.body || "");
  let credits = [];
  const matches = /#\s*Credits.*\r?\n([^#]+)/.exec(cleanBody);
  if (matches !== null) {
    credits = matches[1].match(/@([\w-]+)/g);
    if (credits !== null) {
      return credits
        .map((item) => {
          return item.trim().replace("@", "");
        })
        .filter((username) => {
          return username.match(/^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i);
        });
    }
  }

  return [];
}

/**
 * Get Changelog
 *
 * @param {object} payload Pull request payload
 * @returns array
 */
export function getChangelog(payload) {
  let entries = [];
  const cleanBody = removeHtmlComments(payload?.body || "");
  const matches = /#\s*Changelog.*\r?\n([^#]+)/.exec(cleanBody);
  if (matches !== null) {
    const changelog = matches[1];
    entries = changelog.split(/\r?\n/);
  }

  return entries.filter((entry) => entry.length > 0);
}

/**
 * Get the lines under a specific section heading of a markdown document.
 * Matches any heading level (e.g. #, ##, ###) followed by the given heading text.
 * HTML comments, blocks generated by other tools and blank lines are left out.
 *
 * @param {string} markdown    Markdown document
 * @param {string} headingName Section heading text, without leading # markers
 * @returns string[] Trimmed, non-empty lines of the section
 */
function getSectionLines(markdown, headingName) {
  const cleanBody = removeHtmlComments(removeGeneratedBlocks(markdown || ""));
  const lines = cleanBody.split(/\r?\n/);
  let inSection = false;
  const content = [];

  for (const line of lines) {
    const isHeading = /^#{1,6}\s+/.test(line);
    if (isHeading) {
      // Stop collecting once we hit the next heading after our target.
      if (inSection) {
        break;
      }
      // Start collecting if this heading matches the target (any level).
      if (line.replace(/^#{1,6}\s+/, "").trim() === headingName) {
        inSection = true;
      }
      continue;
    }
    if (inSection) {
      content.push(line.trim());
    }
  }

  return content.filter(Boolean);
}

/**
 * Get the content a PR author wrote under a specific section heading in the PR body.
 *
 * When the repository's PR template is given, lines that are still identical to the
 * template's own lines for that section (sample entries, an empty table, a bare
 * "Closes") are not counted. Without a template, blockquote lines are not counted,
 * as those are commonly used for sample entries.
 *
 * @param {object} payload     Pull request payload
 * @param {string} headingName Section heading text, without leading # markers
 * @param {string} template    Contents of the repository's PR template, if it has one
 * @returns string
 */
export function getSectionContent(payload, headingName, template = "") {
  const lines = getSectionLines(payload?.body, headingName);

  if (template) {
    const placeholders = new Set(getSectionLines(template, headingName));
    return lines.filter((line) => !placeholders.has(line)).join("\n");
  }

  return lines.filter((line) => !/^>(\s|$)/.test(line)).join("\n");
}

/**
 * Find `@since` tags with a version number on the lines a pull request adds.
 *
 * Only lines added by the pull request are checked, so `@since` tags that are
 * already in the codebase are left alone. A tag is flagged when the text after
 * `@since` looks like a version number (such as `1.4.0`, `v2.0` or `3.0.0-beta.1`)
 * and is not the placeholder itself.
 *
 * @param {object[]} files       Files of the pull request, as returned by the "list pull request files" endpoint
 * @param {string}   placeholder Version placeholder the project uses, such as `x.x.x`
 * @returns {object[]} One `{ filename, line, version }` entry per tag found
 */
export function getSinceVersionTags(files, placeholder) {
  const found = [];
  const versionPattern = /^v?\d+(?:\.\d+)*(?:[-+][0-9a-z.-]+)?$/i;

  for (const { filename, patch } of files || []) {
    if (!patch) {
      // Binary files and very large diffs come without a patch.
      continue;
    }

    let line = 0;
    for (const patchLine of patch.split(/\r?\n/)) {
      const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(patchLine);
      if (hunk) {
        line = Number(hunk[1]);
        continue;
      }
      if (patchLine.startsWith("-") || patchLine.startsWith("\\")) {
        // Removed lines and "\ No newline at end of file" are not in the new file.
        continue;
      }
      if (patchLine.startsWith("+")) {
        for (const [, token] of patchLine.matchAll(/@since\s+(\S+)/g)) {
          const version = token.replace(/[.,;:)]+$/, "");
          if (version !== placeholder && versionPattern.test(version)) {
            found.push({ filename, line, version });
          }
        }
      }
      line++;
    }
  }

  return found;
}

/**
 * Whether the given event is one of the pull request events the action handles.
 *
 * @param {string} eventName Name of the event that triggered the workflow
 * @returns boolean
 */
export function isPullRequestEvent(eventName) {
  return ["pull_request", "pull_request_target"].includes(eventName);
}

/**
 * Get the number of the pull request that a review or comment event is about.
 *
 * @param {object} payload Payload of a pull_request_review, pull_request_review_comment or issue_comment event
 * @returns {number|null} Pull request number, or null if there is nothing to act on
 */
export function getActivityPullRequestNumber(payload) {
  // A comment the action wrote itself changes nothing.
  if (payload?.comment?.body?.includes(ACTION_COMMENT_MARKER_PREFIX)) {
    return null;
  }

  if (payload?.pull_request?.number) {
    return payload.pull_request.number;
  }

  // Comments on a pull request arrive as issue comments.
  if (payload?.issue?.pull_request && payload.issue.number) {
    return payload.issue.number;
  }

  return null;
}

/**
 * Compare two version strings.
 *
 * @param {string} a
 * @param {string} b
 */
export function versionCompare(a, b) {
  if (a.startsWith(b + "-")) return -1;
  if (b.startsWith(a + "-")) return 1;
  return a.localeCompare(b, undefined, {
    numeric: true,
    sensitivity: "case",
    caseFirst: "upper",
  });
}

export function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Remove all HTML comments from a string.
 *
 * @param {string} input Input string.
 * @returns string
 */
function removeHtmlComments(input) {
  let previous;
  do {
    previous = input;
    input = input?.replace(/<!--.*?-->/gs, "");
  } while (input !== previous);

  return input;
}

/**
 * Remove blocks that other tools maintain in the PR description between a pair of
 * `<!-- name:start -->` and `<!-- name:end -->` comments, such as a preview button.
 * These are not written by the PR author, so they must not count as section content.
 *
 * @param {string} input Input string.
 * @returns string
 */
function removeGeneratedBlocks(input) {
  return input.replace(
    /<!--\s*([\w.-]+):start\s*-->.*?<!--\s*\1:end\s*-->/gs,
    ""
  );
}
