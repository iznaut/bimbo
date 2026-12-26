import * as fs from "node:fs/promises"
import { existsSync } from "node:fs"
import * as path from "node:path"

import config from "./config/index.js"
import { PROJECT_CONFIG_OPTIONS } from "./lib/front-matter.js"
import { ProjectFile } from "./lib/project-file.ts"

// TODO delete this file, it's not an entry point. move this stuff to other files

export let activeProject = null

// TODO could accept path instead?
export const setActiveProject = function (project) {
    activeProject = project
}

export async function getProjectStarters() {
    const projectStartersPaths = {}
    const starterDirs = await fs.readdir(config.PROJECT_STARTERS_PATH, {
        withFileTypes: true,
    })
    starterDirs.forEach((dirent) => {
        if (dirent.isDirectory()) {
            projectStartersPaths[dirent.name] = path.join(
                dirent.parentPath,
                dirent.name,
            )
        }
    })
    return projectStartersPaths
}

export async function createNewProject(destinationPath, starter) {
    const starterPath = path.join(config.PROJECT_STARTERS_PATH, starter)
    if (!existsSync(starterPath)) {
        logger.error(`path not found for starter "${starter}"`)
        return
    }
    await fs.cp(starterPath, destinationPath, {
        recursive: true,
    })

    await Promise.all(
        config.EXTRA_INIT_FILES.map(async (data) => {
            const subpath = path.dirname(data.filePath)

            if (data.json) {
                data.text = JSON.stringify(data.json, null, true)
            }

            if (subpath) {
                await fs.mkdir(path.join(destinationPath, subpath), {
                    recursive: true,
                })
            }

            await fs.writeFile(
                path.join(destinationPath, data.filePath),
                data.text,
            )
        }),
    )

    const NEW_PROJECT = new Project(destinationPath)

    // TODO bug: this erases all the helpful yaml comments
    await NEW_PROJECT.updateConfig({
        globals: {
            title: path.basename(destinationPath),
        },
    })
}

export class Project {
    paths
    #configFile
    #secretsFile

    constructor(rootPath) {
        this.paths = Object.fromEntries(
            Object.entries(config.PROJECT_PATHS).map(
                ([pathKey, relativePath]) => [
                    pathKey,
                    path.join(rootPath, relativePath),
                ],
            ),
        )
        // will throw if file not found
        this.#configFile = new ProjectFile(this.paths.CONFIG_FILE, true)
        // will return empty object if file not found
        this.#secretsFile = new ProjectFile(this.paths.SECRETS_FILE)
    }

    get config() {
        return this.#configFile.data
    }
    async updateConfig(data) {
        await this.#configFile.updateData(data)
    }

    get secrets() {
        return this.#secretsFile.data
    }
    async updateSecrets(data) {
        await this.#secretsFile.updateData(data)
    }

    get globals_meta() {
        return this.config[PROJECT_CONFIG_OPTIONS.GLOBALS.name]
    }
    get defaults_meta() {
        return this.config[PROJECT_CONFIG_OPTIONS.DEFAULTS.name]
    }
    get validators_meta() {
        return this.config[PROJECT_CONFIG_OPTIONS.VALIDATORS.name]
    }
    get collections_meta() {
        return this.config[PROJECT_CONFIG_OPTIONS.COLLECTIONS.name]
    }

    get title() {
        return this.globals_meta.title || "untitled project"
    }
}
