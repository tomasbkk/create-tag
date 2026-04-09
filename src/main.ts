import * as core from '@actions/core'
import * as github from '@actions/github'
import * as semver from 'semver'

async function run(): Promise<void> {
  try {
    const tag = core.getInput('version')
    const checkSemanticVersion =
      core.getInput('semanticVersion').toLowerCase() === 'true'
    const onTagExists = core.getInput('onTagExists') || 'fail'

    if (checkSemanticVersion && semver.valid(tag) == null) {
      core.setFailed(
        `Tag ${tag} does not appear to be a valid semantic version`
      )
      return
    }

    const client = github.getOctokit(core.getInput('token'))

    const tag_rsp = await client.rest.git.createTag({
      ...github.context.repo,
      tag,
      message: core.getInput('message'),
      object: github.context.sha,
      type: 'commit'
    })
    if (tag_rsp.status !== 201) {
      core.setFailed(`Failed to create tag object (status=${tag_rsp.status})`)
      return
    }

    const ref = `refs/tags/${tag}`

    try {
      const ref_rsp = await client.rest.git.createRef({
        ...github.context.repo,
        ref,
        sha: tag_rsp.data.sha
      })
      if (ref_rsp.status !== 201) {
        core.setFailed(`Failed to create tag ref (status=${ref_rsp.status})`)
        return
      }
    } catch (err) {
      const status = (err as {status?: number}).status
      if (status === 422) {
        // ref already exists
        if (onTagExists === 'skip') {
          core.info(`Tag ${tag} already exists, skipping`)
          return
        } else if (onTagExists === 'update') {
          await client.rest.git.updateRef({
            ...github.context.repo,
            ref: `tags/${tag}`,
            sha: tag_rsp.data.sha,
            force: true
          })
          core.info(`Updated existing tag ${tag} to ${tag_rsp.data.sha}`)
          return
        } else {
          throw err
        }
      }
      throw err
    }

    core.info(`Tagged ${tag_rsp.data.sha} as ${tag}`)
  } catch (error) {
    const unknownError: Error = error as Error
    core.setFailed(unknownError.message)
  }
}

run()
