const core = require("@actions/core");
const github = require("@actions/github");

import CoAuthors from "./co-authors";

const { getActivityPullRequestNumber, getInputs } = require("./utils");

const [owner, repo] = process.env.GITHUB_REPOSITORY.split("/");

/**
 * Handle a review of, or a comment on, a pull request.
 */
export async function run() {
  const { coAuthoredByComment } = getInputs();
  if (!coAuthoredByComment) {
    core.info("The Co-authored-by comment is off. Skipping...");
    return;
  }

  const prNumber = getActivityPullRequestNumber(github.context.payload);
  if (!prNumber) {
    core.info("Not a review or comment on a pull request. Skipping...");
    return;
  }

  // A new review or comment can add someone to the Co-authored-by comment.
  const coAuthors = new CoAuthors(owner, repo);
  await coAuthors.run(prNumber);
}
