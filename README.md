# Repo Automator - GitHub Action

> GitHub Action that automates some common repository operations like validating PR description, changelog and credits.

[![Support Level](https://img.shields.io/badge/support-beta-blueviolet.svg)](#support-level) [![Release Version](https://img.shields.io/github/release/10up/action-repo-automator.svg)](https://github.com/10up/action-repo-automator/releases/latest) [![License](https://img.shields.io/github/license/10up/action-repo-automator.svg)](https://github.com/10up/action-repo-automator/blob/develop/LICENSE.md) [![CodeQL](https://github.com/10up/action-repo-automator/actions/workflows/codeql-analysis.yml/badge.svg)](https://github.com/10up/action-repo-automator/actions/workflows/codeql-analysis.yml)

## Overview

This GitHub Action Helps with the following operations:

- **Validate PR description:** It validates PR description to make sure it contains description of the change, changelog and credits. Also, you can set custom comment message for PR author to inform them about PR description requirements.
- **Add Labels:** It helps with adding label to PR when PR validation pass or fail.
- **Auto-assign Issues:** This feature helps to automatically assign issue with PR assignee when a linked PR is merged.
- **Auto-assign PR:** It helps with assigning PR to the author.
- **Auto request review:** It helps with request review from the team or GitHub user given in the configuration.
- **Add Milestone:** Automatically adds a Milestone to PRs. If the PR is connected to an issue with a milestone, the same milestone will be added to the PR. Otherwise, the next milestone from the available milestones will be assigned, sorted using version comparison.
- **Auto-label merge conflicts:** Automatically adds a label to PRs with merge conflicts, and once a conflict is resolved, the label is automatically removed.
- **Auto-comment merge conflicts:** Automatically adds a comment to PRs with merge conflicts to notify the PR author, and once a conflict is resolved, the comment is automatically removed.
- **Auto-Sync PR branch:** Automatically keeps the pull request branch up to date with the base branch.
- **Welcome first-time contributors:** Greet first-time contributors with a warm welcome message on their first issue or PR to the project.
- **Auto-comment on new Issues/PRs:** Automatically adds a comment to newly opened issues and PRs. This can be used to request users to provide as much context as possible or share links to your contributing guidelines, or anything else that suits your use case.

## Configuration

### Required secrets

- `GITHUB_TOKEN`

### Other optional configurations

| Key | Default | Description |
| --- | ------- | ----------- |
| assign-pr | true | Whether to assign PR to author |
| assign-issues | true | Whether to assign issue with PR assignee when linked PR is merged |
| add-milestone | true | Whether to automatically add a Milestone to a PR |
| fail-label | `needs:feedback` | The label to be added to PR if the pull request doesn't pass the validation. Pass `false` to skip adding the label. |
| pass-label | `needs:code-review` | The label to be added to PR if the pull request pass the validation. Pass `false` to skip adding the label. |
| conflict-label | `needs:refresh` | The label to be added to PR if the pull request has conflicts. Pass `false` to skip adding the label. |
| comment-template | `{author} thanks for the PR! Could you please fill out the PR template so that we can properly review and merge this?` | Comment template for adding comment on PR if it doesn't pass the validation. The list of failed checks is added below it, see [Validation comment](#validation-comment). Pass `false` to skip adding the comment. |
| conflict-comment | `{author} thanks for the PR! Could you please rebase your PR on top of the latest changes in the base branch?` | Comment template for adding comment on PR if it has conflicts. Pass `false` to skip adding the comment. |
| issue-welcome-message | false | Comment template for adding a welcome message on an issue for first-time issue creators |
| pr-welcome-message | false | Comment template for adding a welcome message on a PR for first-time PR creators |
| issue-comment | false | Comment template for adding a comment to a newly opened issue |
| pr-comment | false | Comment template for adding a comment to a newly opened pull request |
| comment-ignore-users | - | List of users to ignore for adding comments when the issue or PR is opened by them.  Add prefix `team:` if you want to ignore users from the team. |
| reviewers | `team:open-source-practice` | List of Reviewers to request PR review after passing all validation checks. Add prefix `team:` if you want to request review from the team.
| sync-pr-branch | false | Whether to enable automatic synchronization of the pull request branch with the base branch |
| validate-description | true | Whether to validate the pull request description. Pass `false` to disable description validation |
| validate-changelog | true | Whether to validate the pull request changelog entry. Pass `false` to disable changelog validation |
| changelog-skip-label | `changelog:skip` | The label that lets a PR pass the validation without a changelog entry, see [Skipping the changelog entry](#skipping-the-changelog-entry). Pass `false` to turn it off. |
| validate-credits | true | Whether to validate the props given in pull request. Pass `false` to disable credits validation |
| validate-pr-template-sections | - | Multiline list of PR template section headings (without `#` markers) that must have non-empty content. Heading level is ignored, so `What?`, `## Why?`, and `### Use of AI Tools` all work the same way. See [PR Template Section Validation](#pr-template-section-validation) for details. |
| since-placeholder | false | Version placeholder that `@since` tags added in a PR must use instead of a version number, such as `x.x.x` or `n.e.x.t`. Pass `true` to use `x.x.x`. See [`@since` placeholder validation](#since-placeholder-validation). |
| wait-ms | `15000` | Time to wait in milliseconds between retries to check PR mergeable status |
| max-retries | `5` | Maximum number of retries to check PR mergeable status |

## PR Template Section Validation

The `validate-pr-template-sections` input lets you validate that specific sections of your repository's PR template have been filled out. This is an alternative to the built-in `validate-description`, `validate-changelog`, and `validate-credits` checks, and is useful when your PR template uses different headings or sections than those defaults.

Provide a multiline list of section heading names (without the `#` markers). The heading level is ignored — `What?`, `## Why?`, and `### Use of AI Tools` all resolve to the same heading text.

A section counts as filled out when the PR author has written something in it that is not already in your PR template. To work that out, the action reads the PR template from the base branch of the pull request (`pull_request_template.md` in `.github/`, the repository root or `docs/`, in any letter case) and ignores:

- Lines that are unchanged from the same section of the PR template, such as sample changelog entries, an empty screenshots table or a `Closes` keyword with no issue after it.
- HTML comments.
- Blocks that other tools maintain in the PR description between a pair of `<!-- name:start -->` and `<!-- name:end -->` comments, such as the button added by [WordPress Playground PR Preview](https://github.com/WordPress/action-wp-playground-pr-preview).

Reading the PR template requires the `contents: read` permission. If the action cannot find a PR template, it falls back to ignoring blockquote lines (lines starting with `>`), which are commonly used as placeholder examples.

For example, to require that contributors fill out the `What?`, `Why?`, and `Use of AI Tools` sections of a custom PR template:

```yml
- uses: 10up/action-repo-automator@trunk
  with:
    validate-description: false
    validate-changelog: false
    validate-credits: false
    validate-pr-template-sections: |
      What?
      Why?
      Use of AI Tools
  env:
    GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
```

Each section that fails validation will produce a separate error and contribute to the `fail-label` being applied to the PR.

## Skipping the changelog entry

Some pull requests should stay out of the changelog, such as an update to a dependency that does not ship in a release. A maintainer can add the `changelog:skip` label to such a pull request, and the changelog check then passes without an entry. The other checks still run.

- The label applies to `validate-changelog`, and to any section listed in `validate-pr-template-sections` whose heading starts with "Changelog", such as `Changelog Entry`.
- Set `changelog-skip-label` to use another label name, or to `false` to turn the label off.
- Only people who can label pull requests in the repository can add the label, so the decision stays with the maintainers.
- To have a PR checked again as soon as the label is added or removed, include `labeled` and `unlabeled` in the `pull_request` event types of your workflow, as the [example workflow](#example-workflow-file) does. Re-running a failed workflow run is not enough, because a re-run sees the labels the PR had when the run first started. Adding or removing any other label is ignored.

```yml
- uses: 10up/action-repo-automator@trunk
  with:
    changelog-skip-label: 'changelog:skip'
  env:
    GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
```

## `@since` placeholder validation

Many projects write `@since x.x.x` (or another placeholder such as `n.e.x.t`) in new code and replace it with the real version number during the release process. When `since-placeholder` is set, the action checks the lines a pull request adds and fails the validation when one of them has an `@since` tag with a version number, such as `@since 1.4.0`, `@since v2.0` or `@since 3.0.0-beta.1`. Lines that were already in the codebase are not checked, and text after `@since` that is not a version number is left alone.

The check is off by default, so repositories that write real versions in `@since` on purpose are not affected. Turn it on by setting `since-placeholder` to the placeholder your project uses, or to `true` to use `x.x.x`:

```yml
- uses: 10up/action-repo-automator@trunk
  with:
    since-placeholder: n.e.x.t
  env:
    GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
```

Each `@since` version found is listed in the [validation comment](#validation-comment) with its file and line, for example:

> - Please use `@since n.e.x.t` instead of `@since 1.4.0` in `includes/class-plugin.php` (line 42), so the version can be set at release time

The check reads the files of the pull request, which requires the `pull-requests: read` permission (or `contents: read` in a public repository). To check new commits, include `synchronize` in the `pull_request` event types of your workflow.

## Validation comment

When a PR doesn't pass the validation, the action adds a comment made up of your `comment-template` followed by the list of checks that failed, for example:

> @octocat thanks for the PR! Could you please fill out the PR template so that we can properly review and merge this?
>
> - Please fill out the **Why?** section of the PR template
> - Please fill out the **Testing Instructions** section of the PR template

The action keeps a single validation comment per PR. It updates that comment when the list of failed checks changes, and removes it once the PR passes the validation. The same errors are reported in the workflow run.

## Example Workflow File

To get started, you will want to copy the contents of the given example into `.github/workflows/repo-automator.yml` and push that to your repository. You are welcome to name the file something else.

```yml
name: 'Repo Automator'
on:
  issues:
    types:
      - opened
  push:
    branches:
      - develop
  pull_request:
    types:
      - opened
      - edited
      - synchronize
      - converted_to_draft
      - ready_for_review
      - labeled
      - unlabeled
    branches:
      - develop

jobs:
  Validate:
    runs-on: ubuntu-latest
    steps:
      - uses: 10up/action-repo-automator@trunk
        with:
          fail-label: 'needs:feedback'
          pass-label: 'needs:code-review'
          conflict-label: 'needs:refresh'
          issue-welcome-message: |
            Welcome {author}! 👋 Thank you for opening your first issue! We're glad to have you here and appreciate your contribution. If you need any help or have questions, feel free to ask. Happy coding! 🚀
          reviewers: |
            GITHUB_USERNAME
            team:GITHUB_TEAM_SLUG
          issue-comment: |
            Hi {author},

            Thank you for reporting this issue! We appreciate your feedback and will look into it promptly.
          comment-ignore-users: |
            GITHUB_USERNAME
            team:GITHUB_TEAM_SLUG
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
```

### Permissions

If your workflow or repository restricts the permissions of `GITHUB_TOKEN`, grant the following so that every feature can work:

```yml
permissions:
  contents: read        # Read the PR template and package.json
  issues: write         # Assign linked issues, comment on issues
  pull-requests: write  # Label, comment on, assign and request reviews on PRs
```

### Pull requests from forks

For a pull request opened from a fork, GitHub gives the `pull_request` event a read-only `GITHUB_TOKEN`, so the action cannot add labels or comments. The validation still runs and its errors are reported in the workflow run.

To have labels and comments on PRs from forks, the workflow can be triggered with `pull_request_target` instead, which runs in the context of the base repository and has write access:

```yml
on:
  pull_request_target:
    types:
      - opened
      - edited
      - synchronize
      - converted_to_draft
      - ready_for_review
      - labeled
      - unlabeled
    branches:
      - develop
```

Before choosing this, note that:

- **GitHub blocks `pull_request_target` by default in public repositories from December 2, 2026.** The workflow only runs if a repository administrator or organization owner allows the event in an Actions event policy (Settings > Actions > Policies), which can be limited to this one workflow file. See [Control workflow execution](https://docs.github.com/actions/how-tos/administer/control-workflow-execution) and [Securely using `pull_request_target`](https://docs.github.com/en/actions/reference/security/securely-using-pull_request_target). Private and internal repositories are not affected.
- This action only reads the pull request's metadata through the GitHub API and never checks out or runs code from the pull request, which is the use `pull_request_target` is intended for. Do not add steps to the same job that check out and run the PR's code.

### (Optional) GitHub Personal Access Token (PAT)

When the default `GITHUB_TOKEN` doesn't have the necessary permissions, you need to create a new GitHub personal access token.

For example, if you'd like to request a review from **GitHub teams**, you need to create a new PAT because the default `GITHUB_TOKEN` doesn't have the permission to request a review from a team.

The PAT needs to have the `repo` scope and the account used for create a `PAT` needs to have the write permission to the repository. Once you create a new PAT, set it as a secret in your repository.

You have to pass your `PAT` to `GITHUB_TOKEN`  environment variable, as below.

```yml
env:
  GITHUB_TOKEN: ${{ secrets.PAT }}
```

## Support Level

**Beta:** This project is quite new and we're not sure what our ongoing support level for this will be. Bug reports, feature requests, questions, and pull requests are welcome. If you like this project please let us know, but be cautious using this in a Production environment!

## Known Caveats/Issues

__Fork-based PRs__ - When creating a pull request from a fork, GitHub limits the permissions of `GITHUB_TOKEN` and other API access tokens on the `pull_request` event. This means that the provided `GITHUB_TOKEN` will not have write access, and the secrets will not be accessible. As a result, some operations (such as adding labels and comments, auto-assigning pull requests, and requesting reviews automatically) will be skipped for pull requests from forked repositories, as these operations require write access to perform successfully. See [Pull requests from forks](#pull-requests-from-forks) for the `pull_request_target` option and its requirements.

__Merge Conflicts__ - Sometimes, GitHub does not reliably compute the [`mergeable`](https://docs.github.com/en/graphql/reference/enums#mergeablestate) status, which is essential for this action to detect merge conflicts. When the base branch (like "main") is updated, the mergeable status becomes `UNKNOWN` until it is requested by someone, like this action. GitHub then tries to figure out the status with a background process. This process is usually fast and straightforward, but there's no absolute assurance, and occasional problems on GitHub's end may arise. If you need more time for the Pull Request to be processed, you can adjust the settings for `max-retries` and `wait_ms` to extend the timeout before giving up.

## Changelog

A complete listing of all notable changes to Repo Automator - GitHub Action are documented in [CHANGELOG.md](https://github.com/10up/action-repo-automator/blob/develop/CHANGELOG.md).

## Contributing

Please read [CODE_OF_CONDUCT.md](https://github.com/10up/action-repo-automator/blob/develop/CODE_OF_CONDUCT.md) for details on our code of conduct, [CONTRIBUTING.md](https://github.com/10up/action-repo-automator/blob/develop/CONTRIBUTING.md) for details on the process for submitting pull requests to us, and [CREDITS.md](https://github.com/10up/action-repo-automator/blob/develop/CREDITS.md) for a list of maintainers, contributors, and libraries used in this repository.

## Like what you see?

<a href="http://10up.com/contact/"><img src="https://github.com/10up/.github/blob/trunk/profile/10up-github-banner.jpg" width="850" alt="Work with the 10up WordPress Practice at Fueled"></a>
