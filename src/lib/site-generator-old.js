import * as path from "node:path"
import * as fs from "node:fs/promises"
import { existsSync, readdirSync } from "node:fs"

import _ from "lodash"
import { parse as yamlParse } from "yaml"
// import moment from "moment"
// import * as cheerio from "cheerio"
// import * as feather from "feather-icons"
import chokidar from "chokidar"

import { activeProject } from "../index.js" // TODO build() should accept a project argument
import config from "../config/index.js"
import strings from "../config/strings.js" // TODO export separate categories? (e.g. {generator} from strings)
import {
    // queuePost,
    // setupDomainVerification,
    arePostsQueued,
    submitQueuedPosts,
    // resolveHandle,
} from "../bluesky/main.js"
import {
    compileWithTemplate,
    getFrontMatterFromFile,
    renderMdToHtml,
} from "./templater.js"

let server
let watcher

let buildData

// TODO use helper functions in templater.js
// TODO optimize this, find out what's taking longest (especially on first run)
// TODO also: modifying multiple files at once can cause concurrent builds!
export async function build(isPostDeploy = false) {
    console.time("build")
    logger.info(strings.generator.buildStart(isPostDeploy))

    const projectPaths = activeProject.paths

    // quit if content folder is missing
    // TODO probably other required folders to check for
    if (!existsSync(projectPaths.CONTENT)) {
        logger.info(strings.generator.missingContentFolder)
        // TODO showMessageBox() // return error (to app or main)
        return
    }

    buildData = { _pages: [], _content: {}, collections: {} }

    // delete previous build
    if (existsSync(projectPaths.OUTPUT)) {
        await fs.rm(projectPaths.OUTPUT, {
            recursive: true,
            force: true,
            maxRetries: 10, // sometimes files are temporarily locked
        })
    }
    await fs.mkdir(projectPaths.OUTPUT)

    // TODO - find out why i'm using promise readdir sometimes
    const contentFilepaths = await fs.readdir(projectPaths.CONTENT, {
        recursive: true,
    })

    // process all content files and store in buildData._content
    await Promise.all(
        contentFilepaths.map(async (filepath) => {
            // TODO skip directories
            const absolutePath = path.join(projectPaths.CONTENT, filepath)
            const contentExt = path.extname(filepath)
            const contentName = path.basename(filepath, contentExt)

            const getParsedData = {
                md: async () => {
                    const parsedData =
                        await getFrontMatterFromFile(absolutePath)

                    return { ...parsedData.attributes, _body: parsedData.body }
                },
                json: (rawData) => JSON.parse(rawData),
                yaml: (rawData) => yamlParse(rawData),
                txt: (rawData) => rawData.split("\n"),
            }

            try {
                const rawContent = await fs.readFile(
                    path.join(projectPaths.CONTENT, filepath),
                    "utf-8",
                )

                buildData._content[contentName] =
                    await getParsedData[contentExt.replace(".", "")](rawContent)
                // eslint-disable-next-line no-unused-vars
            } catch (e) {
                logger.warn("failed to parse data from " + contentName) // TODO string
                logger.error(e)
            }
        }),
    )

    activeProject.collections_meta.forEach((ruleset) => {
        let contentFilepaths = []
        let templateFilepath

        if (ruleset.content) {
            contentFilepaths = [ruleset.content]

            if (ruleset.content.includes("*")) {
                contentFilepaths = readdirSync(
                    path.join(
                        projectPaths.CONTENT,
                        ruleset.content.replace("*", ""),
                    ),
                )
            }
        }

        const addPage = (templateFilepath, contentFilepath) => {
            let pageMeta = getPageMeta(templateFilepath, contentFilepath)
            if (pageMeta) {
                buildData._pages.push(pageMeta)
            }
        }

        if (ruleset.template) {
            templateFilepath = path.join(
                projectPaths.TEMPLATES,
                ruleset.template,
            )

            if (contentFilepaths.length > 0) {
                contentFilepaths.forEach((contentFilepath) =>
                    addPage(templateFilepath, contentFilepath),
                )
            } else {
                addPage(templateFilepath)
            }
        }

        // const templatePaths = await fs.readdir(projectPaths.TEMPLATES, {
        //     recursive: true,
        // })
        // for (const templatePath of templatePaths) {
        //     if (
        //         path.extname(templatePath) !== config.TEMPLATE_EXTENSION ||
        //         templatePath.match(/\[(.*?)\]/gm)
        //     ) {
        //         continue
        //     }

        // }

        // if not in a named ruleset, don't bother with collection logic
        if (!ruleset.name) {
            return
        }

        const collectionName = config.PAGE_GROUP_PREFIX + ruleset.name

        if (ruleset.pages) {
            // TODO lol
            buildData.collections[collectionName] = buildData._pages.filter(
                (page) => {
                    return ruleset.pages.includes(
                        page._relativeUrl.replace("/", "").replace(".html", ""),
                    )
                },
            )
        } else {
            buildData.collections[collectionName] = buildData._pages
        }

        // TODO remember what this does lmao
        ruleset.filter?.forEach((filter) => {
            buildData.collections[collectionName] = buildData.collections[
                collectionName
            ].filter((page) =>
                filter.value
                    ? page[filter.key] === filter.value
                    : page[filter.key],
            )
        })

        ruleset.sort?.forEach((sort) => {
            buildData.collections[collectionName] = _.sortBy(
                buildData.collections[collectionName],
                (v) => v[sort.key],
            )

            if (sort.order === "descending") {
                buildData.collections[collectionName].reverse()
            }
        })

        ruleset.group?.forEach((group) => {
            // TODO defining the values and then assigning pages to them can be done in one iteration
            const groupValues = new Set(
                buildData.collections[collectionName]
                    .flatMap((collection) => collection[group.key])
                    .filter((v) => v),
            )

            const pageGroups = {}

            groupValues.forEach((groupValue) => {
                pageGroups[groupValue] = buildData.collections[
                    collectionName
                ].filter((page) => {
                    const pageValue = page[group.key]

                    if (!pageValue) {
                        return
                    }

                    if (Array.isArray(pageValue)) {
                        return pageValue.includes(groupValue)
                    } else {
                        return pageValue === groupValue
                    }
                })
            })

            buildData.collections[collectionName] = pageGroups
        })

        // add references to prev/next page to all pages
        // TODO only do this if collection is marked as a "series"
        // it doesn't really have a purpose in navPages or grouped collections
        let nextPage
        let previousPage
        Object.keys(buildData.collections[collectionName]).forEach((key) => {
            // note, "next" and "previous" are reversed in the direction of this loop
            if (nextPage) {
                buildData.collections[collectionName][key]._nextPage = nextPage
            }
            nextPage = buildData.collections[collectionName][key]
            if (previousPage) {
                previousPage._previousPage =
                    buildData.collections[collectionName][key]
            }
            previousPage = buildData.collections[collectionName][key]
        })
    })

    if (isPostDeploy && arePostsQueued()) {
        await processBlueskyPosts()
    }

    await Promise.all(
        buildData._pages.map(async (pageMeta) => await generatePage(pageMeta)),
    )

    const rssCollectionName = activeProject.collections_meta.find(
        (g) => g.rss,
    )?.name

    // if (rssCollectionName) {
    //     await generateRssFeed(config.PAGE_GROUP_PREFIX + rssCollectionName)
    // }

    // copy static pages
    await fs.cp(
        projectPaths.STATIC,
        path.join(projectPaths.OUTPUT, config.PROJECT_PATHS.STATIC),
        { recursive: true },
        (err) => {
            if (err) {
                logger.error(err)
            }
        },
    )

    // TODO move this stuff out
    const bskyHandle = buildData.integrations?.bluesky?.handle
    // const bskyUserId = buildData.integrations?.bluesky?.userId

    if (bskyHandle) {
        // TODO never exists bc _site gets wiped every build
        // if (!existsSync(path.join(getJoinedPath(config.PROJECT_PATHS.OUTPUT), '.well-known/atproto-did'))) {
        //     try {
        //         const did = await setupDomainVerification(bskyHandle, getJoinedPath(config.PROJECT_PATHS.OUTPUT))
        //         logger.info(
        //             strings.generator.bsky.domainVerification.success(handle, did),
        //         )
        //     } catch (err) {
        //         logger.warn(
        //             strings.generator.bsky.domainVerification.fail(bskyHandle),
        //         )
        //         logger.warn(err)
        //     }
        // }
    }

    logger.info(strings.generator.buildComplete(isPostDeploy))

    // TODO this is autoOpenPreview now and probably goes elsewhere
    // if (APP_SETTINGS.get("settings.openPreviewOnChange")) {
    //     openBrowserPreview()
    // }

    console.timeEnd("build")
}

let lastProjectMeta

// TODO move watch into main
export async function watch(initialBuild = false) {
    // TODO bug: one time, a .vite folder got stuck in _site ?
    if (watcher) {
        await watcher.close()
    }
    if (server) {
        await server.close()
    }

    if (activeProject) {
        const PROJECT_PATHS = activeProject.paths
        lastProjectMeta = activeProject.config

        watcher = chokidar
            .watch(PROJECT_PATHS.ROOT, {
                ignored: (filePath) => {
                    return (
                        PROJECT_PATHS.OUTPUT == path.normalize(filePath) ||
                        [".git", ".gitignore", ".DS_Store"].includes(
                            path.basename(filePath),
                        ) ||
                        filePath.includes(".vscode/settings.json") // TODO read this (and .gitignore) from config const
                    )
                },
                ignoreInitial: true,
            })
            .on("all", (event, changedPath) => {
                logger.info(`${event}: ${changedPath}`)

                if (
                    path.basename(changedPath) ==
                        config.PROJECT_PATHS.SECRETS_FILE &&
                    _.isEqual(activeProject.config, lastProjectMeta)
                ) {
                    return
                }

                lastProjectMeta = activeProject.config // TODO move this into build?
                build()
            })

        logger.info(strings.generator.monitoring(PROJECT_PATHS.ROOT))

        const { createServer } = await import("vite")
        server = await createServer({
            configFile: false,
            root: activeProject.paths.OUTPUT,
            publicDir: false,
            logLevel: "silent",
            server: {
                port: config.VITE_PORT,
                strictPort: true,
            },
        })
        await server.listen()
        logger.info(strings.app.server(config.VITE_PORT))

        if (initialBuild) {
            build()
        }
    }
}

export async function pauseWatcher() {
    if (watcher) {
        logger.info(strings.app.pauseWatcher)
        await watcher.close()
        watcher = null
    }
}

function getPageMeta(templateFilepath, contentFilepath = "") {
    // console.log(templateFilepath)
    // console.log(contentFilepath)
    const pageName = path
        .basename(contentFilepath !== "" ? contentFilepath : templateFilepath)
        .split(".")[0]

    const pageMeta = {
        _pageName: pageName,
        _templateFilepath: templateFilepath,
        // _subfolder: path.dirname(templateFilepath), // TODO review this stuff
        _relativeUrl: "/" + pageName + config.BUILT_PAGE_EXTENSION,
    }
    logger.info(`page meta: ${pageName} ${pageMeta._relativeUrl}`)
    // TODO figure out default injection
    // const contentDefaults = _.omit(activeProject.defaults_meta, "subfolders")
    // const subfolderDefaults =
    //     activeProject.defaults_meta?.subfolders[pageMeta._subfolder] || {}

    // TODO figure out how redirects work in new model
    // if (pageMeta.redirect) {
    //     return
    // }

    pageMeta.globals = activeProject.globals_meta
    pageMeta._project_meta = activeProject.config // TODO _project_config?

    if (contentFilepath !== "") {
        const contentKey = contentFilepath.split(".")[0]

        Object.assign(pageMeta, buildData._content[contentKey])
    }

    Object.assign(pageMeta, buildData.collections) // TODO not sure if still works?

    // console.log(pageMeta)

    // TODO handle collection defaults

    // TODO validators
    if (pageMeta.draft) {
        logger.info(strings.generator.skipDraft(templateFilepath))
        return
    }

    // TODO reimplment all this junk somewhere
    // const { readingTime } = await import("reading-time-estimator")
    // pageMeta.readingTime = readingTime(frontMatter.body).text

    // use filename as title if not defined
    // if (!pageMeta.title) {
    //     pageMeta.title = path.basename(contentPath, config.CONTENT_EXTENSION)
    // }

    // if (pageMeta.redirect) {
    //     pageMeta._relativeUrl = pageMeta.redirect
    // }

    // const $ = cheerio.load(pageMeta._content)

    // if (!pageMeta.description) {
    //     pageMeta.description = $("p").html()
    // }

    // let firstImgUrl = $("img").prop("src")

    // if (!pageMeta.headerImage) {
    //     pageMeta.headerImage = firstImgUrl || buildData.site.headerImage
    // }

    // pageMeta.headerImageLocal = pageMeta.headerImage

    // if (pageMeta.headerImage && path.parse(pageMeta.headerImage).root == "/") {
    //     pageMeta.headerImage = new URL(
    //         pageMeta.headerImage,
    //         "https://" + buildData.site.url,
    //     ).href
    // }

    // console.log(pageMeta)

    return pageMeta
}

async function generatePage(pageMeta) {
    const projectPaths = activeProject.paths
    const htmlPath = pageMeta._relativeUrl
    const outputPath = path.dirname(htmlPath)

    if (!existsSync(outputPath)) {
        // TODO catch potential permission errors
        await fs.mkdir(path.join(projectPaths.OUTPUT, outputPath), {
            recursive: true,
        })
    }

    // add _content to page
    pageMeta._content = buildData._content

    Object.assign(pageMeta, buildData.collections)

    console.log(pageMeta._filepath)

    await fs.writeFile(
        path.join(projectPaths.OUTPUT, htmlPath),
        await compileWithTemplate(
            pageMeta._templateFilepath,
            pageMeta,
            projectPaths.PARTIALS,
        ),
    )

    // TODO auto post should be project-level setting
    // queue bluesky post for after deploy
    // if (
    //     APP_SETTINGS.get("settings.bskyAutoPost") &&
    //     pageMeta.bskyPostId == "tbd"
    // ) {
    //     queuePost(pageMeta)
    // }
}

async function processBlueskyPosts() {
    await pauseWatcher()
    const { userId } = activeProject.secrets.integrations.bluesky
    const skeetsPosted = await submitQueuedPosts()

    // TODO test
    skeetsPosted.forEach(({ path, id }) => {
        const pageMeta = buildData._pages.find(
            (page) => (page._filepath = path),
        )

        pageMeta.bskyPostId = id

        fs.writeFile(
            pageMeta._filepath,
            pageMeta._mdContent.replace("bskyPostId: tbd", `bskyPostId: ${id}`), // TODO feels kinda hacky
        )

        logger.info(
            strings.generator.bsky.postSuccess(
                `https://bsky.app/profile/${userId}/post/${id}`,
            ),
        )
    })
}

async function generateRssFeed(groupName) {
    const projectGlobals = activeProject.globals_meta

    const { Feed } = await import("feed")
    const rssFeed = new Feed({
        title: projectGlobals.title,
        description: projectGlobals.description,
        id: projectGlobals.url, // TODO dynamic url get?
        link: projectGlobals.url, // TODO dynamic url get?
        author: {
            // TODO support for multiple authors
            name: projectGlobals.author.name,
            email: projectGlobals.author.email,
            link: projectGlobals.author.url,
        },
    })

    _.each(buildData.collections[groupName], (pageMeta) => {
        if (!pageMeta.excludeFromRss) {
            try {
                rssFeed.addItem({
                    title: pageMeta.title,
                    description: pageMeta.description,
                    id: pageMeta._relativeUrl,
                    link: pageMeta._relativeUrl,
                    date: pageMeta.date,
                    content: pageMeta._content,
                    author: {
                        // TODO support for multiple authors
                        name: projectGlobals.author.name,
                        email: projectGlobals.author.email,
                        link: projectGlobals.author.url,
                    },
                })
            } catch (err) {
                logger.info(strings.generator.rssFail)
                logger.info(err)
            }
        }
    })

    await fs.writeFile(
        path.join(activeProject.paths.OUTPUT, "feed.xml"),
        rssFeed.rss2(),
    )
}
