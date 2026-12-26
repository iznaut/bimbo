import path from "node:path"

import chokidar, { type FSWatcher } from "chokidar"
import type { ViteDevServer } from "vite"
import _ from "lodash"

import { activeProject, Project } from "../index.js"
import config from "../config/index.js"
import strings from "../config/strings.js"
import { build } from "./site-generator.ts"

let server: null | ViteDevServer
let watcher: null | FSWatcher
let lastProjectMeta: null | Project["config"]

// temporary type assist for activeProject
const getActiveProject = () => activeProject as null | Project

export async function watch(initialBuild = false) {
    // TODO bug: one time, a .vite folder got stuck in _site ?
    if (watcher) {
        await watcher.close()
    }
    if (server) {
        await server.close()
    }
    const project = getActiveProject()

    if (project) {
        const PROJECT_PATHS = project.paths
        lastProjectMeta = project.config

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
                    _.isEqual(project.config, lastProjectMeta)
                ) {
                    return
                }

                lastProjectMeta = project.config // TODO move this into build?
                build()
            })

        logger.info(strings.generator.monitoring(PROJECT_PATHS.ROOT))

        const { createServer } = await import("vite")
        server = await createServer({
            configFile: false,
            root: project.paths.OUTPUT,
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
