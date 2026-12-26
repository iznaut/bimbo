import fs from "node:fs/promises"
import { join } from "node:path"
import { sendBlueskyPostWithEmbed } from "./utils.ts"
import strings from "../config/strings.js"

let queuedPosts = []

export function arePostsQueued() {
    return queuedPosts.length > 0
}

export async function resolveHandle(handle) {
    const tiny = (await import("tiny-json-http")).default
    const result = await tiny.get({
        url: `https://bsky.social/xrpc/com.atproto.identity.resolveHandle?handle=${handle}`,
    })

    if (result.body.did) {
        return result.body.did
    } else {
        return new Error("failed to resolve Bluesky handle to valid DID")
    }
}

async function resolveUrl(url) {
    try {
        const tiny = (await import("tiny-json-http")).default
        await tiny.get({ url: url })
    } catch (err) {
        logger.error(strings.deployment.urlCheck.fail(url))
        logger.error(err)
        return false
    }

    logger.info(strings.deployment.urlCheck.success(url))
    return true
}

export async function setupDomainVerification(handle, outputPath) {
    const did = await resolveHandle(handle)

    const wellKnownFilePath = join(outputPath, ".well-known")
    await fs.mkdir(wellKnownFilePath)
    await fs.writeFile(join(wellKnownFilePath, "atproto-did"), did)
    return did
}

export function queuePost(pageData /*, siteUrl*/) {
    // TODO fix header
    // const headerImg = readFileSync('izzy.png')
    // console.log(projects.getActivePath(pageData.headerImageLocal))
    // const headerImg = readFileSync(projects.getActivePath(pageData.headerImageLocal))

    // TODO let ppl customize this
    const postMeta = {
        path: pageData.path,
        text: `new post: ${pageData.title}`,
        url: new URL(pageData._relativeUrl, pageData.site.url).href,
        title: pageData.title,
        description: pageData.description,
        thumb: new Blob([]),
    }

    queuedPosts.push(postMeta)
}

export async function submitQueuedPosts() {
    const skippedPosts = []

    const submittedPosts = await Promise.all(
        queuedPosts.map(async (post) => {
            const remoteUrlResolves = await resolveUrl(post.url)
            if (!remoteUrlResolves) {
                logger.error(strings.deployment.bskyPostSkipped)
                skippedPosts.push(post)
            } else {
                return sendBlueskyPostWithEmbed(
                    post.text,
                    post.url,
                    post.title,
                    post.description,
                    post.thumb,
                )
            }
        }),
    )
    queuedPosts = skippedPosts // skipped posts go back in the queue

    return submittedPosts
}
