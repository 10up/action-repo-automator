import "./setup";

const assert = require("node:assert/strict");
const { beforeEach, describe, it } = require("node:test");

import CoAuthors, {
  CO_AUTHORS_COMMENT_MARKER,
  buildCoAuthorsComment,
  collectContributors,
} from "../src/co-authors";
import GitHub from "../src/github";
const { getActivityPullRequestNumber, getInputs } = require("../src/utils");

const user = (login, id, type = "User") => ({ login, id, type });
const octocat = user("octocat", 583231); // The PR author in these tests.
const hubot = user("hubot", 2);
const monalisa = user("monalisa", 3);
const dependabot = user("dependabot[bot]", 49699333, "Bot");

const commit = (author, name, email, message = "Update the thing", parents = 1) => ({
  sha: "abc1234",
  author,
  commit: { author: { name, email }, message },
  parents: Array.from({ length: parents }, () => ({ sha: "def5678" })),
});

/**
 * The data the action reads about a pull request, as the GitHub REST API returns it.
 */
function prData(overrides = {}) {
  return {
    pullRequest: {
      number: 7,
      state: "open",
      draft: false,
      user: octocat,
      head: { ref: "fix/thing" },
    },
    commits: [],
    reviews: [],
    comments: [],
    reviewComments: [],
    issues: [],
    ...overrides,
  };
}

describe("collectContributors", () => {
  it("credits a commit author with their GitHub noreply address", () => {
    const data = prData({
      commits: [commit(hubot, "Hu Bot", "hubot@example.com")],
    });

    assert.deepEqual(collectContributors(data), [
      {
        name: "hubot",
        email: "2+hubot@users.noreply.github.com",
        sources: ["commits"],
      },
    ]);
  });

  it("leaves out the PR author", () => {
    const data = prData({
      commits: [commit(octocat, "The Octocat", "octocat@example.com")],
      reviews: [{ user: octocat, state: "COMMENTED" }],
      comments: [{ user: octocat, body: "Thanks!" }],
    });

    assert.deepEqual(collectContributors(data), []);
  });

  it("leaves out bots", () => {
    const data = prData({
      commits: [
        commit(dependabot, "dependabot[bot]", "49699333+dependabot[bot]@users.noreply.github.com"),
        commit(null, "github-actions[bot]", "41898282+github-actions[bot]@users.noreply.github.com"),
      ],
      reviews: [{ user: user("copilot-reviewer", 9, "Bot"), state: "COMMENTED" }],
      comments: [{ user: user("github-actions[bot]", 41898282, "Bot"), body: "Hi" }],
    });

    assert.deepEqual(collectContributors(data), []);
  });

  it("lists a person once with every way they contributed, in the order commits, reviews, comments", () => {
    const data = prData({
      commits: [commit(hubot, "Hu Bot", "hubot@example.com")],
      reviews: [
        { user: monalisa, state: "CHANGES_REQUESTED" },
        { user: hubot, state: "APPROVED" },
        { user: monalisa, state: "APPROVED" },
      ],
      reviewComments: [{ user: monalisa, body: "Nit." }],
      comments: [{ user: hubot, body: "Rebased." }],
    });

    assert.deepEqual(collectContributors(data), [
      {
        name: "hubot",
        email: "2+hubot@users.noreply.github.com",
        sources: ["commits", "reviews", "comments"],
      },
      {
        name: "monalisa",
        email: "3+monalisa@users.noreply.github.com",
        sources: ["reviews", "comments"],
      },
    ]);
  });

  it("uses the name and email of a commit whose author has no GitHub account", () => {
    const data = prData({
      commits: [commit(null, "Ada Lovelace", "ada@example.com")],
    });

    assert.deepEqual(collectContributors(data), [
      { name: "Ada Lovelace", email: "ada@example.com", sources: ["commits"] },
    ]);
  });

  it("carries over Co-authored-by trailers from commit messages", () => {
    const message = [
      "Fix the thing",
      "",
      "Co-authored-by: Grace Hopper <grace@example.com>",
      "Co-Authored-By: monalisa <3+monalisa@users.noreply.github.com>",
    ].join("\n");
    const data = prData({
      commits: [commit(octocat, "The Octocat", "octocat@example.com", message)],
      reviews: [{ user: monalisa, state: "APPROVED" }],
    });

    assert.deepEqual(collectContributors(data), [
      { name: "Grace Hopper", email: "grace@example.com", sources: ["commits"] },
      {
        name: "monalisa",
        email: "3+monalisa@users.noreply.github.com",
        sources: ["commits", "reviews"],
      },
    ]);
  });

  it("treats a trailer with a commit author's email as that author", () => {
    const claude = user("claude", 81847);
    const message = "Add a check\n\nCo-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>";
    const data = prData({
      commits: [commit(claude, "Claude", "noreply@anthropic.com", message)],
    });

    assert.deepEqual(collectContributors(data), [
      {
        name: "claude",
        email: "81847+claude@users.noreply.github.com",
        sources: ["commits"],
      },
    ]);
  });

  it("does not credit the PR author for a trailer with their own noreply address", () => {
    const message =
      "Apply suggestion\n\nCo-authored-by: octocat <583231+octocat@users.noreply.github.com>";
    const data = prData({
      commits: [commit(hubot, "Hu Bot", "hubot@example.com", message)],
    });

    assert.deepEqual(collectContributors(data), [
      {
        name: "hubot",
        email: "2+hubot@users.noreply.github.com",
        sources: ["commits"],
      },
    ]);
  });

  it("ignores merge commits, such as an update from the base branch", () => {
    const data = prData({
      commits: [commit(hubot, "Hu Bot", "hubot@example.com", "Merge branch 'develop'", 2)],
    });

    assert.deepEqual(collectContributors(data), []);
  });

  it("credits the author and the commenters of a linked issue", () => {
    const data = prData({
      issues: [
        {
          issue: { number: 12, user: monalisa },
          comments: [
            { user: hubot, body: "Same here." },
            { user: octocat, body: "On it." },
          ],
        },
      ],
    });

    assert.deepEqual(collectContributors(data), [
      {
        name: "monalisa",
        email: "3+monalisa@users.noreply.github.com",
        sources: ["linked issues"],
      },
      {
        name: "hubot",
        email: "2+hubot@users.noreply.github.com",
        sources: ["linked issues"],
      },
    ]);
  });

  it("leaves out ignored users, whatever the letter case", () => {
    const data = prData({
      commits: [commit(hubot, "Hu Bot", "hubot@example.com")],
      reviews: [{ user: monalisa, state: "APPROVED" }],
    });

    assert.deepEqual(collectContributors(data, ["HuBot"]), [
      {
        name: "monalisa",
        email: "3+monalisa@users.noreply.github.com",
        sources: ["reviews"],
      },
    ]);
  });

  it("leaves out a commit identity that is ignored by name or by email", () => {
    const message = [
      "Add a check",
      "",
      "Co-authored-by: Review Robot <robot@example.com>",
      "Co-authored-by: Build Helper <helper@example.com>",
      "Co-authored-by: Grace Hopper <grace@example.com>",
    ].join("\n");
    const data = prData({
      commits: [commit(octocat, "The Octocat", "octocat@example.com", message)],
    });

    assert.deepEqual(collectContributors(data, ["review robot", "HELPER@example.com"]), [
      { name: "Grace Hopper", email: "grace@example.com", sources: ["commits"] },
    ]);
  });

  it("skips reviews and comments from deleted accounts", () => {
    const data = prData({
      reviews: [{ user: null, state: "APPROVED" }],
      comments: [{ user: null, body: "Gone." }],
    });

    assert.deepEqual(collectContributors(data), []);
  });

  it("does not count the comments this action writes", () => {
    const tenupbot = user("octo-bot-account", 77);
    const data = prData({
      comments: [
        { user: tenupbot, body: "Please fill out the PR template\n\n<!-- repo-automator:pr-validation -->" },
        { user: tenupbot, body: `Trailers\n\n${CO_AUTHORS_COMMENT_MARKER}` },
      ],
    });

    assert.deepEqual(collectContributors(data), []);
  });
});

describe("buildCoAuthorsComment", () => {
  it("gives a trailer per contributor to copy, says how each contributed, and ends with the marker", () => {
    const comment = buildCoAuthorsComment([
      {
        name: "hubot",
        email: "2+hubot@users.noreply.github.com",
        sources: ["commits", "reviews"],
      },
      { name: "Ada | Lovelace", email: "ada@example.com", sources: ["linked issues"] },
    ]);

    assert.equal(
      comment,
      [
        "The people below contributed to this pull request or to an issue it closes. When squash merging, add the trailers for everyone who should be credited to the end of the commit description, after a blank line. The PR author is left out, as they are already the author of the squash commit.",
        "",
        "```",
        "Co-authored-by: hubot <2+hubot@users.noreply.github.com>",
        "Co-authored-by: Ada | Lovelace <ada@example.com>",
        "```",
        "",
        "| Contributor | Contributed through |",
        "| --- | --- |",
        "| hubot | commits, reviews |",
        "| Ada \\| Lovelace | linked issues |",
        "",
        "<!-- repo-automator:co-authors -->",
      ].join("\n")
    );
  });

  it("returns an empty string when there is nobody to credit", () => {
    assert.equal(buildCoAuthorsComment([]), "");
  });
});

describe("CoAuthors", () => {
  let calls;
  let data;
  let closingIssues;
  let issues;
  let failing;
  let coAuthors;

  function setInputs(inputs) {
    for (const key of Object.keys(process.env)) {
      if (key.startsWith("INPUT_") && key !== "INPUT_SYNC-PR-BRANCH") {
        delete process.env[key];
      }
    }
    for (const [name, value] of Object.entries(inputs)) {
      process.env[`INPUT_${name.toUpperCase()}`] = value;
    }
  }

  beforeEach(() => {
    setInputs({ "co-authored-by-comment": "true" });
    calls = [];
    data = prData({
      commits: [commit(hubot, "Hu Bot", "hubot@example.com")],
    });
    closingIssues = [];
    issues = {};
    failing = null;

    const record =
      (name, result) =>
      async (...args) => {
        calls.push([name, ...args]);
        if (failing === name) {
          throw new Error("Server Error");
        }
        return result(...args);
      };

    coAuthors = new CoAuthors("octo-org", "octo-repo");
    coAuthors.gh = {
      getPullRequestDetails: record("getPullRequestDetails", () => data.pullRequest),
      getPullRequestCommits: record("getPullRequestCommits", () => data.commits),
      getPullRequestReviews: record("getPullRequestReviews", () => data.reviews),
      getPullRequestReviewComments: record(
        "getPullRequestReviewComments",
        () => data.reviewComments
      ),
      getComments: record("getComments", (number) =>
        number === 7 ? data.comments : issues[number].comments
      ),
      getClosingIssues: record("getClosingIssues", () => closingIssues),
      getIssue: record("getIssue", (number) => issues[number].issue),
      upsertComment: record("upsertComment", () => undefined),
      removeComments: record("removeComments", () => undefined),
    };
  });

  const callsTo = (name) => calls.filter(([call]) => call === name);

  it("keeps a comment on the PR with a trailer for each contributor", async () => {
    await coAuthors.run(7);

    const [[, number, comment, isCoAuthorsComment]] = callsTo("upsertComment");
    assert.equal(number, 7);
    assert.match(
      comment,
      /\n```\nCo-authored-by: hubot <2\+hubot@users\.noreply\.github\.com>\n```\n/
    );
    assert.equal(isCoAuthorsComment({ body: `old\n${CO_AUTHORS_COMMENT_MARKER}` }), true);
    assert.equal(isCoAuthorsComment({ body: "LGTM" }), false);
    assert.equal(isCoAuthorsComment({ body: null }), false);
    assert.equal(callsTo("removeComments").length, 0);
  });

  it("removes its comment when there is nobody left to credit", async () => {
    data.commits = [commit(octocat, "The Octocat", "octocat@example.com")];

    await coAuthors.run(7);

    assert.equal(callsTo("upsertComment").length, 0);
    const [[, number, isCoAuthorsComment]] = callsTo("removeComments");
    assert.equal(number, 7);
    assert.equal(isCoAuthorsComment({ body: `old\n${CO_AUTHORS_COMMENT_MARKER}` }), true);
    assert.equal(isCoAuthorsComment({ body: "LGTM" }), false);
  });

  for (const [why, change] of [
    ["a draft PR", { draft: true }],
    ["a closed PR", { state: "closed" }],
    ["a PR opened by a bot", { user: dependabot }],
    ["a release PR", { head: { ref: "release/2.4.0" } }],
  ]) {
    it(`leaves ${why} alone`, async () => {
      Object.assign(data.pullRequest, change);

      await coAuthors.run(7);

      assert.deepEqual(
        calls.map(([call]) => call),
        ["getPullRequestDetails"]
      );
    });
  }

  it("reads a linked issue only when it is the issue of this repository", async () => {
    closingIssues = [
      { id: "I_linked", number: 12 },
      { id: "I_other_repo", number: 99 },
    ];
    issues = {
      12: { issue: { node_id: "I_linked", number: 12, user: monalisa }, comments: [] },
      // Issue 99 of this repository is not the issue the PR closes, that one is in another repository.
      99: {
        issue: { node_id: "I_same_number", number: 99, user: user("stranger", 404) },
        comments: [],
      },
    };

    await coAuthors.run(7);

    const [[, , comment]] = callsTo("upsertComment");
    assert.match(comment, /\n\| monalisa \| linked issues \|\n/);
    assert.doesNotMatch(comment, /stranger/);
    assert.deepEqual(callsTo("getComments"), [
      ["getComments", 7],
      ["getComments", 12],
    ]);
  });

  it("passes the ignored users on", async () => {
    process.env["INPUT_CO-AUTHORED-BY-IGNORE-USERS"] = "hubot\noctobot";

    await coAuthors.run(7);

    assert.equal(callsTo("upsertComment").length, 0);
    assert.equal(callsTo("removeComments").length, 1);
  });

  it("leaves the comment as it is when the PR cannot be read", async () => {
    failing = "getPullRequestReviews";

    await coAuthors.run(7);

    assert.equal(callsTo("upsertComment").length, 0);
    assert.equal(callsTo("removeComments").length, 0);
    assert.equal(process.exitCode, undefined);
  });
});

describe("co-authored-by-comment inputs", () => {
  function setInput(name, value) {
    process.env[`INPUT_${name.toUpperCase()}`] = value;
  }

  beforeEach(() => {
    delete process.env["INPUT_CO-AUTHORED-BY-COMMENT"];
    delete process.env["INPUT_CO-AUTHORED-BY-IGNORE-USERS"];
  });

  it("is off unless set to true", () => {
    assert.equal(getInputs().coAuthoredByComment, false);
    setInput("co-authored-by-comment", "false");
    assert.equal(getInputs().coAuthoredByComment, false);
    setInput("co-authored-by-comment", "true");
    assert.equal(getInputs().coAuthoredByComment, true);
  });

  it("reads the ignored users as a list", () => {
    assert.deepEqual(getInputs().coAuthoredByIgnoreUsers, []);
    setInput("co-authored-by-ignore-users", "claude\n octo-bot-account ");
    assert.deepEqual(getInputs().coAuthoredByIgnoreUsers, ["claude", "octo-bot-account"]);
  });
});

describe("getActivityPullRequestNumber", () => {
  it("finds the PR of a review", () => {
    const payload = { action: "submitted", review: { id: 1 }, pull_request: { number: 7 } };
    assert.equal(getActivityPullRequestNumber(payload), 7);
  });

  it("finds the PR of a comment on a pull request", () => {
    const payload = {
      action: "created",
      comment: { body: "Looks good." },
      issue: { number: 8, pull_request: { url: "https://api.github.com/repos/o/r/pulls/8" } },
    };
    assert.equal(getActivityPullRequestNumber(payload), 8);
  });

  it("returns null for a comment on an issue", () => {
    const payload = { action: "created", comment: { body: "Me too." }, issue: { number: 9 } };
    assert.equal(getActivityPullRequestNumber(payload), null);
  });

  it("returns null for a comment this action wrote", () => {
    const payload = {
      action: "created",
      comment: { body: `Trailers\n\n${CO_AUTHORS_COMMENT_MARKER}` },
      issue: { number: 8, pull_request: {} },
    };
    assert.equal(getActivityPullRequestNumber(payload), null);
  });
});

describe("GitHub pull request reads", () => {
  let gh;
  let requests;

  beforeEach(() => {
    requests = [];
    gh = new GitHub({ owner: "octo-org", repo: "octo-repo" });

    const endpoint = (name, data) => {
      const fn = async (params) => {
        requests.push([name, params]);
        return { status: 200, data };
      };
      fn.endpointName = name;
      return fn;
    };

    gh.octokit = {
      paginate: async (fn, params) => {
        requests.push([`paginate:${fn.endpointName}`, params]);
        return [{ page: "all" }];
      },
      pulls: {
        get: endpoint("pulls.get", { number: 7, draft: false }),
        listCommits: endpoint("pulls.listCommits"),
        listReviews: endpoint("pulls.listReviews"),
        listReviewComments: endpoint("pulls.listReviewComments"),
      },
      issues: {
        get: endpoint("issues.get", { number: 12, node_id: "I_linked" }),
      },
    };
  });

  const pulls = { owner: "octo-org", repo: "octo-repo", pull_number: 7 };

  it("reads the pull request itself", async () => {
    assert.deepEqual(await gh.getPullRequestDetails(7), { number: 7, draft: false });
    assert.deepEqual(requests, [["pulls.get", pulls]]);
  });

  it("reads every page of the commits, reviews and review comments of a PR", async () => {
    assert.deepEqual(await gh.getPullRequestCommits(7), [{ page: "all" }]);
    assert.deepEqual(await gh.getPullRequestReviews(7), [{ page: "all" }]);
    assert.deepEqual(await gh.getPullRequestReviewComments(7), [{ page: "all" }]);
    assert.deepEqual(requests, [
      ["paginate:pulls.listCommits", { ...pulls, per_page: 100 }],
      ["paginate:pulls.listReviews", { ...pulls, per_page: 100 }],
      ["paginate:pulls.listReviewComments", { ...pulls, per_page: 100 }],
    ]);
  });

  it("reads an issue", async () => {
    assert.deepEqual(await gh.getIssue(12), { number: 12, node_id: "I_linked" });
    assert.deepEqual(requests, [
      ["issues.get", { owner: "octo-org", repo: "octo-repo", issue_number: 12 }],
    ]);
  });
});
